// Edge Function "enviar" de Estaciona:
//  · push: envía las notificaciones pendientes al celular (aunque la app esté cerrada)
//    y borra del almacenamiento las fotos que ya no se usan;
//  · limpiar (admin): limpieza completa de la base de datos y de fotos huérfanas;
//  · eliminar_usuario: el admin elimina una cuenta (o la persona elimina la suya) con todas sus fotos.
// Se despliega en Supabase → Edge Functions → nombre "enviar" (con "Verify JWT" apagado).
import webpush from 'npm:web-push@3.6.7';
import { createClient, SupabaseClient } from 'npm:@supabase/supabase-js@2.45.4';

// ---------- G61 a · 📲 Push insistente (núcleo push.sql): cada aviso lleva su "grupo"; el celular confirma al recibirlo
// (service worker → cfx_push_recibido). Sin confirmación se reenvía a 1, 2, 5, 10, 15, 30 min y luego cada 1 h, hasta 48 h.
// deno-lint-ignore no-explicit-any
type Rpc = { rpc: (f: string, a?: Record<string, unknown>) => any };
type SubPush = { endpoint: string; p256dh: string; auth: string };
const ACK_URL = (Deno.env.get('SUPABASE_URL') || '') + '/rest/v1/rpc/cfx_push_recibido';
const ACK_KEY = Deno.env.get('SUPABASE_ANON_KEY') || '';
function conAck(payload: string, grupo: string) {
  try { const o = JSON.parse(payload); o.ack = grupo; o.ackUrl = ACK_URL; o.ackKey = ACK_KEY; return JSON.stringify(o); } catch { return payload; }
}
async function anotarPush(s: Rpc, lista: (SubPush & { grupo: string; payload: string })[]) {
  if (!lista.length) return;
  try { const r = await s.rpc('cfx_push_anotar', { p_lista: lista.map((x) => ({ grupo: x.grupo, endpoint: x.endpoint, p256dh: x.p256dh, auth: x.auth, payload: x.payload })) }); if (r.error && r.error.code !== 'PGRST202') await anotarFalla(s, 'push (cfx_push_anotar)', r.error); } catch { /* sin push.sql todavía */ }
}
async function reintentarPush(s: Rpc, preparar: () => Promise<boolean>) {
  let data: (SubPush & { payload: string })[] | null = null;
  try { const r = await s.rpc('cfx_push_tomar'); data = r.error ? null : r.data; } catch { return 0; }
  if (!data?.length || !(await preparar())) return 0;
  let n = 0;
  await Promise.allSettled(data.map(async (e) => {
    try { await webpush.sendNotification({ endpoint: e.endpoint, keys: { p256dh: e.p256dh, auth: e.auth } }, e.payload, { TTL: 86400, urgency: 'high' }); n++; }
    catch (err) { const c = (err as { statusCode?: number })?.statusCode; if (c === 404 || c === 410) await s.rpc('cfx_push_muerto', { p_endpoint: e.endpoint }); }
  }));
  return n;
}

// G214 parte 4 · 🛟 Fallas del servidor → cfx_errores (CM → 🩺 Salud). La base decide: con el capturador apagado no guarda nada. Nunca frena ni rompe la función (tope 3 s).
//   o.n = cuántas veces · o.r = cuántas se arreglan solas (el push se reenvía). Lo que se anota no lleva a quién ni qué se envió.
type Falla = { message?: string; code?: string; statusCode?: number; stack?: string };
async function anotarFalla(s: Rpc, donde: string, e: unknown, o: { st?: number; n?: number; r?: number } = {}) {
  try {
    const x = (e || {}) as Falla, m = [o.st || 500, x.code, x.message || String(e)].filter(Boolean).join(' · '), pila = String(x.stack || '').split('\n').slice(1, 4).join('\n');
    let t: number | undefined;
    await Promise.race([
      s.rpc('cfx_error_lote', { p_lote: [{ t: 'funcion', b: 'servidor', m, d: 'función enviar · ' + donde + (pila ? '\n' + pila : ''), n: String(o.n || 1), r: String(o.r || 0) }] }),
      new Promise((ok) => { t = setTimeout(ok, 3000); }),
    ]);
    clearTimeout(t);
  } catch { /* anotar nunca rompe la función */ }
}
// Push que el servicio (Google, Apple…) no aceptó: 1 anotación por código. 404/410 = celular dado de baja, no es falla. Ocupado o sin red: se reenvía solo (cfx_push_tomar).
async function anotarPushFallido(s: Rpc, errores: unknown[]) {
  const cuenta: Record<number, number> = {};
  for (const e of errores) { const c = (e as Falla)?.statusCode || 503; if (c !== 404 && c !== 410) cuenta[c] = (cuenta[c] || 0) + 1; }
  for (const [c, n] of Object.entries(cuenta)) await anotarFalla(s, 'push', { message: 'El servicio de push no aceptó el aviso' }, { st: +c, n, r: +c === 429 || +c >= 500 ? n : 0 });
}

