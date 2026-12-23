/* Estaciona · mapa principal (público), filtros, lista, búsqueda y mapas chicos. */
(function (g) {
  'use strict';
  const { $, esc, corto, clp, ico, imgMini, toast, modal, cerrarModal } = g.U;
  const cfg = g.EST_CONFIG;
  let mapa, capa, grupo, datos = [], cargado = null, ultimaCarga = 0, pedido = 0, yoMarca = null, iniciado = false;
  const F = { modalidad: '', max: 0, vehiculo: '', techado: false, acceso24: false, seguridad: false, carga: false, camara: false, porton: false };
  try { Object.assign(F, JSON.parse(localStorage.getItem('est:filtros')) || {}); } catch (e) { /* nada */ }

  /* ---------- Estilo del mapa (G198 · Estaciona #1): colores tipo Google Maps, gratis y sin API key ----------
     OpenFreeMap "liberty" (claro) / "dark" (oscuro). Rápido: el motor del mapa (maplibre, 800 KB) se carga
     recién al abrir un mapa y en paralelo con el estilo; el estilo ya limpio queda guardado en el teléfono
     (abre al tiro la próxima vez) y el service worker guarda las teselas. Si falla, OpenStreetMap. */
  const estilos = {};
  const minis = [];
  const CLAVE_ESTILO = 'est:estilo2:';
  function limpiarEstilo(base) {
    // Fuera lo pesado que no aporta para estacionar: relieve, imágenes satelitales y edificios 3D.
    const st = JSON.parse(JSON.stringify(base));
    st.layers = (st.layers || []).filter((l) => !['hillshade', 'raster', 'fill-extrusion', 'heatmap'].includes(l.type));
    const usadas = new Set(st.layers.map((l) => l.source).filter(Boolean));
    Object.keys(st.sources || {}).forEach((k) => { if (!usadas.has(k)) delete st.sources[k]; });
    return st;
  }
  function estiloLimpio() {
    const os = g.U.oscuro(), url = os ? (cfg.ESTILO_OSCURO || cfg.ESTILO) : cfg.ESTILO, k = CLAVE_ESTILO + url;
    if (estilos[k]) return estilos[k];
    let guardado = null;
    try { guardado = JSON.parse(localStorage.getItem(k)); } catch (e) { /* nada */ }
    const red = fetch(url).then((r) => { if (!r.ok) throw new Error('estilo'); return r.json(); }).then((base) => {
      const st = limpiarEstilo(base);
      try { localStorage.setItem(k, JSON.stringify({ t: Date.now(), st })); } catch (e) { /* sin espacio: igual funciona */ }
      return st;
    });
    // Guardado de menos de 7 días: se usa al tiro y se pone al día por detrás (sin trabajo repetido).
    if (guardado && guardado.st && Date.now() - guardado.t < 7 * 864e5) { red.catch(() => {}); estilos[k] = Promise.resolve(guardado.st); }
    else estilos[k] = red.catch((e) => { delete estilos[k]; if (guardado && guardado.st) return guardado.st; throw e; });
    return estilos[k];
  }
  // El motor vectorial se pide una sola vez, recién cuando hace falta (la app abre antes).
  let motor = null;
  function cargarMotor() {
    if (g.maplibregl && L.maplibreGL) return Promise.resolve(true);
    if (!motor) {
      const pon = (src) => new Promise((ok, mal) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = mal; document.head.appendChild(s); });
      // G227: el segundo archivo se va bajando mientras llega el primero (antes esperaba su turno).
      const pre = document.createElement('link'); pre.rel = 'preload'; pre.as = 'script'; pre.href = 'vendor/leaflet-maplibre-gl.js'; document.head.appendChild(pre);
      motor = pon('vendor/maplibre-gl.js').then(() => pon('vendor/leaflet-maplibre-gl.js')).then(() => !!(g.maplibregl && L.maplibreGL))
        .catch(() => { motor = null; return false; });
    }
    return motor;
  }
  function raster(m) {
    return L.tileLayer(cfg.TILES, { maxZoom: 19, className: 'tiles-gris' + (g.U.oscuro() ? ' tiles-oscuro' : '') }).addTo(m);
  }
  // Intenta el mapa vectorial; si no dibuja nada en 6 s (o falla), usa OpenStreetMap en gris.
  const vivo = (m) => m.getContainer().isConnected && (m === mapa || minis.includes(m));  // G225: el mapa chico ya cerrado no se toca (fallaba al cambiar rápido de pantalla)
  function teselas(m) {
    const ref = { capa: null };
    const respaldo = () => { if (ref.capa === 'raster' || !vivo(m)) return; if (ref.capa) { try { m.removeLayer(ref.capa); } catch (e) { /* nada */ } } ref.capa = 'raster'; ref.raster = raster(m); };
    const reloj = setTimeout(respaldo, 6000);
    Promise.all([cargarMotor(), estiloLimpio()]).then(([hay, st]) => {
      if (!hay) { clearTimeout(reloj); respaldo(); return; }
      if (ref.capa === 'raster' || !vivo(m)) return;
      ref.capa = L.maplibreGL({ style: st, interactive: false, fadeDuration: 0, refreshExpiredTiles: false, attributionControl: false }).addTo(m);
      const gl = ref.capa.getMaplibreMap();
      gl.on('error', (e) => { if (e && e.error && /Failed to fetch|NetworkError|Load failed/i.test(String(e.error.message))) { clearTimeout(reloj); respaldo(); } });
      gl.once('idle', () => { clearTimeout(reloj); if (!gl.queryRenderedFeatures().length) respaldo(); });
    }).catch(() => { clearTimeout(reloj); respaldo(); });
    return ref;
  }
  // Créditos del mapa (obligatorios por licencia) en un botón chico "ⓘ".
  function creditos(m) {
    m.attributionControl.setPrefix(false);
    m.attributionControl.addAttribution(cfg.ATRIBUCION);
    const el = m.attributionControl.getContainer();
    el.classList.add('creditos');
    el.onclick = (e) => { if (e.target.tagName !== 'A') el.classList.toggle('abierto'); };
  }

  /* ---------- Geocodificación (OpenStreetMap / Nominatim) ---------- */
  async function buscar(q) {
    const u = 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&countrycodes=cl&accept-language=es&viewbox=-71.0,-33.2,-70.4,-33.7&q=' + encodeURIComponent(q);
    const r = await fetch(u); if (!r.ok) throw new Error('Búsqueda no disponible');
    return (await r.json()).map((x) => ({ nombre: x.display_name, lat: +x.lat, lng: +x.lon }));
  }
  async function inverso(lat, lng) {
    try {
      const r = await fetch('https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&accept-language=es&lat=' + lat + '&lon=' + lng);
      const j = await r.json(); const a = j.address || {};
      const comuna = a.city || a.town || a.village || a.municipality || a.suburb || a.county || '';
      const calle = [a.road, a.house_number].filter(Boolean).join(' ');
      return { comuna, direccion: calle || (j.display_name || '').split(',').slice(0, 2).join(',') };
    } catch (e) { return { comuna: '', direccion: '' }; }
  }

  /* ---------- Precio para mostrar ---------- */
  function etiqueta(d) {
    const m = F.modalidad;
    if (m === 'hora' && d.ph) return corto(d.ph) + '/h';
    if (m === 'dia' && d.pd) return corto(d.pd) + '/día';
    if (m === 'mes' && d.pm) return corto(d.pm) + '/mes';
    if (d.pm) return corto(d.pm) + '/mes';
    if (d.pd) return corto(d.pd) + '/día';
    return corto(d.ph) + '/h';
  }
  function precioFiltro(d) {
    if (F.modalidad === 'hora') return d.ph; if (F.modalidad === 'dia') return d.pd; if (F.modalidad === 'mes') return d.pm;
    return d.pm || d.pd || d.ph;
  }
  const g84c = () => !datos.length || 'cam' in datos[0];
  function pasa(d) {
    if (F.modalidad === 'hora' && !d.ph) return false;
    if (F.modalidad === 'dia' && !d.pd) return false;
    if (F.modalidad === 'mes' && !d.pm) return false;
    if (F.max && precioFiltro(d) > F.max) return false;
    if (F.vehiculo === 'camioneta' && d.v !== 'camioneta') return false;
    if (F.vehiculo === 'auto' && d.v === 'moto') return false;
    if (F.techado && !d.t) return false;
    if (F.acceso24 && !d.h) return false;
    if (F.seguridad && !d.sg) return false;
    if (F.carga && !d.cg) return false;
    // G84 c: cámara y portón (solo si la base ya los trae)
    if (F.camara && g84c() && !d.cam) return false;
    if (F.porton && g84c() && !d.pt) return false;
    return true;
  }
  const caracs = (d) => [d.t && '🏠 Techado', d.h && '🕐 24 h', d.sg && '🛡️ Seguridad', d.cam && '📹 Cámara', d.pt && '🚪 Portón', d.cg && '⚡ Carga', d.v === 'moto' ? '🏍️ Moto' : d.v === 'camioneta' ? '🛻 Camioneta' : '🚗 Auto'].filter(Boolean);

  function popup(d) {
    return '<div class="pop">' + (d.f ? imgMini(d.f, '') : '') + '<div class="pop-c"><div class="pop-precio">' + esc(etiqueta(d)) + (d.d ? ' <span class="pill gold">PRO</span>' : '') + '</div>' +
      '<div class="muted small">' + esc(d.c || 'Santiago') + ' · ' + esc(caracs(d).slice(0, 3).join(' · ')) + '</div>' +
      '<a class="btn small block" style="margin-top:8px" href="#/e/' + d.id + '">Ver detalle</a></div></div>';
  }

  function pintar() {
    if (!grupo) return;
    grupo.clearLayers();
    const vis = datos.filter(pasa);
    vis.forEach((d) => {
      const m = L.marker([d.la, d.lo], {
        icon: L.divIcon({ className: 'pin-wrap', html: '<span class="pin' + (d.d ? ' prem' : '') + '">' + esc(etiqueta(d)) + '</span>', iconSize: [0, 0] }),
        zIndexOffset: d.d ? 1000 : 0
      });
      m.bindPopup(() => popup(d), { closeButton: false, offset: [0, -26] });
      grupo.addLayer(m);
    });
    $('mapaInfo').textContent = datos.length ? vis.length + ' disponible' + (vis.length === 1 ? '' : 's') + ' aquí' : '';
    if (!$('hojaLista').hidden) lista();
    const n = ['modalidad', 'max', 'vehiculo', 'techado', 'acceso24', 'seguridad', 'carga', 'camara', 'porton'].filter((k) => F[k]).length;
    $('bFiltros').classList.toggle('on', n > 0);
    chips();
  }

  let pidiendo = null;  // G227: zona que ya viene en camino (al abrir se pedía 2 veces la misma)
  async function cargar(forzar) {
    if (!mapa) return;
    const b = mapa.getBounds();
    if (!forzar && cargado && cargado.contains(b) && Date.now() - ultimaCarga < 90000) return pintar();
    if (!forzar && pidiendo && pidiendo.contains(b)) return;
    const p = b.pad(0.35), n = ++pedido; pidiendo = p;  // n: la respuesta atrasada de otra zona no tapa la de ahora
    try {
      const r = await g.Api.rpc('mapa', { p_s: p.getSouth(), p_w: p.getWest(), p_n: p.getNorth(), p_e: p.getEast() });
      if (n !== pedido) return;
      datos = r || []; cargado = p; ultimaCarga = Date.now();
      pintar();
    } catch (e) { if (n !== pedido) return; window.CFX_ERRORES && CFX_ERRORES.falla(e, 'mapa'); toast(e.message); }
    if (pidiendo === p) pidiendo = null;
  }

  function lista() {
    const c = mapa.getCenter();
    const vis = datos.filter(pasa).filter((d) => mapa.getBounds().contains([d.la, d.lo]))
      .map((d) => Object.assign({ dist: mapa.distance(c, [d.la, d.lo]) }, d))
      .sort((a, b) => (b.d - a.d) || (a.dist - b.dist));
    $('listaTit').textContent = vis.length + ' estacionamiento' + (vis.length === 1 ? '' : 's') + ' en esta zona';
    $('lista').innerHTML = vis.length ? vis.map((d) => '<a class="item" href="#/e/' + d.id + '">' + imgMini(d.f) +
      '<div class="grow"><b>' + esc(etiqueta(d)) + '</b>' + (d.d ? ' <span class="pill gold">PRO</span>' : '') +
      '<div class="small muted">' + esc(d.c || '') + ' · a ' + (d.dist < 1000 ? Math.round(d.dist) + ' m' : (d.dist / 1000).toFixed(1) + ' km') + '</div>' +
      '<div class="small">' + esc(caracs(d).join(' · ')) + '</div></div></a>').join('')
      : '<div class="vacio">' + ico('car') + '<p>No hay estacionamientos con estos filtros en esta zona.<br>Aleja el mapa o cambia los filtros.</p></div>';
  }

  function guardarF() { try { localStorage.setItem('est:filtros', JSON.stringify(F)); } catch (e) { /* nada */ } }
  function chips() {
    const op = [['modalidad', 'hora', 'Por hora'], ['modalidad', 'dia', 'Por día'], ['modalidad', 'mes', 'Mensual'],
      ['techado', true, '🏠 Techado'], ['acceso24', true, '🕐 24 h'], ['seguridad', true, '🛡️ Seguridad']].concat(g84c() ? [['camara', true, '📹 Cámara'], ['porton', true, '🚪 Portón']] : [], [['carga', true, '⚡ Carga']]);
    $('chipsFiltro').innerHTML = op.map((o, i) => '<button type="button" data-k="' + i + '" class="' + (F[o[0]] === o[1] ? 'on' : '') + '">' + o[2] + '</button>').join('');
    $('chipsFiltro').onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const o = op[+b.dataset.k];
      F[o[0]] = F[o[0]] === o[1] ? (o[0] === 'modalidad' ? '' : false) : o[1];
      guardarF(); pintar();
    };
  }
  function abrirFiltros() {
    const c = modal('<h2>Filtros</h2>' +
      '<label>¿Cómo quieres arrendar?</label><select id="fMod"><option value="">Cualquiera</option><option value="hora">Por hora</option><option value="dia">Por día</option><option value="mes">Mensual</option></select>' +
      '<label>Precio máximo</label><input id="fMax" type="number" inputmode="numeric" min="0" step="1000" placeholder="Sin límite">' +
      '<label>Vehículo</label><select id="fVeh"><option value="">Cualquiera</option><option value="moto">Moto</option><option value="auto">Auto</option><option value="camioneta">Camioneta / SUV grande</option></select>' +
      '<label class="check"><input type="checkbox" id="fT"> Techado</label><label class="check"><input type="checkbox" id="fH"> Acceso 24 horas</label>' +
      '<label class="check"><input type="checkbox" id="fS"> Con seguridad / conserjería</label>' + (g84c() ? '<label class="check"><input type="checkbox" id="fCam"> Con cámara</label><label class="check"><input type="checkbox" id="fPt"> Portón automático</label>' : '') + '<label class="check"><input type="checkbox" id="fC"> Carga para auto eléctrico</label>' +
      '<div class="row" style="margin-top:14px"><button class="btn sec grow" id="fLimpiar">Limpiar</button><button class="btn grow" id="fOk">Ver resultados</button></div>');
    c.querySelector('#fMod').value = F.modalidad; c.querySelector('#fMax').value = F.max || ''; c.querySelector('#fVeh').value = F.vehiculo;
    c.querySelector('#fT').checked = F.techado; c.querySelector('#fH').checked = F.acceso24; c.querySelector('#fS').checked = F.seguridad; c.querySelector('#fC').checked = F.carga;
    if (c.querySelector('#fCam')) { c.querySelector('#fCam').checked = F.camara; c.querySelector('#fPt').checked = F.porton; }
    c.querySelector('#fLimpiar').onclick = () => { Object.assign(F, { modalidad: '', max: 0, vehiculo: '', techado: false, acceso24: false, seguridad: false, carga: false, camara: false, porton: false }); guardarF(); pintar(); cerrarModal(); };
    c.querySelector('#fOk').onclick = () => {
      Object.assign(F, { modalidad: c.querySelector('#fMod').value, max: +c.querySelector('#fMax').value || 0, vehiculo: c.querySelector('#fVeh').value,
        techado: c.querySelector('#fT').checked, acceso24: c.querySelector('#fH').checked, seguridad: c.querySelector('#fS').checked, carga: c.querySelector('#fC').checked,
        camara: !!(c.querySelector('#fCam') && c.querySelector('#fCam').checked), porton: !!(c.querySelector('#fPt') && c.querySelector('#fPt').checked) });
      guardarF(); pintar(); cerrarModal();
    };
  }

  /* G202 Estaciona #4: GPS preciso. La primera lectura suele venir de la red (marca en la avenida):
     se escucha el GPS unos segundos (watchPosition) y se queda con la de mejor `accuracy`.
     alMejorar(p) se llama cada vez que mejora; listo(p|null) al final (null = sin ubicación). */
  function ubicarPreciso(alMejorar, listo, opc) {
    const o = Object.assign({ ms: 8000, meta: 15 }, opc || {});
    if (!navigator.geolocation) { listo(null); return () => {}; }
    let mejor = null, fin = false, id = null, tope = null;
    const terminar = () => { if (fin) return; fin = true; if (id != null) navigator.geolocation.clearWatch(id); clearTimeout(tope); listo(mejor); };
    id = navigator.geolocation.watchPosition((p) => {
      if (fin) return;
      if (!mejor || p.coords.accuracy < mejor.coords.accuracy) { mejor = p; alMejorar(p); }
      if (p.coords.accuracy <= o.meta) terminar();
    }, (e) => { if (e && e.code === 1) terminar(); }, { enableHighAccuracy: true, timeout: o.ms, maximumAge: 0 });
    tope = setTimeout(terminar, o.ms);
    return terminar;
  }

  let yoCirculo = null;
  function cercaDeMi(silencioso) {
    if (!navigator.geolocation) { if (!silencioso) toast('Tu navegador no permite ubicación'); return; }
    let primera = true;
    ubicarPreciso((p) => {
      const ll = [p.coords.latitude, p.coords.longitude], r = Math.min(p.coords.accuracy || 0, 2000);
      if (yoMarca) yoMarca.setLatLng(ll); else yoMarca = L.circleMarker(ll, { radius: 8, color: '#fff', weight: 3, fillColor: '#2563eb', fillOpacity: 1 }).addTo(mapa);
      // Círculo de precisión: muestra cuánto puede estar corrida la marca.
      if (yoCirculo) yoCirculo.setLatLng(ll).setRadius(r); else yoCirculo = L.circle(ll, { radius: r, color: '#2563eb', weight: 1, fillColor: '#2563eb', fillOpacity: 0.12, interactive: false }).addTo(mapa);
      if (primera) { mapa.setView(ll, 16); primera = false; } else mapa.panTo(ll);
    }, (p) => {
      if (!p) { if (!silencioso) toast('No pudimos obtener tu ubicación (revisa el permiso)'); return; }
      if (!silencioso && p.coords.accuracy > 60) toast('Ubicación aproximada (±' + Math.round(p.coords.accuracy) + ' m). Activa el GPS para más precisión.');
    });
  }

  // Cambió el modo claro/oscuro: se cambian solo las teselas (sin recargar la página ni mover el mapa).
  function repintar() {
    if (!mapa || !capa) return;
    [capa.capa, capa.raster].forEach((c) => { if (c && typeof c === 'object') { try { mapa.removeLayer(c); } catch (e) { /* nada */ } } });
    capa.capa = 'raster'; // la vuelta vieja (si aún carga) ya no se agrega
    capa = teselas(mapa);
  }
  function iniciar() {
    if (iniciado) return;
    iniciado = true;
    let vista = null;
    try { vista = JSON.parse(sessionStorage.getItem('est:vista')); } catch (e) { /* nada */ }
    mapa = L.map('mapa', { maxZoom: 19, zoomControl: false, attributionControl: true, minZoom: 5 }).setView(vista ? vista.c : cfg.CENTRO, vista ? vista.z : cfg.ZOOM);
    capa = teselas(mapa);
    creditos(mapa);
    grupo = L.markerClusterGroup({ maxClusterRadius: 45, showCoverageOnHover: false, spiderfyOnMaxZoom: true, disableClusteringAtZoom: 16 });
    mapa.addLayer(grupo);
    let t;
    mapa.on('moveend', () => {
      clearTimeout(t); t = setTimeout(() => cargar(false), 300);
      try { sessionStorage.setItem('est:vista', JSON.stringify({ c: mapa.getCenter(), z: mapa.getZoom() })); } catch (e) { /* nada */ }
    });
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => repintar());
    $('btnCerca').onclick = () => cercaDeMi(false);
    $('btnFiltros').onclick = abrirFiltros;
    $('btnLista').onclick = () => { $('hojaLista').hidden = false; lista(); };
    $('cerrarLista').onclick = () => { $('hojaLista').hidden = true; };
    // G189 🔎 Buscador universal (núcleo buscar.js) en la MISMA barra del mapa: direcciones + pantallas, opciones del Más y tus datos (js/app.js suma lo suyo).
    if (window.CFX_BUSCAR) {
      const res = document.createElement('div');
      $('fBuscar').after(res);
      CFX_BUSCAR.montar(res, { campo: $('qBuscar'), texto: 'Busca una dirección, comuna o algo de la app',
        fuentes: [{ k: 'direcciones', t: 'Direcciones', ico: 'pin', min: 3, max: 5, buscar: async (q) => (await buscar(q)).map((x) => ({
          t: x.nombre, ico: 'pin', accion: () => { mapa.setView([x.lat, x.lng], 16); } })) }] });
      $('fBuscar').onsubmit = (e) => e.preventDefault();
    }
    let tb;
    if (!window.CFX_BUSCAR) $('qBuscar').addEventListener('input', () => {
      clearTimeout(tb);
      const q = $('qBuscar').value.trim();
      if (q.length < 3) { $('resBuscar').hidden = true; return; }
      tb = setTimeout(async () => {
        try {
          const r = await buscar(q);
          $('resBuscar').innerHTML = r.length ? r.map((x, i) => '<button type="button" data-i="' + i + '">' + esc(x.nombre) + '</button>').join('') : '<button type="button" disabled>Sin resultados</button>';
          $('resBuscar').hidden = false;
          $('resBuscar').onclick = (e) => {
            const b = e.target.closest('button[data-i]'); if (!b) return;
            const x = r[+b.dataset.i]; mapa.setView([x.lat, x.lng], 16); $('resBuscar').hidden = true; $('qBuscar').blur();
          };
        } catch (e) { window.CFX_ERRORES && CFX_ERRORES.falla(e, 'mapa · buscar'); /* sin red */ }
      }, 450);
    });
    if (!window.CFX_BUSCAR) $('fBuscar').onsubmit = (e) => { e.preventDefault(); const b = $('resBuscar').querySelector('button[data-i]'); if (b) b.click(); };
    chips();
    cargar(true);
    if (!vista && navigator.permissions) {
      navigator.permissions.query({ name: 'geolocation' }).then((p) => { if (p.state === 'granted') cercaDeMi(true); }).catch(() => {});
    }
  }

  /* ---------- Mapas chicos ---------- */
  function mini(el, lat, lng, exacta) {
    const m = L.map(el, { maxZoom: 19, zoomControl: false, attributionControl: false, dragging: !L.Browser.mobile, scrollWheelZoom: false, tap: false }).setView([lat, lng], exacta ? 16 : 15);
    minis.push(m);
    teselas(m);
    if (exacta) L.marker([lat, lng], { icon: L.divIcon({ className: 'pin-wrap', html: '<span class="pin sel">📍 Aquí</span>', iconSize: [0, 0] }) }).addTo(m);
    else L.circle([lat, lng], { radius: 250, color: '#2563eb', weight: 2, fillOpacity: 0.12 }).addTo(m);
    setTimeout(() => { if (minis.includes(m)) m.invalidateSize(); }, 150);
    return m;
  }
  // Mapa para marcar la ubicación al publicar: toca o arrastra el pin.
  function selector(el, lat, lng, alCambiar) {
    const ini = lat ? [lat, lng] : (mapa ? [mapa.getCenter().lat, mapa.getCenter().lng] : cfg.CENTRO);
    const m = L.map(el, { maxZoom: 19, zoomControl: true, attributionControl: false, tap: false }).setView(ini, lat ? 17 : 13);
    minis.push(m);
    teselas(m);
    let mk = null;
    const poner = (ll, avisar) => {
      if (!mk) {
        mk = L.marker(ll, { draggable: true, icon: L.divIcon({ className: 'pin-wrap', html: '<span class="pin sel">📍 Tu estacionamiento</span>', iconSize: [0, 0] }) }).addTo(m);
        mk.on('dragend', () => { const p = mk.getLatLng(); alCambiar(p.lat, p.lng); });
      } else mk.setLatLng(ll);
      if (avisar) alCambiar(ll[0], ll[1]);
    };
    if (lat) poner([lat, lng], false);
    m.on('click', (e) => poner([e.latlng.lat, e.latlng.lng], true));
    setTimeout(() => { if (minis.includes(m)) m.invalidateSize(); }, 150);
    return { mapa: m, mover(la, lo) { m.setView([la, lo], 17); poner([la, lo], true); } };
  }

  g.Mapa = {
    iniciar, buscar, inverso, mini, selector, caracs, repintar, ubicarPreciso,
    // Libera los mapas chicos (WebGL) al salir de una pantalla.
    limpiar() { while (minis.length) { try { minis.pop().remove(); } catch (e) { /* ya no existe */ } } },
    refrescar() { if (mapa) { setTimeout(() => { mapa.invalidateSize(); cargar(false); }, 60); } },
    recargar() { if (mapa) cargar(true); }
  };
})(window);
