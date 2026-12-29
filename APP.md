# APP.md · 🅿️ Estaciona

Leer esto antes que el código (G42j). Repo `Estacionamiento` · id `estaciona` · Supabase wphxtspicejywwzlbuux.
UN solo tipo de cuenta (sin equipo, sucursales, parquímetro ni EV). Su WhatsApp NO se publica solo.

## 🗺️ Mapa corto (G212)
| URL | Qué es | Código |
|---|---|---|
| `/` | App única (SPA por `#/`): 🗺️ mapa de estacionamientos, buscar, reservar/arrendar, mis estacionamientos, mensajes, Más | index.html + js/app.js |
| `/conoce/` | G232 Página para Google (no editar: se arma en centromando nucleo/portada.py CONOCE) | conoce/index.html |
| `#/admin` | Panel propio: verificaciones, denuncias, usuarios (precios, planes y versiones = CM) | js/admin.js |
| `/actualizar.html` | Pantalla de "Actualizando" | actualizar.html |
- Propios: `js/app.js` (pantallas), `js/base.js` (servidor, sesión, fotos, íconos, QR, modales; pasa `pro` a CFX_AYUDA), `js/mapa.js` (maplibre a pedido, estilo guardado 7 días), `js/admin.js`, `js/config.js` (VERSION; la base que pide el panel sale de version.json → bd, G213). El resto de `js/*.js` = núcleo.
- Base: `supabase/instalar.sql` ('version_bd' ~l.900; termina con "Estaciona instalada ✅ versión N") · función Edge `enviar`.
- Tablas propias: estacionamientos, perfiles, arriendos, accesos, patentes, esperas, favoritos, licencias, verificaciones, denuncias, calificaciones, conversaciones/mensajes, pagos, cierres…
- Versiones: SIEMPRE `python3 SaaS/nucleo/versiones.py --subir estacionamiento`.
- 🧭 Josué decide: 3 formas de arriendo mensual → dejar una.

## Historial

- G213: `Api.ajustes()` = guardados en el teléfono (CFX_COLA.fresco); `Api.ajustes(true)` = recién pedidos. Prueba: SaaS/pruebas/g213p5.js.