const VERSION = '1.7';
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function adminDb() {
  return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

// Borra archivos "bucket/ruta" del almacenamiento.
async function borrarRutas(db: SupabaseClient, rutas: string[], fallaron: string[] = []) {
  const porBucket: Record<string, string[]> = {};
  for (const r of rutas) {
    const i = r.indexOf('/');
    if (i > 0) (porBucket[r.slice(0, i)] ||= []).push(r.slice(i + 1));
  }
  let n = 0;
  for (const [b, nombres] of Object.entries(porBucket)) {
    for (let i = 0; i < nombres.length; i += 100) {
      const { error } = await db.storage.from(b).remove(nombres.slice(i, i + 100));
      if (!error) n += Math.min(100, nombres.length - i); else { fallaron.push(...nombres.slice(i, i + 100).map((x) => b + '/' + x)); await anotarFalla(db, 'borrar fotos · ' + b, error); }
    }
  }
  return n;
}

async function procesarPorBorrar(db: SupabaseClient, max = 300) {
  const { data, error } = await db.from('por_borrar').select('ruta').order('creado').limit(max);
  if (error) await anotarFalla(db, 'borrar fotos (por_borrar)', error);
  const rutas = (data || []).map((r: { ruta: string }) => r.ruta);
  if (!rutas.length) return 0;
  // G226: lo que el almacenamiento no pudo borrar sigue en la lista para la próxima (antes se olvidaba y la foto quedaba para siempre).
  const fallaron: string[] = [];
  await borrarRutas(db, rutas, fallaron);
  const listas = rutas.filter((r) => !fallaron.includes(r));
  if (listas.length) await db.from('por_borrar').delete().in('ruta', listas);
  return listas.length;
}

async function enviarPush(db: SupabaseClient) {
  const { data: cola, error: ep } = await db.from('notificaciones').select('id, usuario')
    .eq('push_pendiente', true).order('id').limit(300);
  if (ep) throw ep;  // G214: antes parecía "nada que enviar"
  if (!cola?.length) return { enviados: 0 };
  // G226: los teléfonos se leen antes de marcar (si fallaba, esos avisos se perdían) y marcar ENTREGA los avisos: si dos llamadas llegan juntas, cada aviso sale una vez.
  const { data: subs, error: es } = await db.from('push_subs').select('endpoint, usuario, p256dh, auth').in('usuario', [...new Set(cola.map((n: { usuario: string }) => n.usuario))]);
  if (es) { await anotarFalla(db, 'push (push_subs)', es); throw es; }
  const { data: pend, error: em } = await db.from('notificaciones').update({ push_pendiente: false }).eq('push_pendiente', true)
    .in('id', cola.map((n: { id: number }) => n.id)).select('id, usuario, titulo, cuerpo, url');
  if (em) throw em;
  if (!pend?.length) return { enviados: 0 };

  const { data: aj } = await db.from('ajustes').select('clave, valor').in('clave', ['vapid_public', 'vapid_private']);
  const k = Object.fromEntries((aj || []).map((r: { clave: string; valor: string }) => [r.clave, r.valor]));
  if (!k.vapid_public || !k.vapid_private) await anotarFalla(db, 'push', { message: 'Faltan las claves push (Admin → Ajustes)' });
  if (!k.vapid_public || !k.vapid_private) return { enviados: 0, error: 'Faltan las claves push (Admin → Ajustes)' };
  webpush.setVapidDetails('mailto:juanjosuecastilloloyola@gmail.com', k.vapid_public, k.vapid_private);

  let enviados = 0;
  const tareas: Promise<unknown>[] = [], malos: unknown[] = [];
  const anotar: (SubPush & { grupo: string; payload: string })[] = [];
  for (const n of pend) {
    const g = crypto.randomUUID(), payload = conAck(JSON.stringify({ title: n.titulo, body: n.cuerpo || '', url: n.url || './', tag: 'n' + n.id }), g);
    for (const s of (subs || []).filter((x: { usuario: string }) => x.usuario === n.usuario)) {
      anotar.push({ endpoint: s.endpoint, p256dh: s.p256dh, auth: s.auth, grupo: g, payload });
      tareas.push(webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 86400, urgency: 'high' })
        .then(() => { enviados++; })
        .catch(async (e: { statusCode?: number }) => {
          malos.push(e);
          if (e?.statusCode === 404 || e?.statusCode === 410) await db.from('push_subs').delete().eq('endpoint', s.endpoint);
        }));
    }
  }
  await anotarPush(db, anotar);
  await Promise.allSettled(tareas);
  await anotarPushFallido(db, malos);
  return { enviados };
}

async function quien(db: SupabaseClient, req: Request) {
  const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!jwt) return null;
  const { data } = await db.auth.getUser(jwt);
  if (!data?.user) return null;
  const { data: p } = await db.from('perfiles').select('id, es_admin').eq('id', data.user.id).single();
  return p as { id: string; es_admin: boolean } | null;
}

async function listarCarpeta(db: SupabaseClient, bucket: string, carpeta: string) {
  const out: string[] = [];
  for (let off = 0; off < 5000; off += 1000) {
    const { data } = await db.storage.from(bucket).list(carpeta, { limit: 1000, offset: off });
    if (!data?.length) break;
    out.push(...data.map((f: { name: string }) => bucket + '/' + carpeta + '/' + f.name));
    if (data.length < 1000) break;
  }
  return out;
}

async function eliminarUsuario(db: SupabaseClient, req: Request, id?: string) {
  const yo = await quien(db, req);
  if (!yo) return { ok: false, error: 'Inicia sesión de nuevo' };
  const objetivo = id && /^[0-9a-f-]{36}$/i.test(id) ? id : yo.id;
  if (objetivo !== yo.id && !yo.es_admin) return { ok: false, error: 'Solo el administrador' };
  const { data: p } = await db.from('perfiles').select('es_admin').eq('id', objetivo).single();
  if (p?.es_admin) return { ok: false, error: 'La cuenta de administrador no se puede eliminar' };
  const archivos = [...await listarCarpeta(db, 'fotos', objetivo), ...await listarCarpeta(db, 'privado', objetivo)];
  await borrarRutas(db, archivos);
  const { error } = await db.auth.admin.deleteUser(objetivo);
  if (error) { await anotarFalla(db, 'eliminar_usuario', error); return { ok: false, error: error.message }; }
  await procesarPorBorrar(db);
  return { ok: true, archivos: archivos.length };
}

// G37 · Entrar con QR ({accion: 'qr_entrar'}): el computador entra con la sesión que aprobó el celular (núcleo qr.js + qr.sql).
async function qrEntrar(b: { token?: string; secreto?: string }) {
  const s = adminDb();
  const { data: email, error } = await s.rpc('cfx_qr_canjear', { p_token: String(b.token || ''), p_secreto: String(b.secreto || '') });
  if (error) return { ok: false, error: 'Actualiza la base de datos (falta Entrar con QR)' };
  if (!email) return { ok: false, error: 'El código venció o ya se usó' };
  const { data, error: e2 } = await s.auth.admin.generateLink({ type: 'magiclink', email: String(email) });
  if (e2) await anotarFalla(s, 'qr_entrar', e2);
  if (e2 || !data?.properties?.hashed_token) return { ok: false, error: 'No se pudo abrir la sesión' };
  return { ok: true, token_hash: data.properties.hashed_token };
}

async function limpiar(db: SupabaseClient, req: Request) {
  const yo = await quien(db, req);
  if (!yo?.es_admin) return { ok: false, error: 'Solo el administrador' };
  const { error: el } = await db.rpc('limpieza'); if (el) await anotarFalla(db, 'limpiar (limpieza)', el);
  let borrados = 0;
  for (let i = 0; i < 10; i++) { const n = await procesarPorBorrar(db, 500); borrados += n; if (n < 500) break; }
  const { data: huerfanos, error: eh } = await db.rpc('srv_huerfanos'); if (eh) await anotarFalla(db, 'limpiar (srv_huerfanos)', eh);
  const rutas = (huerfanos || []) as string[];
  if (rutas.length) borrados += await borrarRutas(db, rutas);
  return { ok: true, borrados };
}