- G198 (2.89 · núcleo 4.04): 🗺️ mapa rápido: js/mapa.js cargarMotor() (maplibre + leaflet-maplibre se cargan al abrir un mapa, ya no en index.html) en paralelo con estiloLimpio() (guardado 7 días en localStorage 'est:estilo2:'); config ESTILO = OpenFreeMap liberty, ESTILO_OSCURO = dark; sw.js caché 'est-teselas' (1500) que no borra Actualizar. Prueba: SaaS/pruebas/g198f.js.
- G189 (2.78 · núcleo 3.92): 🔎 la barra del mapa ES el buscador universal (js/mapa.js: CFX_BUSCAR modo campo sobre #qBuscar, direcciones = fuente) + js/app.js registrarBuscador() en iniciar(): atajos #/mas/…, mis_arriendos → #/r/id, mis_estacionamientos → #/e/id. Prueba: SaaS/pruebas/g189.js estaciona.

## 🅿️ Reservas (G84)
- Tabla `arriendos` (instalar.sql ~l.71 + columnas ~l.955) · funciones: solicitar_arriendo (con p_patente), subir_comprobante, responder_arriendo, cerrar_arriendo (cancelar/finalizar/devuelto; finalizar antes = devolución proporcional en devolver_monto), pedir_extension / responder_extension (ext_*), mis_arriendos.
- Patentes: tabla `patentes` + mis_patentes/guardar_patente/borrar_patente/patente_arriendo. Pantallas en js/app.js: reservar(), vReserva(), vPatentes() (Más → Mis patentes).
- 🔎 Filtros (G84 c): js/mapa.js F + pasa() + chips() + abrirFiltros(); características en estacionamientos (techado, acceso24, seguridad, carga, camara, porton); mapa() devuelve t,h,sg,cg,cam,pt; g84c() = la base ya trae cam. Publicar: js/app.js #pCam/#pPt. Prueba: SaaS/pruebas/g84c.js.
- ⏰🔔🔁 (G84 d+e, bd 46): avisar_por_terminar() y renovar_mensuales() las llama liberar_vencidas(); trigger arr_liberado → _alerta_liberado (alerta de zona); renovar_arriendo(id, si) y comprobante_extension(id, ruta) las llama js/app.js (#rRenovar, #rExtComp/#rExtSubir en vReserva). mis_arriendos trae renovar y ext.auto/ext.pago. Prueba: SaaS/pruebas/g84d.js.
- Versiones: js/config.js l.9 + version.json + instalar.sql ('version_bd'). Prueba: SaaS/pruebas/g84.js.
- G100 a (2.14.92 · bd 57): ⚡ _cobro_listo(dueño) = link activo o MP conectado → mi_cuenta.link_listo, panel.falta.link y guía. Prueba: SaaS/pruebas/g100.js.
- G99 a (2.14.91 · bd 56 · enviar 1.3): ⚡ aviso instantáneo de Mercado Pago (núcleo): cfx_mp_aviso_url_app · enviar atiende ?cfx_mp=. Prueba: SaaS/pruebas/g99.js.
- G98 (2.14.90 · bd 55): ⚡ pago con el Mercado Pago del dueño (núcleo mp_negocio.sql): arriendo_mp_pagar/arriendo_mp_revisar(id) · mis_arriendos.mp · refs 'arriendo:<id>' y 'ext:<id>:<ext_at>' (🔁 mes / más tiempo) · gancho cfx_mp_neg_pagado_app acepta como el dueño (responder_arriendo / responder_extension) · columnas mp_desde/mp_pago · js/app.js [data-mp] en vReserva, volver ?mp=<id>#/r/<id> · dueño: Más → 💳 Links de pago (#lkMp). Prueba: SaaS/pruebas/g98.js.

- G95 (2.14.87 · bd 52): la cuenta parte FREE (_nuevo_usuario sin dias_regalo) · cfx_pro_prueba_app → plan_origen 'prueba' · cuentas de antes anotadas 1 vez (g95_pruebas). Prueba: SaaS/pruebas/g95.js.

- G104 (2.14.96 · bd 61): 🧩 4 módulos más → 🌙 tarifas (estacionamientos.finde_pct/noche_pct · _tarifa_total por hora/día, no mes · tarifa_guardar) · 🔁 frecuentes (perfiles.frec_pct/frec_desde · _desc_frecuente: se usa el MAYOR entre este y el de estadía larga · frecuentes/frecuentes_guardar) · 📅 calendario (tabla cierres · _cierre_choca en solicitar_arriendo · cierres_mios/cierre_guardar/cierre_borrar) · 🔔 avisame (tabla esperas · espera_anotar/esperas_mias · trigger est_espera al volver a disponible). Ficha: estacionamiento_detalle.g104 = _g104_ficha(e, me). Hojas de Más: T.querySelector (ids duplicados). Prueba: SaaS/pruebas/g104b.js.

## 🧠 Del núcleo: falta aplicar aquí
- G48 (núcleo 2.77): revisar en el celular ✋ mover secciones desde el título y 🎨 Color y modo → Colores a tu gusto (fondo, texto, íconos y +); si la app pinta íconos o fondo con colores fijos, pasarlos a var(--cfx-icono)/var(--cfx-fondo).
- G37: ✅ comprobante.js del núcleo (lo abre pagos.js). Falta: 🔑 entrar con QR (la función ya atiende qr_entrar): #lQR en el ingreso + ?qr=, como CM/Reservaki.
- G42 (núcleo 2.75, ya activo solo): ⬆️ subir, 🪟 ventanas del núcleo (✕+Cerrar / ← Volver), 📌 títulos fijos y ✋ ordenar en CFX_AJUSTES/CFX_MENU. Falta aquí: ✋ marcar otras listas propias con data-cfx-orden si sirve; 🪟 revisar ventanas propias (dialog) que no usan la hoja del núcleo; 🔐 usar CFX_TAPAR en avisos de enlace/validación y CFX_URL en links que pone el negocio (boleta, pago).
- G43: revisar la tarjeta "🚀 Termina de armar tu negocio" (núcleo) en el inicio (o marcar data-cfx-guia); afinar guiaPasos (#/publicar, #/mas/perfil → campo exacto); quitar avisos propios de instalar/notificaciones si se repiten.
- G106 (2.14.98 · bd 62): ⚡ pago automático del arriendo mensual (suscripción de MP del dueño, ref 'auto:<id>'): arriendo_mp_auto / _revisar (?mpa=) / _quitar + gancho cfx_mp_neg_sub_app (cobro → +1 mes) · renovar_mensuales/renovar_arriendo la apagan · _auto_activo(id). Pantalla: vReserva #rAuto (#rAutoSi / #rAutoNo). Prueba: SaaS/pruebas/g106.js.
- G107 (2.15 · bd 64): 💳 pago con el Flow (Webpay) del dueño: arriendo_mp_pagar(id, volver, p_medio) · mis_arriendos.medios · js/app.js mpBotones(x, monto) [data-mp="mp"|"flow"] · ⚡ pago automático (G106) sigue SOLO con MP (cfx_mp_neg_mp). Dueño: Más → 💳 Links de pago (tarjeta Flow debajo de #lkMp). Prueba: SaaS/pruebas/g107.js.

- 🧩 G112 b · Packs 🌱 Básico · ⭐ Normal (clave `crecer`, destacado) · 💎 Completo, iguales en las 6; precios y módulos: SaaS/LANZAMIENTO.md (Módulos, paso 3). Solo cambian si siguen de fábrica.
- 🎬 G112 d · Estudio de contenido = 🧩 módulo 'estudio' (núcleo estudio.sql/estudio.js; ayuda.js lo carga al abrir: CFX_ESTUDIO.montar(zona, { rpc, probar, nombre })). Datos en cfx_estudio (solo el dueño por funciones). Entra en ⭐ Normal (si sigue de fábrica) y 💎 Completo. Dónde: Más → 🎬 Estudio de contenido (k 'estudio').
- G113 (núcleo 3.21): ☰ Más en páginas que se deslizan de lado (pestañas + ⇅ ordenar/renombrar por persona), ≥ 900 px opciones en grilla pareja, 🗂️ CFX_CAJA y CFX_DIALOGO { lista } disponibles para elegir entre muchas opciones / mostrar listas.
- 🗂️ G117 (2.25): Más → 💳 Links de pago → cada espacio: 🏦 Escribir datos de banco por campos (núcleo CodeFixVitrina.transferencia opcional sobre .lkTxt; links_pago.texto). Reserva: texto en líneas + 📋 Copiar datos.
- ⚠️ G128 b (2.31 · bd 71): _cobro_listo cuenta 🏦 links_pago.texto · Mis estacionamientos → CFX_COBRO.sinMedios (#pubSinMedio, Api.cuenta.link_listo) · vReserva sin url y con texto → 🏦 Transfiere + 📋. Prueba: SaaS/pruebas/g128b.js.
- G140 (núcleo 3.36): Mi perfil → 🎨 Personalizar (ex Color y modo): temas listos, barra de abajo (tipo/tamaño/nombres), ↩️ de fábrica; se guarda en public.cfx_personal (nucleo/sql/personal.sql). Prueba: SaaS/pruebas/g140.js.
- 📱 G141 (núcleo 3.37): 🔗 Mis redes (CodeFixVitrina.redes + nucleo/sql/redes.sql, gancho cfx_redes_llave_app en instalar/schema) y 🎬 Estudio por link + 📸 pantallazo + 📊 gráficos + 💡 ideas sin base (nucleo/est-links.js). Pruebas: SaaS/pruebas/g141.js, g141b.js.
- 🛡️ G144 (núcleo 3.40): sin fila "Panel de administración" ni limpieza/respaldo dentro de la app (todo en CM → Apps) · .cfx-num/.cfx-redondo (círculo perfecto) · 🎤/⬜ = íconos de línea · 💬 WhatsApp del registro → Mis redes (cfx_redes_con_wa; gancho cfx_whatsapp_app donde aplica; uno solo, el botón antiguo se oculta con redes.unWa) · .assetsignore: notas, SQL y pruebas NO se publican.
- 🙂 G148 (2.43, núcleo 3.43): perfiles sin ícono → foto o la letra del nombre (el ícono guardado se conserva, no se muestra).
- 🔁 G162 (2.56 · bd 81, núcleo 3.56): módulo 'suscripciones' = 🔁 Arriendos recurrentes (núcleo recurrente.js; nombre + WhatsApp del arrendatario, sin cuenta amarrada). Gancho cfx_negocio_nombre_app (perfiles.nombre). Prueba g162b.js.

## 📱 G164 b (2.71 · bd 84, núcleo 3.83)
- ✏️ Nombre propio de cada equipo (⚙️ Mi cuenta → Avanzado → 📱 Mis equipos → ✏️). 📱 Equipos extra a la venta: tarjeta **Más equipos conectados** arriba de 🧩 Módulos y en Mis equipos (+1/+3/+5, precio por equipo desde el CM, $500 por defecto). Todo en el núcleo (equipos.js, equipos.sql); la app no tiene código propio.

## 📱 G164 (2.61 · bd 83, núcleo 3.62)
- Máx. equipos por cuenta (tope del CM → Control → 📱 Equipos, por defecto 3): núcleo equipos.js en el <head> + sql/equipos.sql (bloque núcleo de instalar.sql). Sin código propio de la app. Mi perfil → Avanzado → 📱 Mis equipos. Prueba SaaS/pruebas/g164.js.

## 🧩 G195 (núcleo 4.00) módulos = derechos de uso
Fichas en cfx_modulos_registro (bloque G195 al final de instalar.sql: cfx_modulos_fichas(lista, premium) + cfx_modulos_app lee el registro). Módulo nuevo → agregarlo a esa lista (llega APAGADO al precio general). Acceso SOLO con cfx_modulo_de. Precios/ofertas/cupones/regalos: CM → Control → 🧩 Módulos. ⭐ Premium de fábrica: ganancias, calendario (10 fichas).

## 📣 G199 a (2.90 · bd 91, núcleo 4.02)
- 🧩 módulo 'promos' (núcleo anuncios.sql + CFX_ANUNCIOS.promos de ayuda.js): gancho `cfx_promo_negocios_app(u)` = dueños a quienes u les arrendó (aceptado o finalizado, sin uno mismo). Ficha al final de la lista G195 (llega APAGADA; con la venta apagada, Premium). Más → 📣 Promo destacada (k 'promoapp'). La tarjeta la ven quienes le arrendaron al abrir la app. Prueba SaaS/pruebas/g199a.js.

## 🧠 G209 (2.100 · bd 99, núcleo 4.10)
- 🧠 Asistente IA (núcleo ia.js, módulo 'ia' APAGADO): busca en tus datos, responde preguntas (¿cuánto vendí?, ¿quién me debe?), ☀️ Tu día con consejos del Análisis nocturno y conversa con contexto. Pruebas: SaaS/pruebas/g209a…e.js.

## 🧠 G208 (2.99 · bd 98, núcleo 4.09)
- Módulo 🧠 Asistente IA (núcleo js/ia.js; ficha 'ia' APAGADA). Con el módulo prendido sale solo en el Más (Inteligencia) y en el buscador; 📸 lee patentes. Prueba: SaaS/pruebas/g208.js.

## 🗂️ G207 (2.98 · bd 97, núcleo 4.08)
- Más agrupado por categoría (js/app.js: CFX_MENU.montar(…, { categorias: true, nombres: { negocio: g } })). ❤️ Favoritos pasa a "Tus autos" (es del que arrienda). Prueba: SaaS/pruebas/g207.js.

## ⛓️ G209 dominio + módulos universales (2.101 · bd 100, núcleo 4.11)
- Módulos núcleo (APAGADOS): 📋 ficha por patente · 📅 arriendos mensuales (sin página pública; link ?arriendo= abre ver/firmar). Sin encargos, garantías, tallas ni ofertas (tablas existen, sin ficha). Detalle: SaaS/CADENA.md. Prueba: SaaS/pruebas/g209p1…p6.

## ⛓️ G211 🛠️ arreglos de la revisión de las 6 apps (2.104 · bd 102 · función 1.5, núcleo 4.14)
- cfx_negocio_rubro_app = estacionamiento · cfx_aviso_cliente_app (solo cuenta → ?arriendo=…) · función enviar 1.5: push con cron/servicio/sesión; borrar archivos solo cron/servicio (estaciona-push manda la clave). Pruebas g211p1…p6. Detalle: docs/CADENA-G211.md (en el CM).

## ⛓️ G210 🚀 lanzamiento de módulos uno a uno (2.102 · bd 101, núcleo 4.12)
- gancho cfx_modulos_plan_app() (FREE avisame, contador · PREMIOS ganancias, calendario) + cfx_modulo_usado_app (descuentos, tarifas, frecuentes, acceso) · pop-up 🚀 al lanzar (núcleo lanzamientos.sql + ayuda.js). Lo lanza Josué en CM → 🧩 Módulos → 🚀 Lanzamientos. Detalle: SaaS/docs/CADENA-G210.md.
- 🎨 Íconos (2.108 · núcleo 4.18 · bd y función sin cambio): emoji de la interfaz sin dibujo → se agrega en centromando/nucleo/iconos.js (catálogo P + asignar) y se sincroniza; nunca a mano en la app. Avatares y selectores de emojis quedan a color (contenido).
- 🛟 G214 (2.107 · bd 104 · núcleo 4.17 · enviar 1.6): capturador universal de errores = js/errores.js (núcleo, PRIMERO en el <head>). App PILOTO. Se prende por app en CM → Control → 🩺 Salud. Error que un catch esconde → CFX_ERRORES.falla(e, 'dónde'). Función nueva que solo lee → node SaaS/pruebas/lecturas.js. Detalle: SaaS/docs/CADENA-G214.md.

## 🔒 G215 (2.109 · núcleo 4.19 · bd y función sin cambio) Apagados
- ☰ Más: lo que el negocio no tiene encendido va junto a la pestaña "Apagados" (núcleo CFX_CATEGORIAS, x.apagado); al encenderlo vuelve solo a su categoría. js/app.js vMas: enc(k) con mis_modulos; el menú espera la respuesta máx. 2,5 s (MENU_LISTO). Estadísticas sale '🔒 PRO'.
- Opción nueva de un módulo → ponerle su candado igual. ✕ de la demo redonda (núcleo). Prueba: centromando/pruebas/g215b.js
- 🪶 G213 (2.110 · bd 104 · núcleo 4.20 · bd y función sin cambio): los archivos del núcleo en `js/` van REDUCIDOS: se editan solo en centromando/nucleo/ y se sincronizan. Todos los `<script src>` con defer + fetchpriority="high" (los pone sincronizar.py); lo que necesita todo cargado → CFX_LISTO(f). Detalle: SaaS/docs/CADENA-G213.md.
- G218 🧠 (2.113 · bd 106 · núcleo 4.23) notas y recordatorios (abren #/avisos); sin ventas. Prueba: SaaS/pruebas/g218e.js.
- G220 🧠 (2.115 · núcleo 4.25) js/app.js `conectarIA`: cambia el estado de tus estacionamientos y guarda patentes, con deshacer; ventas no (los cobros salen de las reservas). Prueba: SaaS/pruebas/g220b.js.
- G217 🧹 (2.112 · bd 105 · núcleo 4.22 · función sin cambio) `navAdmin` ya no da error al entrar un socio · ingreso más claro. Pruebas: SaaS/pruebas/g217p1.js y g217p5.js.
- G216 🙈 (2.111 · bd 105 · núcleo 4.21 · función sin cambio) Módulos ocultos de fábrica: arriendos y suscripciones; el arriendo mensual es el precio Mensual de la reserva. supabase/instalar.sql → cfx_modulos_ocultos_fabrica. Quien los tiene o usó los sigue viendo; se muestran en CM → 🧩 Módulos → 👁️. Prueba: SaaS/pruebas/g216p3.js.
- G225 2/6 🧹 (sale con G225): al eliminar la cuenta o el negocio, el núcleo limpia sus cfx_* (`cfx_cuenta_borrar`). Se conservan pagos y boletas. Prueba: SaaS/pruebas/g225p2.js.
- G225 🎯 Ajuste fino (2.119 · bd 110 · núcleo 4.30 · función sin cambio): js/mapa.js sin error al salir rápido de una ficha · dos `mis_links` a la vez ya no chocan · etiquetas verde y ámbar en claro · push con la clave anon (los "401 Missing authorization") · tareas con tope de 20 s.
- G226 1/6 🧾: si quien arrendó elimina su cuenta, el dueño conserva los arriendos pagados sin sus datos: trigger `perfil_arrendatario` → `_arrendatario_eliminado()`; `arriendos.arrendatario` ya no tiene llave foránea (queda un id al azar), usar `_pj_o()` para mostrar a la otra persona. Prueba: SaaS/pruebas/g226p1.js.
- G226 2/6: `_turno(lugar)` = reservas de a una por lugar · sumar días o meses SIEMPRE con `_mas` / `_fin_mas` (hora de Chile; los meses se cuentan desde el inicio), no con `_unidad * n` · el dueño no puede borrar un lugar con reservas activas, devoluciones o saldos pendientes. Prueba: SaaS/pruebas/g226p2.js.
- G226 5/6: pantalla que espera al servidor → `const va = aqui();` y `if (!va()) return;` después de cada `await` (js/app.js) · `sesion()` en js/base.js · `actualizarAhora` borra la caché ANTES de quitar el sw (el sw.js conserva la versión que encuentra).
- G226 🔎 Revisión completa (2.120 · bd 111 · núcleo 4.31 · enviar 1.7): lo de cada parte está en las líneas "G226 N/6" de este archivo; detalle en centromando/docs/CADENA-G226.md.
- G227 🚀 Velocidad (2.121 · bd 111 · núcleo 4.32 · función sin cambio): `qrcode.js` y `admin.js` solo al usarlos; el motor del mapa se pide desde el `<head>`. `nucleo/adelanto.js` (`window.CFX_PIDE` en el `<head>`: lo que el Inicio pide siempre; si cambia un pedido, cambiarlo ahí) · `nucleo/tarde.js` (pagos, vitrina, respaldo y modulos llegan después: `CFX_TARDE.traer('…')`) · sw.js sin íconos de 512 ni letras que no se usan. Detalle en centromando/docs/CADENA-G227.md.
- G228 🎨 Todo cuadradito (2.122 · bd 111 · núcleo 4.33 · base y función sin cambio): solo aspecto, al final de `css/app.css` ("G228 📐") y de `nucleo/tema.css`. Letra de color → `--cfx-marca-tx`, `--cfx-mal-tx`, `--cfx-ok-tx` (nunca de fondo) · fila de botones y campos = misma altura · botón que se toca ≥ 40 px · montos nunca partidos. Antes de publicar algo visual: `pruebas/alineado.js`. Detalle en centromando/docs/CADENA-G228.md.
- 🩺 Instalar sin fallas falsas (24/12; 2.123 · bd 111 · núcleo 4.33 · función sin cambio): `registrarSW` (js/app.js): si el navegador responde vacío, la app sigue como página; si se corta la señal al bajar sw.js, se anota como `red` y no como falla. Prueba `errores_sw.js`.
- G229 🗂️ Módulos simples (2.124 · bd 112 · núcleo 4.35 · función sin cambio): Más = Ventas · Clientes · Mi negocio · Ajustes; una opción con `apagado: true` no se pinta (nada de candados ni "Apagados") · lo que se vende y no tiene está solo en 🛒 Adquirir módulos (combos arriba) · Mi plan lleva a los combos (`combos` en CFX_PLAN.pintar); combo Completo → 💎 Pro. Prueba g229b.js (CM).
- G230 🚀 Lanzamientos fáciles (2.125 · bd 113 · núcleo 4.36 · función sin cambio): lo que el negocio obtuvo dice 🆕 7 días en ☰ Más y en 🛒 Adquirir módulos; pop-up de lanzamiento 7 días, hasta 2 al día; precio de lanzamiento conservado mientras pague a tiempo. Detalle: centromando/docs/CADENA-G230.md.
- 💰 G233 Planes sin módulos (2.128 · bd 114 · núcleo 4.39): ningún módulo viene con el plan; los gratis son la lista `free` de `cfx_modulos_plan_app`, el resto parte apagado y se compra. Rige al aplicar 🧹 en el CM. Ganchos: `cfx_premium_hasta_app` (hasta cuándo conserva lo suyo) · `cfx_crece_app` (consejo 📈 según uso) · `cfx_modulo_extra_app` + `solo_limites()`: ⭐ destacar ya no lo da Premium por su límite `destacado` (`_plan`).
- 🛸 G234 (2.129 · bd 115 · núcleo 4.40 · función sin cambio): El socio (CM → Control → 🤝 Socios) ya no administra (`cfx_es_socio()` responde siempre que no). Aquí no hay negocios que crear.
- 🔔 G235 Avisos, temporadas y campañas (2.131 · bd 117 · núcleo 4.42 · función sin cambio; detalle en centromando docs/CADENA-G235.md): turno único de avisos y precio de temporada vienen del núcleo. Ganchos propios: `cfx_avisar_promo` (promo al teléfono) · `cfx_temporadas_app` (fechas que le sirven) · `cfx_promo_clientes_app` y `cfx_promo_ventas_app` (🎉 Campañas de temporada, módulo `fechas`, llega en espera): cliente y compra = arriendo aceptado o finalizado.