// G211 · 🔒 Quién gatilla el POST sin acción (push, cola, limpieza): el cron de la base (manda { cron: cfx_cron_clave() }), la clave de servicio
// o, con `sesion`, alguien con sesión iniciada (las apps "empujan" el push al tiro). Base vieja sin cfx_cron_clave: pasa como antes.
// deno-lint-ignore no-explicit-any
async function llamadaInterna(s: any, req: Request, body: { cron?: unknown } | null, sesion = false): Promise<boolean> {
  const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const srv = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  if (srv && jwt === srv) return true;
  const { data: k, error } = await s.rpc('cfx_cron_clave');
  if (error) return error.code === 'PGRST202' || error.code === '42883';
  if (typeof k === 'string' && k !== '' && String(body?.cron || '') === k) return true;
  if (!sesion || !jwt) return false;
  const { data } = await s.auth.getUser(jwt);
  return !!data?.user;
}
const NO_AUTORIZADO = { ok: false, error: 'No autorizado: solo el cron de la base, el administrador o una sesión iniciada' };

if (Deno.env.get('SUPABASE_URL')) {
  Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
    // G99 a ⚡ Aviso de Mercado Pago (webhook): no se confía en lo que llega; la base vuelve a preguntarle a MP por esa referencia.
    { const ref = new URL(req.url).searchParams.get('cfx_mp'); if (ref) { try { const r = await adminDb().rpc('cfx_mp_aviso', { p_ref: ref.slice(0, 80) }); if (r.error) throw r.error; } catch (e) { await anotarFalla(adminDb(), 'aviso de pago (cfx_mp_aviso)', e); /* el cron revisa igual */ } if (new URL(req.url).searchParams.get('cfx_volver')) { try { const { data: v, error: ev } = await adminDb().rpc('cfx_pago_volver', { p_ref: ref.slice(0, 80) }); if (ev) await anotarFalla(adminDb(), 'volver del pago (cfx_pago_volver)', ev); if (typeof v === 'string' && /^https:\/\/[^\s"<>]+$/.test(v)) return new Response(null, { status: 303, headers: { ...CORS, Location: v } }); } catch { /* sin regreso */ } } return new Response('ok', { headers: CORS }); } }
    const json = (o: unknown, status = 200) =>
      new Response(JSON.stringify(o), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
    let paso = 'push';
    try {
      const body = req.method === 'POST' ? await req.json().catch(() => ({})) : {};
      const db = adminDb();
      if (['eliminar_usuario', 'qr_entrar', 'limpiar'].includes(body?.accion)) paso = body.accion;
      switch (body?.accion) {
        case 'ping':
          return json({ ok: true, version: VERSION, servicio: !!Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') });
        case 'eliminar_usuario':
          return json(await eliminarUsuario(db, req, body.id));
        case 'qr_entrar':
          return json(await qrEntrar(body));
        case 'limpiar':
          return json(await limpiar(db, req));
        default: {
          // G211 🔒 Push: cron, servicio o sesión iniciada (la app empuja al tiro). Borrar archivos: solo cron o servicio.
          const cron = await llamadaInterna(db, req, body);
          if (!cron && !(await llamadaInterna(db, req, body, true))) return json(NO_AUTORIZADO, 401);
          const reenviados = await reintentarPush(db, async () => {
            const { data: aj } = await db.from('ajustes').select('clave, valor').in('clave', ['vapid_public', 'vapid_private']);
            const k = Object.fromEntries((aj || []).map((r: { clave: string; valor: string }) => [r.clave, r.valor]));
            if (!k.vapid_public || !k.vapid_private) return false;
            webpush.setVapidDetails('mailto:soporte@codefix.app', k.vapid_public, k.vapid_private); return true;
          });
          const push = { ...(await enviarPush(db)), reenviados };
          const borrados = cron ? await procesarPorBorrar(db, 100) : 0;
          return json({ ok: true, ...push, borrados });
        }
      }
    } catch (e) {
      await anotarFalla(adminDb(), paso, e);
      return json({ ok: false, error: String((e as Error).message || e) }, 500);
    }
  });
}
