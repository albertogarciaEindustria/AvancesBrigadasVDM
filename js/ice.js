/* Reporte ICE (ice.html): acceso con usuario + contraseña y las secciones de
 * la unidad (información del sistema con las descargas, On Premise y Home
 * Market con sus rankings, mapa, semanas del mes, cinética de los auditores
 * (js/ice-extra.js), ÉPICAS de preventa y de farmers (js/ice-preventa.js), Mix de tipos de cliente,
 * zonas de brigadistas e impulsores por polígono (solo Zaragoza: mapa con las zonas de cada día y
 * su recorrido, y ZIP con el PDF de cada zona del día: foto del mapa, listado y semanas de los P3),
 * rutas de preventa y de farmers (con la zona de cada farmer y sus clientes
 * cercanos) con sus impresiones (ZIP con PDF y tablas PNG, js/tablas-png.js) y polígonos en KMZ: concentración ICE,
 * jefaturas y zonas que más restan). Un usuario administrador entra a
 * js/ice-admin.js (todas las unidades) y desde ahí abre cualquier unidad.
 *
 * "Lo que le faltó" a un cliente = la submétrica que más puntos le quitó en su
 * última evaluación ICE (la del mes si ya se evaluó; elemento 17 de cada
 * cliente, ver _datos_ultima en Programas/publica_ice.py).
 *
 * Fichas de cliente: cada barra de submétrica dice su %, los puntos que sumó de
 * su total y los que perdió (puntos oficiales del formato con que se calificó);
 * al tocarla sube desde abajo el checklist de esa submétrica para ese cliente
 * (js/ice-checklist.js, reglas en Programas/checklist_ice.py).
 *
 * El usuario se normaliza (sin acentos, símbolos ni mayúsculas) y su hash dice
 * qué archivo pedir: datos/ice/u-<hash>.js trae, cifrados con la contraseña,
 * el nombre del archivo de datos de la unidad y su llave. Los datos
 * descifrados viven solo en memoria: "Salir" recarga la página. Ver
 * Programas/publica_ice.py. */
const Ice = (function () {
  'use strict';
  const { esc, num } = Util;
  const A = Graficas.aux;

  // ── Colores del manual de marca ──────────────────────────────────────
  const ROJO = '#F40000', NEGRO = '#000000', GRIS = '#8C8C8C', GRIS_OSC = '#4D4D4D', GRIS_TINTA = '#6E6E6E',
        BLANCO = '#FFFFFF';
  const COLOR_CANAL = { 'Traditional': ROJO, 'On Premise': NEGRO, 'Todas': GRIS };
  const PRIO = {
    0: { nombre: 'No ICE', corto: '—', clase: 'p0' },
    1: { nombre: 'Prioridad 1', corto: 'P1', clase: 'p1', relleno: ROJO, borde: BLANCO, radio: 7.5, grosor: 2 },
    2: { nombre: 'Prioridad 2', corto: 'P2', clase: 'p2', relleno: NEGRO, borde: BLANCO, radio: 6.5, grosor: 2 },
    3: { nombre: 'Prioridad 3', corto: 'P3', clase: 'p3', relleno: BLANCO, borde: GRIS_OSC, radio: 6, grosor: 2.5 },
    4: { nombre: 'No prioritario', corto: 'NP', clase: 'p4', relleno: '#BDBDBD', borde: BLANCO, radio: 4.5, grosor: 1 },
  };
  const SAL = 'ICE-VDM:';        // igual que SAL_USUARIO de Programas/publica_ice.py
  const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre',
                 'octubre', 'noviembre', 'diciembre'];
  const TACTIL = window.matchMedia('(pointer: coarse)').matches;
  const RADIO_TOQUE = TACTIL ? 26 : 14;

  // Símbolos de las submétricas (trazos de 24×24)
  const ICONOS = {
    enfriador:   '<rect x="6" y="2.5" width="12" height="19" rx="1.5"/><path d="M6 9.5h12M9 5.5v2M9 12.5v4"/>',
    portafolio:  '<path d="M7.5 3h3v3.2l1 2V21h-5V8.2l1-2zM14.5 3h3v3.2l1 2V21h-5V8.2l1-2z"/>',
    precio:      '<path d="M3.5 12.5l9-9h8v8l-9 9z"/><circle cx="16.3" cy="7.7" r="1.4"/>',
    activacion:  '<path d="M12 2.8l2.7 5.6 6.1.8-4.5 4.2 1.1 6-5.4-2.9-5.4 2.9 1.1-6-4.5-4.2 6.1-.8z"/>',
    plataformas: '<path d="M12 3.5l9 4.2-9 4.2-9-4.2zM3 12l9 4.2 9-4.2M3 16.3l9 4.2 9-4.2"/>',
    sovi:        '<path d="M3.5 20.5h17M6.5 20.5v-9M10.5 20.5V5.5M14.5 20.5v-6M18.5 20.5v-12"/>',
    local:       '<path d="M12 21.5s-6.5-6-6.5-11.5a6.5 6.5 0 0113 0c0 5.5-6.5 11.5-6.5 11.5z"/><circle cx="12" cy="10" r="2.3"/>',
    bono:        '<rect x="3.5" y="9" width="17" height="12"/><path d="M12 9v12M3.5 13.5h17M12 9C10 4.5 6 4.5 6 7s4 2 6 2 6 .5 6-2-4-2.5-6 2z"/>',
    ok:          '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    imprimir:    '<path d="M7 9V3h10v6M7 17H4v-7h16v7h-3M7 14h10v7H7z"/>',
    excel:       '<rect x="4" y="3" width="16" height="18" rx="1.5"/><path d="M4 9h16M4 15h16M10 3v18"/>',
    gps:         '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.6" fill="currentColor" stroke="none"/><path d="M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3"/>',
    lista:       '<path d="M9 3.5h6v3H9zM7.5 5H5v16h14V5h-2.5M8.5 11.5h7M8.5 15.5h5"/>',
    descarga:    '<path d="M12 3.5v11M7.5 10l4.5 4.5 4.5-4.5M4 16.5v4h16v-4"/>',
  };
  // Nombres cortos de las submétricas para los PDF
  const CORTO = { precio: 'Com. de precios', plataformas: 'Act. plataformas' };
  // ...y para las barras con puntos de las fichas (deben caber con «90% 13.5/15» en un celular)
  const CORTO_BARRA = { precio: 'Com. precios', plataformas: 'Plataformas' };
  const svgIcono = id => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONOS[id] || ICONOS.ok}</svg>`;

  const $ = id => document.getElementById(id);
  const dec1 = v => v == null ? '—' : num(v, 1);
  const plural = (n, s, p) => `${num(n)} ${n === 1 ? s : (p || s + 's')}`;
  function partes(iso) { const [a, m, d] = String(iso).slice(0, 10).split('-').map(Number); return { a, m, d }; }
  function fechaCorta(iso) { if (!iso) return '—'; const { m, d } = partes(iso); return `${d} ${MESES[m - 1].slice(0, 3)}`; }
  function fechaLarga(iso) { if (!iso) return '—'; const { a, m, d } = partes(iso); return `${d} de ${MESES[m - 1]} de ${a}`; }
  function ddmm(iso) { if (!iso) return '—'; const { m, d } = partes(iso); return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`; }
  function diaSemana(iso) { const { a, m, d } = partes(iso); return DIAS[new Date(a, m - 1, d).getDay()]; }

  // ── Acceso ────────────────────────────────────────────────────────────
  let indice = null;

  function normalizar(texto) {
    return String(texto || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  async function hashUsuario(usuario) {
    const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(SAL + normalizar(usuario)));
    return Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('').slice(0, 32);
  }

  function cargarScript(src) {
    return new Promise((ok, mal) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = ok;
      s.onerror = () => { s.remove(); mal(new Error('No se pudo cargar ' + src)); };
      document.head.appendChild(s);
    });
  }

  async function entrar(usuario, pass) {
    const h = await hashUsuario(usuario);
    const v = encodeURIComponent(indice.version);
    window.ICE_ACCESO = window.ICE_ACCESO || {};
    if (!window.ICE_ACCESO[h]) {
      try {
        await cargarScript(`datos/ice/u-${h}.js?v=${v}`);
      } catch (e) {
        if (!navigator.onLine) throw e;
        return false;                       // ese usuario no existe
      }
    }
    const acceso = window.ICE_ACCESO[h];
    if (!acceso) return false;
    const llave = await Cripto.descifrar(acceso, pass);
    if (!llave) return false;
    const cargar = async (archivo, llaveB64) => {
      if (!/^[0-9a-f]{16}$/.test(String(archivo))) throw new Error('Archivo de datos no válido');
      window.ICE_DATOS = window.ICE_DATOS || {};
      if (!window.ICE_DATOS[archivo]) await cargarScript(`datos/ice/d-${archivo}.js?v=${v}`);
      return Cripto.descifrarConLlave(window.ICE_DATOS[archivo], llaveB64);
    };
    // Los Excel del próximo mes van en su propio archivo cifrado: se bajan al pedirlos
    cargarArchivo = cargar;
    const datos = await cargar(llave.archivo, llave.llave);
    if (llave.admin && datos.tipo === 'admin') {
      // Administrador: análisis de todas las unidades; su sobre trae además
      // la llave de cada unidad, que se descifra al abrirla (una sola vez)
      const unidades = Array.isArray(llave.unidades) ? llave.unidades : [], abiertas = {};
      IceAdmin.render(datos, {
        unidades: unidades.map(u => u.unidad),
        bajarExcelArchivo,
        abrir: async nombre => {
          const u = unidades.find(x => x.unidad === nombre);
          if (!u) throw new Error('Sin llave de ' + nombre);
          abiertas[nombre] = abiertas[nombre] || await cargar(u.archivo, u.llave);
          render(abiertas[nombre], () => IceAdmin.mostrar());
        },
      });
    } else {
      render(datos);
    }
    return true;
  }

  function aviso(texto, error) {
    const e = $('iceEstado');
    e.textContent = texto;
    e.className = 'ia-estado' + (error ? ' error' : '');
  }

  async function enviar(ev) {
    ev.preventDefault();
    const usuario = $('iceUsuario').value, pass = $('icePass').value;
    if (!normalizar(usuario)) { aviso('Escribe tu usuario.', true); $('iceUsuario').focus(); return; }
    if (!pass) { aviso('Escribe la contraseña.', true); $('icePass').focus(); return; }
    const btn = $('iceEntrar');
    btn.disabled = true;
    aviso('Descifrando datos...');
    try {
      if (await entrar(usuario, pass)) {
        $('icePass').value = '';
      } else {
        aviso('Usuario o contraseña incorrectos.', true);
        $('icePass').select();
      }
    } catch (err) {
      console.error(err);
      aviso('No se pudieron cargar los datos; revisa tu conexión y recarga la página.', true);
    } finally {
      btn.disabled = false;
    }
  }

  async function iniciar() {
    // No se muestra dentro de un marco de otro sitio (clickjacking)
    if (window.top !== window.self) {
      try { void window.top.location.href; } catch (e) { document.documentElement.style.display = 'none'; return; }
    }
    const estado = $('iceDatos');
    try {
      await cargarScript('datos/ice/indice.js?t=' + Date.now());
      indice = window.ICE_INDICE && window.ICE_INDICE.datos;
    } catch (e) {
      indice = null;
    }
    if (!indice) { estado.textContent = 'Aún no hay datos ICE publicados.'; return; }
    if (!indice.hay_datos) { estado.textContent = indice.aviso || 'El reporte ICE no está disponible por ahora.'; return; }
    estado.innerHTML = (indice.corte ? `Corte ICE al <b>${esc(indice.corte)}</b>` : 'Aún sin evaluaciones ICE del mes') +
                       ` · actualizado el ${esc(indice.actualizado)}`;
    if (!Cripto.disponible()) {
      estado.textContent = 'Este navegador no puede descifrar los datos; abre la página en Chrome, Edge, Firefox o Safari actualizados.';
      return;
    }
    $('iceEntrar').disabled = false;
    $('iceForm').addEventListener('submit', enviar);
  }

  // ── Reporte ───────────────────────────────────────────────────────────
  let D = null, mapaM = null, mapaP = null, mapaC = null, cineticaLista = false, canalesListos = {},
      porSapCliente = {}, porSapEval = {}, preventaLista = false, cargarArchivo = null;
  const PESTANAS = [['info', 'Información del sistema'], ['onpremise', 'On Premise'], ['homemarket', 'Home Market'], ['mapa', 'Mapa'],
                    ['semanas', 'Semanas'], ['rutas', 'Preventa'], ['farmers', 'Farmers'], ['brigadistas', 'Brigadistas'], ['preventa', 'ÉPICAS'], ['poligonos', 'Polígonos'], ['cinetica', 'Cinética'], ['mix', 'Mix']];
  // Pestañas de la unidad abierta: Brigadistas solo sale donde hay plan (D.brigadistas: Zaragoza con los
  // polígonos de My Maps y Mixcoac con zonas calculadas)
  let pestanas = PESTANAS;
  const PANELES_MAPA = new Set(['mapa', 'semanas', 'rutas', 'farmers', 'brigadistas', 'poligonos', 'cinetica']);

  function render(datos, volver) {
    // Al cambiar de unidad (administrador) los mapas se vuelven a crear
    for (const m of [mapaM, mapaP, mapaS, mapaC, mapaB]) if (m) m.remove();
    mapaM = mapaP = mapaS = mapaC = mapaB = null;
    vistaBri = null;
    for (const v of Object.values(vistasRuta)) v.quitar();
    // Pestañas Preventa (id 'rutas', antes Rutas) y Farmers: la misma vista con otros datos
    vistasRuta = { rutas: crearVistaRuta('rutas'), farmers: crearVistaRuta('farmers'), cercanos: crearVistaCercanos() };
    farmersSub = 'recorridos';
    canalSel.rutas = canalSel.farmers = null;
    cineticaLista = false;
    preventaLista = false;
    canalesListos = {};
    D = datos;
    pestanas = PESTANAS.filter(([id]) => id !== 'brigadistas' || D.brigadistas);
    IceChecklist.preparar(D.checklist);
    hojaChecklist.cerrar();
    porSapCliente = Object.fromEntries(D.clientes.map(c => [c[0], c]));
    porSapEval = {};
    for (const e of D.evaluados) (porSapEval[e[0]] = porSapEval[e[0]] || []).push(e);
    document.body.className = 'ice-modo-reporte';
    $('iceAcceso').hidden = true;
    const v = $('iceVista');
    v.hidden = false;
    const c = D.corte;
    v.innerHTML = `
      <header class="ice-cab">
        <div>
          <p class="ice-kicker">Reporte ICE · ${esc(D.mes)} ${D.anio}</p>
          <h1>Unidad ${esc(D.unidad)}.</h1>
          <p class="ice-cab-sub">${c ? `Corte al <b>${esc(c.texto)}</b> · encuestas hasta el ${esc(fechaLarga(c.encuestas_hasta))}`
            : `Sin evaluaciones ICE de ${esc(D.mes)} todavía`} · publicado ${esc(D.generado)}${D.comparado_con
            ? `<br>Flechas ▲▼: cambio contra el corte del ${esc(D.comparado_con.texto)}` : ''}</p>
        </div>
        <div class="ice-cab-acciones">
          ${volver ? '<button type="button" class="ice-btn rojo" data-accion="volver">← Todas las unidades</button>' : ''}
          <a class="ice-btn sec" href="index.html">Inicio</a>
          <button type="button" class="ice-btn" data-accion="salir">Salir</button>
        </div>
      </header>
      <nav class="ice-pestanas" role="tablist" aria-label="Secciones del reporte">
        ${pestanas.map(([id, t], i) => `<button type="button" role="tab" id="tab-${id}" aria-controls="p-${id}" aria-selected="${i === 0}"${i ? ' tabindex="-1"' : ''} data-pestana="${id}">${t}</button>`).join('')}
      </nav>
      ${pestanas.map(([id], i) => `<div class="ice-panel${PANELES_MAPA.has(id) ? ' ice-panel-mapa' : ''}" id="p-${id}" role="tabpanel" aria-labelledby="tab-${id}"${i ? ' hidden' : ''}></div>`).join('')}
      <footer class="ice-pie"><span>Brigadas VDM · ICE</span><span>Uso interno</span></footer>`;
    v.querySelector('[data-accion="salir"]').addEventListener('click', () => location.reload());
    if (volver) v.querySelector('[data-accion="volver"]').addEventListener('click', () => { Graficas.Tip.hide(); volver(); });
    const tabs = [...v.querySelectorAll('[role="tab"]')];
    tabs.forEach(t => {
      t.addEventListener('click', () => pestana(t.dataset.pestana));
      t.addEventListener('keydown', e => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        const j = (tabs.indexOf(t) + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length;
        tabs[j].focus();
        pestana(tabs[j].dataset.pestana);
      });
    });
    infoSistema();
    window.scrollTo(0, 0);
  }

  function pestana(cual) {
    for (const t of document.querySelectorAll('.ice-pestanas [role="tab"]')) {
      const activa = t.dataset.pestana === cual;
      t.setAttribute('aria-selected', activa);
      t.tabIndex = activa ? 0 : -1;
    }
    for (const [p] of pestanas) $('p-' + p).hidden = p !== cual;
    Graficas.Tip.hide();
    if (cual === 'mapa') mapa();
    if (cual === 'semanas') semanas();
    if (cual === 'rutas') vistasRuta.rutas.abrir();
    if (cual === 'farmers') farmersPestana();
    if (cual === 'poligonos') poligonos();
    if (cual === 'cinetica') cinetica();
    // ÉPICAS (js/ice-preventa.js, antes ÉPICAS Preventa): se arma la primera vez que se abre
    if (cual === 'preventa' && !preventaLista) { preventaLista = true; IcePreventa.panel($('p-preventa'), D); }
    if (PANELES_CANAL[cual]) panelCanal(cual);
    if (cual === 'mix') mixPanel();
    if (cual === 'brigadistas') brigadistasPanel();
  }

  // Cinética de los auditores (js/ice-extra.js): se arma la primera vez que se abre
  function cinetica() {
    if (cineticaLista) { if (mapaC) setTimeout(() => mapaC.invalidateSize(), 50); return; }
    cineticaLista = true;
    mapaC = IceExtra.cinetica($('p-cinetica'), D, { capaBase, botonUbicacion, limitesRobustos });
  }

  // Cambio contra el corte anterior: ▲ sube, ▼ baja (negro si mejora, rojo si
  // empeora), = sin cambio; sin corte anterior no hay flecha
  function flecha(delta, dec = 1, subirEsBueno = true) {
    if (delta == null) return '';
    const r = Number(Number(delta).toFixed(dec));
    const ref = D.comparado_con ? `contra el corte del ${D.comparado_con.texto}` : 'contra el corte anterior';
    if (r === 0) return `<span class="delta igual" title="Sin cambio ${esc(ref)}">=</span>`;
    const sube = r > 0, mejor = sube === subirEsBueno;
    const txt = `${sube ? 'Subió' : 'Bajó'} ${num(Math.abs(r), dec)} ${ref}`;
    return `<span class="delta ${mejor ? 'mejor' : 'peor'}" title="${esc(txt)}" aria-label="${esc(txt)}">${sube ? '▲' : '▼'} ${num(Math.abs(r), dec)}</span>`;
  }

  function seccion(titulo, sub, cuerpo, id = '') {
    return `<section class="ice-seccion"${id ? ` id="${id}"` : ''}>
      <header class="ice-sec-cab"><div><h2>${esc(titulo)}</h2>${sub ? `<p>${sub}</p>` : ''}</div></header>
      ${cuerpo}
    </section>`;
  }

  function kpi(etiqueta, valor, sub, destacado) {
    return `<div class="ice-kpi${destacado ? ' destacado' : ''}">
      <p class="kpi-etiqueta">${esc(etiqueta)}</p>
      <p class="kpi-valor">${valor}</p>
      <p class="kpi-sub">${sub}</p>
    </div>`;
  }

  // ── Tipos de cliente (la explicación se repite donde se mencionan) ─────
  // Textos de Programas/publica_ice.py (_tipos_prioridad): [puntos, descripción, ejemplo]
  const textoTipo = t => `${t[0]}${t[1] ? `: ${t[1]}` : ''} (${t[2]}).`;
  // Puntos de prioridad de un cliente (elementos 21 y 22): «5 (4 de 6 meses con ICE + 1 por octubre)»
  function textoPuntos(meses, puntos, vant, oficial) {
    if (puntos == null) return '';
    const P = D.prioridad;
    return `<b>${num(puntos)}</b> <span class="muted">(${num(meses)} de ${num(P.meses_ventana)} meses con ICE${vant ? ` + 1 por ${esc(P.mes_anterior)}` : ''}${oficial ? ` + 1 por ser P${oficial} oficial` : ''})</span>`;
  }
  function tiposCliente(abierto) {
    const T = D.prioridad.tipos;
    const lista = [1, 2, 3, 4].map(p => `<div><dt><span class="prio ${PRIO[p].clase}">${PRIO[p].corto}</span>${esc(PRIO[p].nombre)}</dt>`
      + `<dd><b>${esc(T[p][0])}</b>${T[p][1] ? `: ${esc(T[p][1])}` : ''} (${esc(T[p][2])}).</dd></div>`).join('');
    const cuerpo = `<p class="tipos-nota">${esc(D.prioridad.formula)}</p><dl class="tipos-lista">${lista}</dl>
      <p class="tipos-nota">El tipo se fija al iniciar ${esc(D.mes)} con el histórico ICE anterior: un cliente que se evalúa por primera vez este mes sigue como No prioritario hasta el mes siguiente.</p>`;
    return abierto ? `<div class="tipos-cliente"><h3>Qué es cada tipo de cliente</h3>${cuerpo}</div>`
      : `<details class="tipos-cliente"><summary>¿Qué es cada tipo de cliente?</summary>${cuerpo}</details>`;
  }

  function bajarExcel(x) {
    const bin = atob(x.datos), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    PDF.descargar(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), x.nombre);
  }

  // Excel que viaja en su propio archivo cifrado (x = {archivo, llave, nombre}): se baja y
  // descifra solo al pedirlo. `boton` se desactiva mientras y `estado` dice cómo va
  async function bajarExcelArchivo(x, boton, estado) {
    const texto = boton.innerHTML;
    boton.disabled = true;
    if (estado) estado.textContent = 'Bajando y descifrando el Excel...';
    try {
      if (!cargarArchivo) throw new Error('Sin cargador');
      bajarExcel(await cargarArchivo(x.archivo, x.llave));
      if (estado) estado.textContent = '';
    } catch (e) {
      console.error(e);
      if (estado) estado.textContent = 'No se pudo bajar el Excel; revisa tu conexión y vuelve a intentarlo.';
    } finally {
      boton.disabled = false;
      boton.innerHTML = texto;
    }
  }

  // ── Información del sistema ───────────────────────────────────────────
  function infoSistema() {
    const R = D.resumen, E = R.estimacion;
    $('p-info').innerHTML = `
      ${IceExtra.htmlInfo(D)}
      <p class="ice-nota">Total de ${esc(D.unidad)} con los dos canales: promedio ICE <b>${dec1(R.promedio)}</b> con ${plural(R.n, 'evaluación', 'evaluaciones')}${E ? ` · estimación de cierre <b>${dec1(E.valor)}</b>` : ''}. El detalle está en las pestañas On Premise y Home Market.</p>
      ${seccion('Descargas de la unidad', '', `
        <div class="ice-descargas">
          <button type="button" class="ice-btn rojo" id="btnHoja">${svgIcono('descarga')}Descargar «Mis clientes ICE» (HTML)</button>
          <span>Un archivo que se abre en el celular o la computadora, sin contraseña: al abrirlo <b>eliges tu jefatura y tu ruta</b> (o <b>Farmer</b> y tu clave) y ves tus clientes ICE de hoy (${esc(D.rutas.hoy.dia.toLowerCase())}) y de mañana en una lista sencilla: tipo de cliente, SAP, nombre, canal (Home Market u On Premise), último ICE y lo que le faltó. Tres pestañas: prioridad 1, 2 y 3; no prioritarios; y <b>tus clientes ya evaluados en ${esc(D.mes)}</b> con su calificación en colores. Al tocar un cliente ves su ficha: mapa, cómo llegar, sus datos y el desglose de su última evaluación con los puntos que sumó y perdió en cada submétrica; <b>al tocar una barra ves el checklist</b> de esa submétrica para su tipo de cliente, con lo que vale cada paso y la calculadora de frentes SOCI/SOVI. Es una foto de esta publicación: descárgalo cada día.</span>
        </div>
        <div class="ice-descargas">
          <button type="button" class="ice-btn rojo" id="btnBuscador">${svgIcono('descarga')}Descargar «Buscador de clientes» (HTML)</button>
          <span>Otro archivo para el celular o la computadora, también sin contraseña: <b>escribes el SAP de un cliente</b> (o parte de su nombre), aparece su nombre y con <b>Entrar</b> ves su ficha: su <b>tipo de cliente</b> y qué significa, <b>dónde está</b> (mapa, cómo llegar, dirección, jefatura, ruta de preventa y farmer), el <b>desglose de su última evaluación ICE</b> con los puntos que sumó y perdió en cada submétrica y el <b>checklist</b> de cada una para saber qué corregir; el de la submétrica que más le quitó ya sale abierto. Trae los ${num(D.clientes.length)} clientes del universo ICE de ${esc(D.unidad)} y los evaluados en ${esc(D.mes)} que no están en él. Recuerda los últimos clientes que buscaste. Es una foto de esta publicación: descárgalo cada día.</span>
        </div>
        ${D.excel ? `<div class="ice-descargas">
          <button type="button" class="ice-btn rojo" id="btnExcel">${svgIcono('excel')}Descargar Excel de clasificación</button>
          <span>Los <b>${num(D.clientes.length)}</b> clientes del universo ICE de ${esc(D.unidad)}: tipo de cliente, semana del mes en que suelen evaluarse, visitas, datos del cliente, si ya se evaluó en ICE en ${esc(D.mes)}, la submétrica que más le quitó en su última evaluación y su ÉPICA de ${esc(D.mes)} separada en brigadistas, preventa y farmers.</span>
        </div>` : ''}
        ${D.excel_proximo && D.proximo ? `<div class="ice-descargas">
          <button type="button" class="ice-btn rojo" id="btnExcelProx">${svgIcono('excel')}Descargar Excel calculado para ${esc(D.proximo.mes)}</button>
          <span>La misma base de los <b>${num(D.excel_proximo.registros)}</b> clientes del universo ICE de ${esc(D.unidad)}, pero ya <b>calculada para ${esc(D.proximo.mes)}</b>: con las evaluaciones ICE de ${esc(D.mes)} que trae el corte${D.proximo.corte ? ` del ${esc(D.proximo.corte)}` : ''}, cada cliente queda con su tipo y sus puntos de ${esc(D.proximo.mes)} (${esc(D.proximo.ventana)}), y al lado su tipo de ${esc(D.mes)} y si sube, baja o se queda igual. Trae también un resumen por jefatura y los movimientos entre tipos. Es un adelanto: el tipo oficial se fija al iniciar ${esc(D.proximo.mes)} con el último corte de ${esc(D.mes)}.</span>
          <p class="mapa-ayuda descarga-estado" id="btnExcelProxEstado" role="status" aria-live="polite"></p>
        </div>` : ''}`)}
      ${tiposCliente(true)}`;
    if ($('btnExcel')) $('btnExcel').addEventListener('click', () => bajarExcel(D.excel));
    if ($('btnExcelProx')) $('btnExcelProx').addEventListener('click', () => bajarExcelArchivo(D.excel_proximo, $('btnExcelProx'), $('btnExcelProxEstado')));
    $('btnHoja').addEventListener('click', () => IceExtra.descargarHoja(D));
    $('btnBuscador').addEventListener('click', () => IceExtra.descargarBuscador(D));
  }

  // ── Pestañas On Premise y Home Market ─────────────────────────────────
  // "Home Market" es el canal Traditional del reporte ICE
  const SIGUIENTE_PUBLICACION = '<p class="muted">Esta sección aparece a partir de la siguiente publicación del sitio.</p>';
  const PANELES_CANAL = { onpremise: { canal: 'On Premise', k: 'op' }, homemarket: { canal: 'Traditional', k: 'hm' } };

  function panelCanal(id) {
    if (canalesListos[id]) return;
    canalesListos[id] = true;
    if (!D.detalle_canal) { $('p-' + id).innerHTML = SIGUIENTE_PUBLICACION; return; }
    const { canal, k } = PANELES_CANAL[id], ci = D.canales.indexOf(canal);
    const C = D.detalle_canal[canal], F = D.resumen.por_canal.find(x => x.canal === canal), E = F.estimacion, MA = D.resumen.mes_anterior;
    const nombre = C.pestana, valores = D.distribucion[canal] || [], color = COLOR_CANAL[canal];
    const aclara = nombre !== canal ? ` <span class="muted">(canal ${esc(canal)} del reporte ICE)</span>` : '';
    $('p-' + id).innerHTML = `
      <p class="canal-titulo">${esc(nombre)}${aclara}</p>
      <div class="ice-kpis">
        ${kpi(`Promedio ICE · ${nombre}`, dec1(F.promedio) + flecha(F.d_promedio), `${plural(C.clientes, 'cliente evaluado', 'clientes evaluados')} · mediana ${dec1(F.mediana)}`, true)}
        ${kpi('Estimación de cierre', E ? dec1(E.valor) + flecha(E.d_valor) : '—', E ? `rango probable <b>${dec1(E.bajo)} – ${dec1(E.alto)}</b>` : 'sin datos suficientes')}
        ${kpi('Clientes evaluados', num(C.clientes) + flecha(F.d_n, 0), E ? `de ~<b>${num(E.n_actual + E.n_restante)}</b> esperados en ${esc(D.mes)}` : 'en el mes')}
        ${kpi('Prioridad 1 evaluados', `${num(C.p1_eval)}<small>/ ${num(C.p1)}</small>`, `clientes ${esc(nombre)} prioridad 1`)}
        ${kpi(`Cierre de ${MA.mes}`, dec1(F.mes_anterior), plural(F.n_mes_anterior, 'evaluación', 'evaluaciones'))}
      </div>
      ${seccion('Distribución de calificaciones', `Calificación ICE de cada cliente de ${esc(nombre)} evaluado en ${esc(D.mes)}. En el violín, la caja va del cuartil 1 al 3, el círculo es la mediana y la raya horizontal, el promedio.`,
        `<div class="ice-dos">
          <figure><figcaption>Histograma</figcaption><div class="grafica" id="gHist${k}"></div></figure>
          <figure><figcaption>Violín de la unidad</figcaption><div class="grafica" id="gViolin${k}"></div></figure>
        </div>
        <figure class="violin-zona"><figcaption>Violín por jefatura</figcaption>
          <div class="g-scroll"><div class="grafica" id="gViolinZona${k}"></div></div><p class="mapa-ayuda" id="gViolinNota${k}"></p></figure>`)}
      ${seccionEstimacion(F, nombre, k)}
      ${seccionZonas(C, F, nombre)}
      ${seccionRanking(C, nombre, k)}
      ${seccion('Promedio y clientes evaluados por día', 'Arriba, el promedio ICE de las encuestas de cada día; abajo, cuántas evaluaciones hubo ese día. La línea punteada es el promedio del mes.', `<div class="grafica" id="gDia${k}"></div>`)}
      ${seccionDesglose(canal, C, nombre, k)}
      ${seccionTamanos(C, nombre, k)}
      ${tiposCliente(false)}`;

    if (valores.length) {
      Graficas.histograma($(`gHist${k}`), {
        valores, dominio: [0, 110], paso: 5, color, colorLinea: canal === 'On Premise' ? ROJO : NEGRO, alto: 300, titulo: `Histograma de calificaciones ICE de ${nombre}`,
        lineas: [{ valor: F.promedio, etiqueta: `Promedio ${dec1(F.promedio)}`, color: canal === 'On Premise' ? ROJO : NEGRO, punteada: true },
                 E && { valor: E.valor, etiqueta: `Estimación ${dec1(E.valor)}`, color: GRIS }].filter(Boolean),
      });
      Graficas.violin($(`gViolin${k}`), { dominio: [0, 110], alto: 340, titulo: `Distribución de calificaciones de ${nombre}`, series: [{ nombre, valores, color }] });
    } else {
      $(`gHist${k}`).innerHTML = $(`gViolin${k}`).innerHTML = `<p class="muted">Sin evaluaciones en ${esc(D.mes)}.</p>`;
    }
    graficaViolinZona($(`gViolinZona${k}`), $(`gViolinNota${k}`), ci, canal, nombre, F.promedio);
    graficaDiaria($(`gDia${k}`), C.por_dia, F.promedio, nombre);
    if ($(`gMeses${k}`)) graficaMeses($(`gMeses${k}`), C.historico, E);
    if ($(`gPerd${k}`)) graficaPerdidos($(`gPerd${k}`), canal, nombre);
    activarSub($('p-' + id), canal, k);
    activarRanking($('p-' + id), C, nombre, k);
    activarTamanos(C, nombre, k);
  }

  // Dos paneles con el mismo eje de días: promedio (línea) y evaluaciones (barras)
  function graficaDiaria(cont, filas, promMes, nombre) {
    if (!filas.length) { cont.innerHTML = `<p class="muted">Sin evaluaciones en ${esc(D.mes)}.</p>`; return; }
    const porDia = Object.fromEntries(filas.map(f => [partes(f[0]).d, f]));
    const ultimo = Math.max(...Object.keys(porDia).map(Number));
    const dias = Array.from({ length: ultimo }, (_, i) => i + 1);
    A.montar(cont, (c, W, T) => {
      const m = { l: 42, r: 14, t: 26 }, H1 = 190, sep = 44, H2 = 120;
      const H = m.t + H1 + sep + H2 + 28;
      const svg = A.svgBase(c, W, H, `Promedio ICE y evaluaciones por día de ${D.mes} en ${nombre}`);
      const banda = (W - m.l - m.r) / dias.length;
      const xc = i => m.l + banda * (i + 0.5);
      const proms = dias.map(d => porDia[d] ? porDia[d][2] : null);
      const vals = proms.filter(v => v != null).concat(promMes != null ? [promMes] : []);
      const lo = Math.max(0, Math.floor((Math.min(...vals) - 4) / 5) * 5);
      const hi = Math.min(115, Math.ceil((Math.max(...vals) + 4) / 5) * 5);
      const y1 = A.escala(lo, hi, m.t + H1, m.t);
      const titulo = (y, t) => A.texto(svg, m.l - 34, y, t, { fill: T.tinta2, 'font-size': 11, 'font-weight': 700, 'letter-spacing': '0.08em' });
      titulo(m.t - 12, 'PROMEDIO ICE DEL DÍA');
      A.ejeY(svg, y1, A.ticks(lo, hi, 4), m.l, W - m.r, T);
      if (promMes != null) A.lineaObjetivo(svg, y1, promMes, m.l, W - m.r, `Mes ${dec1(promMes)}`, T);
      let d = '';
      proms.forEach((v, i) => { if (v != null) d += (d ? 'L' : 'M') + xc(i).toFixed(1) + ',' + y1(v).toFixed(1); });
      A.el('path', { d, fill: 'none', stroke: ROJO, 'stroke-width': 2, 'stroke-linejoin': 'round', 'pointer-events': 'none' }, svg);
      proms.forEach((v, i) => {
        if (v != null) A.el('circle', { cx: xc(i), cy: y1(v), r: 4, fill: ROJO, stroke: T.sup, 'stroke-width': 2, 'pointer-events': 'none' }, svg);
      });
      const top2 = m.t + H1 + sep;
      titulo(top2 - 12, 'EVALUACIONES');
      const maxN = Math.max(1, ...filas.map(f => f[1]));
      const tk = A.ticks(0, maxN, 3), hi2 = Math.max(maxN, tk[tk.length - 1]);
      const y2 = A.escala(0, hi2, top2 + H2, top2);
      A.ejeY(svg, y2, tk, m.l, W - m.r, T);
      const bw = Math.max(2, Math.min(22, banda - 3));
      dias.forEach((dd, i) => {
        const f = porDia[dd];
        if (f && f[1]) A.el('path', { d: A.barraV(xc(i) - bw / 2, y2(0), y2(f[1]), bw, 3), fill: GRIS_OSC, 'pointer-events': 'none' }, svg);
      });
      A.el('line', { x1: m.l, x2: W - m.r, y1: top2 + H2, y2: top2 + H2, stroke: T.eje, 'stroke-width': 1 }, svg);
      const cada = Math.max(1, Math.ceil(dias.length / Math.max(2, Math.floor((W - m.l - m.r) / 30))));
      dias.forEach((dd, i) => {
        if (i % cada && i !== dias.length - 1) return;
        A.texto(svg, xc(i), top2 + H2 + 18, dd, { 'text-anchor': 'middle', fill: T.muted, 'font-size': 11, class: 'g-num' });
      });
      const marca = A.el('rect', { x: 0, y: m.t, width: banda, height: top2 + H2 - m.t, fill: NEGRO, 'fill-opacity': 0.06, visibility: 'hidden', 'pointer-events': 'none' }, svg);
      dias.forEach((dd, i) => {
        const f = porDia[dd];
        const hit = A.el('rect', { x: m.l + banda * i, y: m.t, width: banda, height: top2 + H2 - m.t, fill: 'transparent' }, svg);
        const iso = `${D.anio}-${String(D.mes_num).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
        Graficas.conTip(hit, `<b>${diaSemana(iso)} ${dd} de ${esc(D.mes)}</b>` + (f
          ? `<table class="tip-tabla"><tr><td>Promedio ICE</td><td>${dec1(f[2])}</td></tr><tr><td>Evaluaciones</td><td>${num(f[1])}</td></tr></table>` : '<br>Sin evaluaciones'));
        hit.addEventListener('pointerenter', () => { marca.setAttribute('x', m.l + banda * i); marca.setAttribute('visibility', 'visible'); });
        hit.addEventListener('pointerleave', () => marca.setAttribute('visibility', 'hidden'));
      });
    });
  }

  // ── Estimación de cierre del canal ────────────────────────────────────
  function seccionEstimacion(F, nombre, k) {
    const E = F.estimacion, base = (D.resumen.estimacion || {}).meses_base || [];
    const titulo = `Estimación de cierre · ${nombre}`;
    if (!E) return seccion(titulo, '', `<p class="muted">Todavía no hay datos suficientes para estimar el cierre de ${esc(D.mes)}.</p>`);
    const total = E.n_actual + E.n_restante;
    const paso2 = E.n_restante
      ? `<li><b>¿Cómo saldrían?</b> Primero cuentan los <b>${num(E.n_pendientes)}</b> clientes prioridad 1 y 2 de ${esc(nombre)} que aún no se evalúan (los que el auditor tiene más probabilidad de visitar), cada uno con su promedio ICE de los últimos meses; si no alcanzan, el resto se califica con el promedio que lleva ${esc(D.mes)}. Así, las que faltan saldrían en <b>${dec1(E.prom_restante)}</b> en promedio.</li>`
      : `<li><b>Ya se alcanzó el volumen habitual del mes</b>, así que la estimación es el promedio que lleva ${esc(D.mes)}.</li>`;
    return seccion(titulo, `Cómo podría cerrar ${esc(D.mes)} ${esc(nombre)} en ${esc(D.unidad)} si el resto del mes se comporta como indican los datos.`,
      `<div class="est-cuerpo"><div><ol class="est-pasos">
        <li><b>¿Cuántas evaluaciones faltan?</b> ${base.length ? `En ${esc(base.join(', ').replace(/, ([^,]*)$/, ' y $1'))} hubo` : 'Se esperan'} en promedio <b>${num(E.n_esperado)}</b> evaluaciones al mes; van <b>${num(E.n_actual)}</b>, así que faltan <b>${num(E.n_restante)}</b>.</li>
        ${paso2}
        <li><b>Cierre estimado</b> = (suma de las calificaciones del mes + las que faltan) ÷ ${num(total)} = <b>${dec1(E.valor)}</b>${flecha(E.d_valor)}. El rango probable (<b>${dec1(E.bajo)} – ${dec1(E.alto)}</b>, 95%) refleja cuánto varían las calificaciones.</li>
      </ol></div>
      <figure><figcaption>Promedio ICE por mes y estimación de ${esc(D.mes)}</figcaption><div class="grafica" id="gMeses${k}"></div></figure></div>`);
  }

  function graficaMeses(cont, H_, E) {
    A.montar(cont, (c, W, T) => {
      const H = 250, m = { l: 36, r: 10, t: 22, b: 28 };
      const svg = A.svgBase(c, W, H, 'Promedio ICE por mes');
      const vals = H_.map(h => h.promedio).filter(v => v != null).concat(E ? [E.alto] : []);
      const hi = Math.min(115, Math.ceil((Math.max(100, ...vals) + 5) / 10) * 10);
      const y = A.escala(0, hi, H - m.b, m.t);
      A.ejeY(svg, y, A.ticks(0, hi, 4), m.l, W - m.r, T);
      const banda = (W - m.l - m.r) / H_.length, bw = Math.min(46, banda - 10);
      H_.forEach((h, i) => {
        const x = m.l + banda * (i + 0.5);
        if (h.promedio != null) {
          A.el('path', { d: A.barraV(x - bw / 2, y(0), y(h.promedio), bw, 4), fill: h.actual ? ROJO : GRIS, 'pointer-events': 'none' }, svg);
          A.texto(svg, x, y(h.promedio) - 6, dec1(h.promedio), { 'text-anchor': 'middle', fill: T.tinta, 'font-size': 11, 'font-weight': 700, class: 'g-num' });
        }
        A.texto(svg, x, H - m.b + 17, h.etiqueta, { 'text-anchor': 'middle', fill: h.actual ? T.tinta : T.muted, 'font-size': 11, 'font-weight': h.actual ? 700 : 500 });
        if (h.actual && E) {
          A.el('line', { x1: x - bw / 2 - 6, x2: x + bw / 2 + 6, y1: y(E.valor), y2: y(E.valor), stroke: NEGRO, 'stroke-width': 2.5, 'stroke-dasharray': '5 3', 'pointer-events': 'none' }, svg);
          A.el('rect', { x: x - 2, y: y(E.alto), width: 4, height: Math.max(1, y(E.bajo) - y(E.alto)), fill: NEGRO, 'pointer-events': 'none' }, svg);
          A.texto(svg, x, Math.max(12, Math.min(y(E.alto), y(h.promedio == null ? E.valor : h.promedio)) - 20), `est. ${dec1(E.valor)}`,
                  { 'text-anchor': 'middle', fill: T.tinta, 'font-size': 11, 'font-weight': 800, class: 'g-num' });
        }
        const hit = A.el('rect', { x: m.l + banda * i, y: m.t, width: banda, height: H - m.t - m.b, fill: 'transparent' }, svg);
        Graficas.conTip(hit, `<b>${esc(MESES[+h.mes.slice(5, 7) - 1])} ${esc(h.mes.slice(0, 4))}</b><table class="tip-tabla">
          <tr><td>Promedio ICE</td><td>${dec1(h.promedio)}</td></tr><tr><td>Evaluaciones</td><td>${num(h.n)}</td></tr>
          ${h.actual && E ? `<tr><td>Estimación de cierre</td><td>${dec1(E.valor)}</td></tr><tr><td>Rango probable</td><td>${dec1(E.bajo)} – ${dec1(E.alto)}</td></tr>` : ''}</table>`);
      });
      A.el('line', { x1: m.l, x2: W - m.r, y1: H - m.b, y2: H - m.b, stroke: T.eje, 'stroke-width': 1 }, svg);
    });
    A.leyenda(cont.parentNode, [{ nombre: 'Meses cerrados', color: GRIS }, { nombre: `${D.mes} (va)`, color: ROJO },
                                { nombre: 'Estimación de cierre y su rango', color: NEGRO, forma: 'linea', punteada: true }]);
  }

  // ── Jefaturas y rankings del canal ────────────────────────────────────
  function celdaBarra(v, delta, referencia) {
    if (v == null) return '<span class="muted">—</span>';
    const bajo = referencia != null && v < referencia;
    return `<div class="celda-barra"><span class="pista" title="Escala de 0 a 110"><span class="${bajo ? 'bajo' : ''}" style="width:${Math.min(100, v / 110 * 100).toFixed(1)}%"></span></span><b>${dec1(v)}</b>${flecha(delta)}</div>`;
  }

  function seccionZonas(C, F, nombre) {
    if (!C.zonas.length) return '';
    return seccion(`Calificación por jefatura · ${nombre}`, `Jefatura de ventas del cliente. Barra roja: jefatura debajo del promedio de ${esc(nombre)} en la unidad (${dec1(F.promedio)}). Prioridad 1 evaluados: cuántos de sus clientes prioridad 1 de este canal ya tienen ICE en ${esc(D.mes)}.`,
      `<div class="tabla-scroll"><table class="ice-tabla">
        <thead><tr><th>Jefatura</th><th>Clientes evaluados</th><th>Promedio ICE</th><th>Prioridad 1 evaluados</th><th>Cierre de ${esc(D.resumen.mes_anterior.mes)}</th></tr></thead>
        <tbody>${C.zonas.filter(z => z.n || z.p1 || z.mes_anterior != null).map(z => `<tr><th scope="row">${esc(z.zona)}</th><td>${num(z.clientes)} ${flecha(z.d_n, 0)}</td>
          <td>${celdaBarra(z.promedio, z.d_promedio, F.promedio)}</td><td>${num(z.p1_eval)} / ${num(z.p1)}</td><td>${dec1(z.mes_anterior)}</td></tr>`).join('')}</tbody>
        <tfoot><tr><th scope="row">Unidad</th><td>${num(C.clientes)} ${flecha(F.d_n, 0)}</td><td>${celdaBarra(F.promedio, F.d_promedio, null)}</td>
          <td>${num(C.p1_eval)} / ${num(C.p1)}</td><td>${dec1(F.mes_anterior)}</td></tr></tfoot>
      </table></div>`);
  }

  // Mapa de calor de los rankings: el color sale del lugar entre las calificaciones
  // distintas que se ven en la tabla (empates, mismo color), así un valor muy bajo
  // no deja a todos los demás del mismo verde
  const CALOR_RANKING = [[227, 0, 0], [255, 213, 74], [18, 161, 80]];   // rojo, amarillo, verde

  // t: 0 = la calificación más baja, 1 = la más alta
  function colorRanking(t) {
    const [a, b, u] = t < 0.5 ? [CALOR_RANKING[0], CALOR_RANKING[1], t * 2] : [CALOR_RANKING[1], CALOR_RANKING[2], t * 2 - 1];
    const c = a.map((v, i) => Math.round(v + (b[i] - v) * u));
    const [r, g, n] = c.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return { fondo: `rgb(${c.join(',')})`, tinta: 0.2126 * r + 0.7152 * g + 0.0722 * n > 0.179 ? NEGRO : BLANCO };
  }

  function calorRanking(filas, clave = 'promedio') {
    const valores = [...new Set([...filas].sort((a, b) => b[clave] - a[clave]).map(f => dec1(f[clave])))];
    return filas.map(f => colorRanking(valores.length > 1 ? 1 - valores.indexOf(dec1(f[clave])) / (valores.length - 1) : 0.5));
  }

  // Trabajo ICE (WIce) de una jefatura o ruta: área bajo el polígono que une las
  // calificaciones de sus clientes evaluados, uno tras otro por fecha (cada cliente
  // ocupa un ancho de 1; ver _wice en Programas/publica_ice.py). El ranking va por WIce.
  const INTEGRAL = '<span class="rk-integral" aria-hidden="true">∫</span>';
  // Bottom: promedio (tal como se ve, a un decimal) debajo del umbral del canal (85 Home Market, 90 On Premise)
  const esBottom = (v, umbral) => umbral != null && v != null && Number(num(v, 1).replace(/,/g, '')) < umbral;

  // ── Vistas del ranking ────────────────────────────────────────────────
  // Dos botones: «Por promedio» (por omisión): de mayor a menor promedio ICE (empates: más
  // clientes evaluados, luego más trabajo); «Por eficiencia (trabajo WIce)»: por trabajo, como
  // estaba. En las dos se pueden quitar columnas (clientes evaluados, cada submétrica del canal
  // y, en la de eficiencia, el promedio ICE): lo elegido vale para las tablas, los PDF y el
  // PowerPoint. Submétricas: promedio de cumplimiento (%) de sus evaluaciones del mes
  // (ranking_*[].metricas, Programas/publica_ice.py _ranking).
  const VISTAS_RK = {
    promedio: { boton: 'Por promedio', clave: 'promedio', titulo: 'por promedio', archivo: 'Promedio', leyenda: ['Promedio más bajo', 'Promedio más alto'] },
    eficiencia: { boton: 'Por eficiencia (trabajo WIce)', clave: 'wice', titulo: 'por eficiencia (WIce)', archivo: 'Eficiencia', leyenda: ['Menos trabajo', 'Más trabajo'] },
  };
  const estadoRk = {};   // k ('op' / 'hm') -> { vista, quitar: Set de ids de columna, sel: 'j:3' }

  // Columnas de una vista: [{ id, titulo, corto, valor(f), entero, quitable, metrica }]
  function columnasRk(C, vista) {
    const filas = C.ranking_jefaturas.concat(C.ranking_rutas);
    const cols = [];
    if (vista === 'eficiencia') cols.push({ id: 'wice', titulo: 'Trabajo (WIce)', valor: f => f.wice });
    cols.push({ id: 'promedio', titulo: 'Promedio ICE', valor: f => f.promedio, quitable: vista === 'eficiencia' });
    cols.push({ id: 'clientes', titulo: 'Clientes evaluados', valor: f => f.clientes, entero: true, quitable: true });
    D.metricas.forEach((m, i) => {
      if (filas.some(f => f.metricas && f.metricas[i] != null))
        cols.push({ id: `m${i}`, titulo: m.nombre, corto: CORTO[m.id] || m.nombre, valor: f => f.metricas ? f.metricas[i] : null, quitable: true, metrica: i });
    });
    return cols;
  }
  const visiblesRk = (C, k) => { const E = estadoRk[k]; return columnasRk(C, E.vista).filter(c => !c.quitable || !E.quitar.has(c.id)); };
  const tituloColRk = c => c.metrica != null ? `${c.corto} (%)` : c.titulo;

  // Filas en el orden de la vista: [{ f, i (lugar en la lista original), pos (# del ranking) }]
  function ordenRk(lista, vista, clave) {
    const filas = lista.map((f, i) => ({ f, i }));
    if (vista === 'promedio') {
      const p = f => f.promedio == null ? -1 : f.promedio;
      filas.sort((a, b) => p(b.f) - p(a.f) || b.f.clientes - a.f.clientes || b.f.wice - a.f.wice || String(a.f[clave]).localeCompare(String(b.f[clave])));
    }
    filas.forEach((x, n) => { x.pos = vista === 'promedio' ? n + 1 : x.f.pos; });
    return filas;
  }

  // conJefatura: la primera columna es la jefatura de la ruta (ranking de rutas de preventa).
  // tipo 'j' (jefaturas) o 'r' (rutas): cada fila se elige para ver su gráfica (activarRanking)
  function tablaRanking(C, k, lista, clave, cabecera, conJefatura, tipo) {
    if (!lista.length) return `<p class="muted">Sin evaluaciones en ${esc(D.mes)}.</p>`;
    const E = estadoRk[k], V = VISTAS_RK[E.vista], cols = visiblesRk(C, k), umbral = C.umbral;
    const filas = ordenRk(lista, E.vista, clave), calor = calorRanking(filas.map(x => x.f), V.clave);
    const th = c => c.id === 'wice'
      ? `<th class="rk-wice" title="Área bajo el polígono de las calificaciones de sus clientes evaluados">${INTEGRAL}<span class="rk-fx">f(x)</span> Trabajo (<span class="rk-fx">WIce</span>)</th>`
      : `<th${c.metrica != null ? ` title="${esc(c.titulo)}: promedio de cumplimiento de sus evaluaciones de ${esc(D.mes)}"` : ''}>${esc(tituloColRk(c))}</th>`;
    const td = (c, f, n) => {
      const v = c.valor(f);
      if (c.id === V.clave) return `<td class="rk-valor" style="background:${calor[n].fondo};color:${calor[n].tinta}">${dec1(v)}</td>`;
      if (c.id === 'promedio') return `<td${esBottom(v, umbral) ? ' class="rk-bajo"' : ''}>${dec1(v)}</td>`;
      return `<td>${v == null ? '<span class="muted">—</span>' : c.entero ? num(v) : dec1(v)}</td>`;
    };
    return `<div class="tabla-scroll ranking-scroll"><table class="ice-tabla tabla-ranking">
      <thead><tr>${conJefatura ? '<th class="izq">Jefatura</th>' : ''}<th class="rk-pos">#</th><th class="izq">${esc(cabecera)}</th>${cols.map(th).join('')}</tr></thead>
      <tbody>${filas.map((x, n) => `<tr class="rk-fila${E.sel === `${tipo}:${x.i}` ? ' rk-sel' : ''}" data-rk="${tipo}:${x.i}" tabindex="0" aria-label="Ver la gráfica de ${esc(cabecera.toLowerCase())} ${esc(x.f[clave])}">${conJefatura ? `<td class="izq">${esc(x.f.jefatura || '')}</td>` : ''}<td class="rk-pos">${num(x.pos)}</td><th scope="row" class="izq">${esc(x.f[clave])}</th>
        ${cols.map(c => td(c, x.f, n)).join('')}</tr>`).join('')}</tbody>
    </table></div>`;
  }

  function textoRanking(C, vista) {
    const u = C.umbral;
    const comun = ` Con <b>Columnas</b> quitas las que no quieras ver; lo que elijas sale igual en los PDF y en el PowerPoint. Las submétricas son el promedio de cumplimiento (%) de sus evaluaciones de ${esc(D.mes)}. Solo entran jefaturas y rutas con al menos una evaluación; la jefatura de cada ruta es la de la mayoría de sus clientes. <b>${TACTIL ? 'Toca' : 'Haz clic en'} una jefatura o una ruta</b> para ver su gráfica.`;
    return vista === 'promedio'
      ? `Ordenado por <b>promedio ICE</b> de ${esc(D.mes)}: de la calificación promedio más alta a la más baja (si empatan, primero quien evaluó más clientes). La celda del promedio va como mapa de calor (verde = más alto, rojo = más bajo)${u != null ? `; Bottom es un promedio debajo de ${num(u)}` : ''}.${comun}`
      : `Ordenado por <b>trabajo ICE (WIce)</b> de ${esc(D.mes)}: el área bajo el polígono que une las calificaciones de los clientes evaluados de cada jefatura o ruta, uno tras otro (método del polígono). Cada cliente ocupa un ancho de 1, así que el área es la suma de sus calificaciones: suma más quien evalúa más clientes y mejor calificados, para ser justos con quien más trabaja. Al lado, su promedio ICE${u != null ? ` (en rojo si está debajo de ${num(u)}: Bottom)` : ''} y cuántos clientes evaluó.${comun}`;
  }

  function seccionRanking(C, nombre, k) {
    estadoRk[k] = estadoRk[k] || { vista: 'promedio', quitar: new Set(), sel: null };
    const u = C.umbral;
    return seccion(`Ranking · ${nombre}`, `<span id="rkDesc${k}"></span>`,
      `<div class="rk-controles">
        <div class="rk-ctl"><span class="poli-rutas-tit">Ranking:</span><div class="segmento" id="rkVista${k}" role="group" aria-label="Cómo se ordena el ranking">
          ${Object.entries(VISTAS_RK).map(([id, V]) => `<button type="button" data-vista="${id}">${esc(V.boton)}</button>`).join('')}</div></div>
        <div class="rk-ctl"><span class="poli-rutas-tit">Columnas:</span><div class="chips" id="rkCols${k}" role="group" aria-label="Columnas del ranking"></div></div>
      </div>
      <div class="ice-descargas ranking-descarga">
        <button type="button" class="ice-btn rojo" id="btnRkJef${k}">${svgIcono('imprimir')}PDF de jefaturas</button>
        <button type="button" class="ice-btn rojo" id="btnRkTop${k}">${svgIcono('imprimir')}PDF ranking Top / Bottom</button>
        <button type="button" class="ice-btn sec" id="btnRkPpt${k}">${svgIcono('descarga')}PowerPoint</button>
        <span>Salen como se ve el ranking (orden y columnas). El de jefaturas trae su tabla. El de ranking trae las rutas de preventa en <b>Top</b>${u != null ? ` (promedio de ${num(u)} o más)` : ''} y <b>Bottom</b>${u != null ? ` (debajo de ${num(u)})` : ''}, cada grupo en su propia hoja. El <b>PowerPoint</b> trae una portada, las jefaturas y las rutas Top y Bottom, una tabla por diapositiva.</span>
      </div>
      <p class="mapa-ayuda" id="rkEstado${k}" role="status" aria-live="polite"></p>
      <p class="rk-leyenda" id="rkLey${k}"></p>
      <div id="rkTablas${k}"></div>
      <div class="rk-grafica" id="rkGraf${k}" aria-live="polite"><p class="muted">${TACTIL ? 'Toca' : 'Haz clic en'} una jefatura o una ruta del ranking para ver la gráfica de su trabajo: la calificación de cada cliente evaluado y el área total.</p></div>`);
  }

  // Pinta lo que cambia con la vista y las columnas: botones, chips, explicación, leyenda y tablas
  function pintarRanking(C, k) {
    const E = estadoRk[k], V = VISTAS_RK[E.vista];
    $(`rkVista${k}`).querySelectorAll('[data-vista]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.vista === E.vista)));
    $(`rkCols${k}`).innerHTML = columnasRk(C, E.vista).filter(c => c.quitable).map(c =>
      `<button type="button" class="chip" data-col="${c.id}" aria-pressed="${!E.quitar.has(c.id)}">${c.metrica != null ? `<span class="icono-metrica" aria-hidden="true">${svgIcono(D.metricas[c.metrica].id)}</span>` : ''}${esc(c.titulo)}</button>`).join('');
    $(`rkDesc${k}`).innerHTML = textoRanking(C, E.vista);
    $(`rkLey${k}`).innerHTML = `<span>${esc(V.leyenda[0])}</span><i aria-hidden="true"></i><span>${esc(V.leyenda[1])}</span>`;
    const extras = visiblesRk(C, k).length;
    $(`rkTablas${k}`).innerHTML = `<div class="ranking-doble${extras > 3 ? ' ancho' : ''}">
        <figure><figcaption>Jefaturas (${num(C.ranking_jefaturas.length)})</figcaption>${tablaRanking(C, k, C.ranking_jefaturas, 'jefatura', 'Jefatura', false, 'j')}</figure>
        <figure><figcaption>Rutas de preventa (${num(C.ranking_rutas.length)})</figcaption>${tablaRanking(C, k, C.ranking_rutas, 'ruta', 'Ruta', true, 'r')}</figure>
      </div>`;
  }

  // Filas del ranking (elegir una dibuja su gráfica), vista, columnas y descargas
  function activarRanking(panel, C, nombre, k) {
    const listas = { j: C.ranking_jefaturas, r: C.ranking_rutas }, E = estadoRk[k];
    const elegir = tr => {
      const [tipo, i] = tr.dataset.rk.split(':'), f = listas[tipo][+i];
      E.sel = tr.dataset.rk;
      panel.querySelectorAll('tr[data-rk]').forEach(x => x.classList.toggle('rk-sel', x === tr));
      const titulo = tipo === 'j' ? `Jefatura ${f.jefatura}` : `Ruta ${f.ruta} · ${nombreJefatura(f.jefatura || SIN_JEFATURA)}`;
      const cont = $(`rkGraf${k}`);
      graficaIntegral(cont, f, titulo, nombre, C.umbral);
      const r = cont.getBoundingClientRect();
      if (r.top > window.innerHeight - 120 || r.bottom < 0) cont.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };
    const tablas = $(`rkTablas${k}`);
    tablas.addEventListener('click', e => { const tr = e.target.closest('tr[data-rk]'); if (tr) elegir(tr); });
    tablas.addEventListener('keydown', e => {
      const tr = e.target.closest('tr[data-rk]');
      if (tr && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); elegir(tr); }
    });
    $(`rkVista${k}`).addEventListener('click', e => {
      const b = e.target.closest('[data-vista]');
      if (!b || b.dataset.vista === E.vista) return;
      E.vista = b.dataset.vista;
      pintarRanking(C, k);
    });
    $(`rkCols${k}`).addEventListener('click', e => {
      const b = e.target.closest('[data-col]');
      if (!b) return;
      if (E.quitar.has(b.dataset.col)) E.quitar.delete(b.dataset.col); else E.quitar.add(b.dataset.col);
      pintarRanking(C, k);
    });
    const estado = $(`rkEstado${k}`);
    const boton = (id, hacer, que) => $(id).addEventListener('click', async () => {
      try { estado.textContent = await hacer(); } catch (e) { console.error(e); estado.textContent = `No se pudo generar ${que}.`; }
    });
    boton(`btnRkJef${k}`, () => pdfRankingJefaturas(C, nombre, k), 'el PDF');
    boton(`btnRkTop${k}`, () => pdfRankingTopBottom(C, nombre, k), 'el PDF');
    boton(`btnRkPpt${k}`, () => pptxRanking(C, nombre, k), 'el PowerPoint');
    pintarRanking(C, k);
  }

  // Gráfica del trabajo de una jefatura o ruta: sus clientes evaluados uno tras otro (por
  // fecha), el polígono que une sus calificaciones y debajo una barra por cliente (su franja
  // del área: de la mitad con el anterior a la mitad con el siguiente). En medio, el área total.
  function graficaIntegral(cont, f, titulo, nombre, umbral) {
    const P = f.puntos || [], n = P.length;
    cont.innerHTML = `<div class="rk-graf-cab"><h3 class="ice-subtitulo">${esc(titulo)} · ${esc(nombre)}</h3>
        <p>${INTEGRAL}f(x) Trabajo (WIce) <b>${dec1(f.wice)}</b> · promedio ICE <b${esBottom(f.promedio, umbral) ? ' class="rk-bajo"' : ''}>${dec1(f.promedio)}</b> · ${plural(f.clientes, 'cliente evaluado', 'clientes evaluados')} en ${esc(D.mes)} · lugar ${num(f.pos)} del ranking</p></div>
      <div class="grafica"></div>
      <p class="mapa-ayuda">Cada punto es un cliente evaluado (en orden de fecha) con su calificación ICE; el polígono rojo los une. Cada barra es la franja del área de un cliente; todas juntas suman el trabajo (WIce), que es igual a la suma de las calificaciones.${umbral != null ? ` Puntos en rojo: debajo de ${num(umbral)}.` : ''} ${TACTIL ? 'Toca' : 'Pasa el cursor sobre'} una barra para ver al cliente.</p>`;
    const g = cont.querySelector('.grafica');
    if (!n) { g.innerHTML = '<p class="muted">Sin clientes evaluados.</p>'; return; }
    const ys = P.map(p => p[2] == null ? 0 : p[2]);
    A.montar(g, (c, W, T) => {
      const H = 320, m = { l: 40, r: 14, t: 20, b: 40 };
      const svg = A.svgBase(c, W, H, `Trabajo ICE de ${titulo}`);
      const hi = Math.max(110, Math.ceil(Math.max(...ys) / 10) * 10);
      const y = A.escala(0, hi, H - m.b, m.t), x = A.escala(0, n, m.l, W - m.r);
      A.ejeY(svg, y, A.ticks(0, hi, 5), m.l, W - m.r, T);
      // Altura del polígono en la orilla izquierda de la franja i (x = i)
      const h = i => i <= 0 ? ys[0] : i >= n ? ys[n - 1] : (ys[i - 1] + ys[i]) / 2;
      const fino = (W - m.l - m.r) / n < 6;
      ys.forEach((v, i) => {
        const d = `M${x(i)},${y(0)}L${x(i)},${y(h(i))}L${x(i + 0.5)},${y(v)}L${x(i + 1)},${y(h(i + 1))}L${x(i + 1)},${y(0)}Z`;
        const barra = A.el('path', { d, fill: i % 2 ? '#F6AFAF' : '#FBD0D0', stroke: BLANCO, 'stroke-width': fino ? 0 : 1 }, svg);
        const ev = (porSapEval[P[i][0]] || [])[0], area = (h(i) + 2 * v + h(i + 1)) / 4;
        Graficas.conTip(barra, `<b>${esc(ev ? ev[1] || 'Cliente sin nombre' : 'Cliente')}</b><table class="tip-tabla">
          <tr><td>Cliente</td><td>${num(i + 1)} de ${num(n)}</td></tr><tr><td>SAP</td><td>${esc(P[i][0])}</td></tr>
          <tr><td>Evaluado</td><td>${esc(P[i][1] ? fechaCorta(P[i][1]) : '—')}</td></tr><tr><td>ICE</td><td>${dec1(P[i][2])}</td></tr>
          <tr><td>Su franja del área</td><td>${dec1(area)}</td></tr></table>`);
      });
      let linea = `M${x(0)},${y(ys[0])}`;
      ys.forEach((v, i) => { linea += `L${x(i + 0.5)},${y(v)}`; });
      linea += `L${x(n)},${y(ys[n - 1])}`;
      A.el('path', { d: linea, fill: 'none', stroke: ROJO, 'stroke-width': 2, 'stroke-linejoin': 'round', 'pointer-events': 'none' }, svg);
      if (umbral != null) A.lineaObjetivo(svg, y, umbral, m.l, W - m.r, `Bottom: debajo de ${umbral}`, T);
      const r = n > 80 ? 2 : n > 30 ? 3 : 4;
      ys.forEach((v, i) => A.el('circle', { cx: x(i + 0.5), cy: y(v), r, fill: esBottom(v, umbral) ? ROJO : NEGRO, stroke: BLANCO, 'stroke-width': r > 2 ? 1.5 : 0.5, 'pointer-events': 'none' }, svg));
      A.el('line', { x1: m.l, x2: W - m.r, y1: y(0), y2: y(0), stroke: T.eje, 'stroke-width': 1 }, svg);
      // Números de cliente abajo (los que quepan)
      const cada = Math.max(1, Math.ceil(n / Math.max(2, Math.floor((W - m.l - m.r) / 26))));
      for (let i = 0; i < n; i += cada) A.texto(svg, x(i + 0.5), H - m.b + 16, num(i + 1), { 'text-anchor': 'middle', fill: T.muted, 'font-size': 11, class: 'g-num' });
      A.texto(svg, (m.l + W - m.r) / 2, H - 6, 'Clientes evaluados, en orden de fecha', { 'text-anchor': 'middle', fill: T.tinta2, 'font-size': 11, 'font-weight': 600 });
      // Área total en medio de la gráfica
      const cx = (m.l + W - m.r) / 2, cy = y(Math.min(...ys) / 2) + 4;
      const fondo = A.el('rect', { x: cx - 92, y: cy - 30, width: 184, height: 46, fill: BLANCO, 'fill-opacity': 0.92, stroke: NEGRO, 'stroke-width': 1.5, 'pointer-events': 'none' }, svg);
      const total = A.texto(svg, cx, cy - 2, `∫ = ${dec1(f.wice)}`, { 'text-anchor': 'middle', fill: NEGRO, 'font-size': 22, 'font-weight': 800, class: 'g-num' });
      A.texto(svg, cx, cy + 12, 'ÁREA TOTAL · TRABAJO (WIce)', { 'text-anchor': 'middle', fill: T.tinta2, 'font-size': 9.5, 'font-weight': 700, 'letter-spacing': '0.08em' });
      const b = total.getBBox();      // un área de 5 cifras no cabe en el recuadro de base
      if (b.width + 24 > 184) { fondo.setAttribute('x', cx - b.width / 2 - 12); fondo.setAttribute('width', b.width + 24); }
    });
  }

  // ── PDF del ranking (en lugar del Excel): jefaturas, y rutas en Top / Bottom ──
  function documentoRanking(titulo, horizontal = false) {
    const doc = new PDF.Documento({ titulo: `${titulo} · ${D.unidad}`, ...(horizontal ? { ancho: 792, alto: 612 } : {}) });
    doc.pie((n, total) => {
      doc.linea(PDF_M, doc.H - 30, doc.W - PDF_M, doc.H - 30, { color: GRIS, grosor: 0.5 });
      doc.texto(PDF_M, doc.H - 19, `BRIGADAS VDM · ${titulo.toUpperCase()} · UNIDAD ${D.unidad.toUpperCase()}`, { tam: 6.5, color: GRIS_OSC, max: doc.W - 2 * PDF_M - 90 });
      doc.texto(doc.W - PDF_M, doc.H - 19, `Página ${n} de ${total}`, { tam: 6.5, color: GRIS_OSC, alinear: 'der' });
    });
    return { doc, y: 0 };
  }

  // Franja, título y explicación (primera hoja) o solo la franja y el título (las que siguen)
  function hojaRanking(ctx, titulo, notas, sigue) {
    const { doc } = ctx, ancho = doc.W - 2 * PDF_M;
    doc.pagina();
    doc.rect(0, 0, doc.W, 8, { relleno: ROJO });
    doc.texto(PDF_M, 25, `REPORTE ICE · UNIDAD ${D.unidad.toUpperCase()} · ${D.mes.toUpperCase()} ${D.anio}`, { tam: 7.5, negrita: true, color: GRIS_OSC, max: ancho - 200 });
    doc.texto(doc.W - PDF_M, 25, D.corte ? `Corte ICE al ${D.corte.texto}` : `Publicado ${D.generado}`, { tam: 8, color: NEGRO, alinear: 'der', max: 200 });
    const w = doc.texto(PDF_M, 50, titulo.toUpperCase(), { tam: 17, negrita: true, color: ROJO, max: ancho });
    if (sigue) doc.texto(PDF_M + w + 8, 50, '(continuación)', { tam: 9, color: GRIS_OSC });
    let y = 52;
    if (!sigue) for (const linea of notas.flatMap(t => PDF.renglones(t, ancho, 7.5))) { y += 10; doc.texto(PDF_M, y, linea, { tam: 7.5, color: GRIS_OSC }); }
    ctx.y = y + 8;
  }

  const notaWice = umbral => `Trabajo (WIce): área bajo el polígono que une las calificaciones ICE de los clientes evaluados en ${D.mes} de cada jefatura o ruta, uno tras otro por fecha; cada cliente ocupa un ancho de 1, así que es la suma de sus calificaciones. El ranking va de mayor a menor trabajo; la celda del trabajo va como mapa de calor (verde = más trabajo, rojo = menos).${umbral != null ? ` Promedio en rojo: debajo de ${umbral} (Bottom).` : ''}`;
  const notaPromedio = umbral => `Ranking por promedio: de mayor a menor promedio ICE de los clientes evaluados en ${D.mes} de cada jefatura o ruta (si empatan, primero quien evaluó más clientes); la celda del promedio va como mapa de calor (verde = más alto, rojo = más bajo).${umbral != null ? ` Bottom: promedio debajo de ${umbral}.` : ''}`;
  const notasRk = (C, k) => {
    const E = estadoRk[k], cols = visiblesRk(C, k);
    return [E.vista === 'promedio' ? notaPromedio(C.umbral) : notaWice(C.umbral),
            ...(cols.some(c => c.metrica != null) ? [`Submétricas: promedio de cumplimiento (%) de esa submétrica en las evaluaciones de ${D.mes} de cada jefatura o ruta.`] : [])];
  };

  // Columnas del PDF del ranking (como se ve en la página) y orientación: si no caben a lo
  // ancho de una hoja vertical, la hoja va horizontal; los anchos se ajustan al ancho útil
  function columnasPdfRk(C, k, conJefatura) {
    const V = VISTAS_RK[estadoRk[k].vista];
    const base = [{ titulo: '#', ancho: 26 }, ...(conJefatura ? [{ titulo: 'Jefatura', ancho: 64 }] : []), { titulo: conJefatura ? 'Ruta' : 'Jefatura', ancho: conJefatura ? 72 : 120 },
      ...visiblesRk(C, k).map(c => c.id === 'wice' ? { titulo: 'f(x) TRABAJO (WIce)', ancho: 90, alinear: 'der', integral: true, literal: true, partir: true }
        : { titulo: tituloColRk(c), ancho: c.metrica != null ? 70 : 66, alinear: 'der', clave: c.id === V.clave, partir: true })];
    const total = base.reduce((s, c) => s + c.ancho, 0), horizontal = total > 612 - 2 * PDF_M;
    const util = (horizontal ? 792 : 612) - 2 * PDF_M;
    base.forEach(c => { c.ancho = c.ancho * util / total; });
    return { columnas: base, horizontal };
  }
  function filaRk(x, cols, V, calor, umbral, conJefatura, clave) {
    return [x.pos, ...(conJefatura ? [x.f.jefatura || SIN_JEFATURA] : []), { texto: x.f[clave], negrita: true },
            ...cols.map(c => {
              const v = c.valor(x.f);
              if (c.id === V.clave) return { texto: dec1(v), negrita: true, fondo: calor.fondo, color: calor.tinta };
              if (c.id === 'promedio' && esBottom(v, umbral)) return { texto: dec1(v), negrita: true, color: ROJO };
              return v == null ? '—' : c.entero ? num(v) : dec1(v);
            })];
  }
  const sufijoRk = (C, nombre, k) => `${VISTAS_RK[estadoRk[k].vista].archivo}_${nombre.replace(/\s+/g, '')}_${D.unidad}_${D.anio}-${String(D.mes_num).padStart(2, '0')}`;

  function pdfRankingJefaturas(C, nombre, k) {
    const E = estadoRk[k], V = VISTAS_RK[E.vista], cols = visiblesRk(C, k);
    const filas = ordenRk(C.ranking_jefaturas, E.vista, 'jefatura'), calor = calorRanking(filas.map(x => x.f), V.clave);
    const titulo = `Ranking de jefaturas ${V.titulo} · ${nombre}`, { columnas, horizontal } = columnasPdfRk(C, k, false);
    const ctx = documentoRanking(titulo, horizontal), notas = notasRk(C, k);
    hojaRanking(ctx, titulo, notas, false);
    if (filas.length) tablaPdf(ctx, columnas, filas.map((x, n) => filaRk(x, cols, V, calor[n], C.umbral, false, 'jefatura')), () => hojaRanking(ctx, titulo, notas, true));
    else ctx.doc.texto(PDF_M, ctx.y + 14, `Sin evaluaciones de ${nombre} en ${D.mes}.`, { tam: 11, negrita: true, color: NEGRO });
    PDF.descargar(ctx.doc.blob(), `RankingICE_Jefaturas_${sufijoRk(C, nombre, k)}.pdf`);
    return `PDF listo: ${plural(filas.length, 'jefatura')} de ${nombre}, ${V.titulo}. Revisa tus descargas.`;
  }

  // Top = promedio de `umbral` o más; Bottom = debajo. Cada grupo en el orden del ranking
  // (por promedio o por trabajo, según la vista); # es el lugar en el ranking general y el mapa
  // de calor es el de la página. Cada grupo empieza en su propia hoja, con el mismo
  // encabezado, para ponerlas lado a lado; si no cabe completo, los renglones bajan hasta
  // PDF_FILA_MIN y, si aún no cabe, sigue en otra hoja con la franja del grupo («continuación»)
  const PDF_FILA_MIN = 10.5;
  // Rutas en el orden de la vista, con su color, separadas en Top y Bottom
  function topBottomRk(C, k) {
    const E = estadoRk[k], V = VISTAS_RK[E.vista], u = C.umbral;
    const todas = ordenRk(C.ranking_rutas, E.vista, 'ruta'), calor = calorRanking(todas.map(x => x.f), V.clave);
    const conCalor = todas.map((x, n) => ({ x, c: calor[n] }));
    return { top: conCalor.filter(y => !esBottom(y.x.f.promedio, u)), bottom: conCalor.filter(y => esBottom(y.x.f.promedio, u)) };
  }
  function pdfRankingTopBottom(C, nombre, k) {
    const E = estadoRk[k], V = VISTAS_RK[E.vista], cols = visiblesRk(C, k), u = C.umbral;
    const { top, bottom } = topBottomRk(C, k);
    const titulo = `Ranking de rutas Top / Bottom ${V.titulo} · ${nombre}`, { columnas, horizontal } = columnasPdfRk(C, k, true);
    const ctx = documentoRanking(titulo, horizontal), { doc } = ctx;
    const notas = [`Rutas de preventa de ${nombre} con clientes evaluados en ${D.mes}, separadas en Top (promedio ICE de ${u} o más) y Bottom (promedio debajo de ${u}), cada grupo en su propia hoja para compararlos lado a lado; en cada grupo, ${E.vista === 'promedio' ? 'de mayor a menor promedio' : 'de mayor a menor trabajo'}. #: lugar en el ranking general ${V.titulo}. Jefatura: la de la mayoría de los clientes de la ruta.`, ...notasRk(C, k)];
    const franja = (nombreG, regla, n, sigue) => {
      const y = ctx.y + 14;
      doc.rect(PDF_M, y, doc.W - 2 * PDF_M, 22, { relleno: nombreG === 'Top' ? NEGRO : ROJO });
      doc.texto(PDF_M + 10, y + 15, `${nombreG.toUpperCase()} · ${regla.toUpperCase()}${sigue ? ' (CONTINUACIÓN)' : ''}`, { tam: 11, negrita: true, color: BLANCO });
      doc.texto(doc.W - PDF_M - 10, y + 15, plural(n, 'ruta'), { tam: 10, negrita: true, color: BLANCO, alinear: 'der' });
      ctx.y = y + 26;
    };
    for (const [nombreG, lista, regla] of [['Top', top, `promedio de ${u} o más`], ['Bottom', bottom, `promedio debajo de ${u}`]]) {
      hojaRanking(ctx, titulo, notas, false);
      franja(nombreG, regla, lista.length, false);
      if (lista.length) {
        // Alto de renglón para que el grupo quepa en la hoja (15 = encabezados de la tabla)
        const libre = doc.H - 42 - ctx.y - 15;
        const alto = Math.max(PDF_FILA_MIN, Math.min(PDF_FILA, libre / lista.length));
        tablaPdf(ctx, columnas, lista.map(y => filaRk(y.x, cols, V, y.c, u, true, 'ruta')),
                 () => { hojaRanking(ctx, titulo, notas, true); franja(nombreG, regla, lista.length, true); }, alto);
      } else { doc.texto(PDF_M, ctx.y + 12, `Ninguna ruta en ${nombreG} este mes.`, { tam: 9, negrita: true, color: NEGRO }); ctx.y += 18; }
    }
    PDF.descargar(doc.blob(), `RankingICE_TopBottom_${sufijoRk(C, nombre, k)}.pdf`);
    return `PDF listo: ${plural(top.length, 'ruta')} en Top y ${plural(bottom.length, 'ruta')} en Bottom (promedio debajo de ${u}), ${V.titulo}. Revisa tus descargas.`;
  }

  // PowerPoint del ranking (Archivos.pptx): portada, jefaturas y rutas Top y Bottom, con el
  // orden y las columnas de la página; las tablas largas siguen en otra diapositiva
  async function pptxRanking(C, nombre, k) {
    const E = estadoRk[k], V = VISTAS_RK[E.vista], cols = visiblesRk(C, k), u = C.umbral;
    const columnas = conJefatura => [{ titulo: '#', ancho: 0.45, alinear: 'der' }, ...(conJefatura ? [{ titulo: 'Jefatura', ancho: 1.1 }] : []),
      { titulo: conJefatura ? 'Ruta' : 'Jefatura', ancho: conJefatura ? 1.1 : 1.6 },
      ...cols.map(c => ({ titulo: c.id === 'wice' ? '∫ Trabajo (WIce)' : tituloColRk(c), ancho: c.metrica != null ? 1 : 1.05, alinear: 'der' }))];
    const filaPpt = (x, calor, conJefatura, clave) => filaRk(x, cols, V, calor, u, conJefatura, clave).map(v => v != null && typeof v === 'object'
      ? { ...v, texto: String(v.texto), fondo: v.fondo, color: v.color } : String(v));
    const jef = ordenRk(C.ranking_jefaturas, E.vista, 'jefatura'), calorJ = calorRanking(jef.map(x => x.f), V.clave);
    const { top, bottom } = topBottomRk(C, k);
    const orden = E.vista === 'promedio' ? 'de mayor a menor promedio ICE' : 'de mayor a menor trabajo ICE (WIce = suma de las calificaciones de sus clientes evaluados)';
    const corte = D.corte ? `Corte ICE al ${D.corte.texto}` : `Publicado ${D.generado}`;
    const sub = extra => `${D.mes[0].toUpperCase()}${D.mes.slice(1)} ${D.anio} · ${orden}${extra}${cols.some(c => c.metrica != null) ? ' · submétricas: % de cumplimiento promedio' : ''}`;
    const rutas = (lista, extra) => ({ tabla: { columnas: columnas(true), filas: lista.map(y => filaPpt(y.x, y.c, true, 'ruta')) }, subtitulo: sub(extra) });
    const diapositivas = [
      { portada: true, titulo: `Ranking ICE · ${nombre}`, subtitulo: `Unidad ${D.unidad} · ${D.mes} ${D.anio} · ${V.titulo}`,
        lineas: [corte, `${plural(jef.length, 'jefatura')} y ${plural(C.ranking_rutas.length, 'ruta de preventa', 'rutas de preventa')} con clientes evaluados`,
                 ...(u != null ? [`Top: promedio ICE de ${u} o más · Bottom: debajo de ${u}`] : [])] },
      { titulo: `Jefaturas · ${nombre}`, subtitulo: sub(''), tabla: { columnas: columnas(false), filas: jef.map((x, n) => filaPpt(x, calorJ[n], false, 'jefatura')) },
        vacio: `Sin evaluaciones de ${nombre} en ${D.mes}.` },
      ...(u != null
        ? [{ titulo: `Rutas Top · ${nombre}`, ...rutas(top, ` · Top: promedio de ${u} o más · #: lugar en el ranking general`), vacio: 'Ninguna ruta en Top este mes.' },
           { titulo: `Rutas Bottom · ${nombre}`, ...rutas(bottom, ` · Bottom: promedio debajo de ${u} · #: lugar en el ranking general`), vacio: 'Ninguna ruta en Bottom este mes.' }]
        : [{ titulo: `Rutas de preventa · ${nombre}`, ...rutas(top.concat(bottom), ''), vacio: 'Sin rutas con evaluaciones este mes.' }]),
    ];
    const blob = await Archivos.pptx(diapositivas, { titulo: `Ranking ICE ${nombre} · ${D.unidad}`, pie: `Brigadas VDM · Ranking ICE ${nombre} ${V.titulo} · Unidad ${D.unidad} · ${corte}` });
    PDF.descargar(blob, `RankingICE_${sufijoRk(C, nombre, k)}.pptx`);
    return `PowerPoint listo: ${plural(jef.length, 'jefatura')} y ${plural(C.ranking_rutas.length, 'ruta')} de ${nombre}, ${V.titulo}. Revisa tus descargas.`;
  }

  // Violín por jefatura del canal
  const MIN_VIOLIN = 3;      // con menos evaluaciones no hay distribución que dibujar
  function graficaViolinZona(cont, nota, ci, canal, nombre, prom) {
    const porZona = {};
    for (const e of D.evaluados) if (e[4] === ci && e[6] != null) (porZona[D.zonas[e[10]]] = porZona[D.zonas[e[10]]] || []).push(e[6]);
    const zonas = D.zonas.filter(z => porZona[z]);
    const con = zonas.filter(z => porZona[z].length >= MIN_VIOLIN).map(z => ({ nombre: z, valores: porZona[z], color: COLOR_CANAL[canal] }));
    const pocas = zonas.filter(z => porZona[z].length < MIN_VIOLIN).map(z => `${z} (${porZona[z].length})`);
    if (con.length) {
      // El eje se ajusta a los datos: con todo arriba de 80 los violines no quedan aplastados
      const todos = con.flatMap(s => s.valores);
      const piso = Math.max(0, Math.floor((Math.min(...todos) - 5) / 10) * 10), techo = Math.max(110, Math.ceil(Math.max(...todos) / 5) * 5);
      Graficas.violin(cont, { dominio: [piso, techo], alto: 340, minAncho: con.length * 96 + 60, titulo: `Calificaciones ICE de ${nombre} por jefatura`,
                              series: con, objetivo: prom == null ? null : { valor: prom, etiqueta: `Unidad ${dec1(prom)}` } });
    } else {
      cont.innerHTML = `<p class="muted">Ninguna jefatura tiene ${MIN_VIOLIN} o más evaluaciones de ${esc(nombre)} en ${esc(D.mes)}.</p>`;
    }
    nota.textContent = pocas.length ? `Con menos de ${MIN_VIOLIN} evaluaciones (sin violín): ${pocas.join(', ')}.` : '';
  }

  // ── Desglose por submétrica del canal ─────────────────────────────────
  function colorCalor(v) {
    // 100% = blanco, 0% = rojo Coke (una sola tinta, de claro a intenso)
    const t = Math.max(0, Math.min(1, (100 - v) / 100)) ** 0.85;
    const mezcla = (a, b) => Math.round(a + (b - a) * t);
    return `rgb(${mezcla(255, 244)},${mezcla(255, 0)},${mezcla(255, 0)})`;
  }

  function seccionDesglose(canal, C, nombre, k) {
    const G = D.desglose, g = G.canal[canal] || { prom: [], d: [], perdidos: [] }, mets = D.metricas;
    const filas = mets.map((m, i) => ({ m, i })).filter(({ i }) => g.prom[i] != null);
    if (!filas.length) return '';
    const p = g.perdidos || [];
    const mayor = p.reduce((a, v, i) => (v != null && (a == null || v > p[a]) ? i : a), null);
    const w = G.pesos[canal] || [];
    const pesos = mets.map((m, i) => w[i] != null ? `${m.nombre} ${num(w[i] * 100, 0)}` : null).filter(Boolean).join(', ');
    // Puntos oficiales del manual por tipo de cliente (checklist ICE; no cambian con el tamaño)
    const CK = D.checklist, ckCanal = CK && CK.canales[(CK.orden || [])[D.canales.indexOf(canal)]];
    const porTipo = ckCanal ? Object.entries(ckCanal.tipos).map(([t, nt]) => {
      const f = Object.keys(ckCanal.formatos).find(x => x.endsWith('_' + t));
      return f ? [nt, ckCanal.formatos[f]] : null;
    }).filter(Boolean) : [];
    const oficiales = porTipo.map(([nt, rs]) => `${nt}: ${rs.map(r => `${r.nombre} ${r.pts}`).join(', ')}`).join(' · ');
    // Rubros que en algún tipo de cliente no cuentan (Home Market con reja: SOVI y Métrica local)
    const todos = [...new Set(porTipo.flatMap(([, rs]) => rs.map(r => r.nombre)))];
    const noCuentan = porTipo.map(([nt, rs]) => [nt, todos.filter(n => !rs.some(r => r.nombre === n))]).filter(([, f]) => f.length)
      .map(([nt, f]) => `${f.join(' y ')} no ${f.length > 1 ? 'cuentan' : 'cuenta'} para un cliente ${nt.toLowerCase()}: no le ${f.length > 1 ? 'quitan' : 'quita'} puntos.`).join(' ');
    const usadas = filas.filter(({ i }) => C.metricas_zona.some(z => z.prom[i] != null));
    const calor = C.metricas_zona.length ? `<h3 class="ice-subtitulo" style="margin-top:26px">Promedio de cada submétrica por jefatura (%)</h3>
      <div class="tabla-scroll"><table class="ice-tabla tabla-calor">
        <thead><tr><th>Jefatura</th><th>Evaluados</th>${usadas.map(({ m }) => `<th>${esc(m.nombre)}</th>`).join('')}</tr></thead>
        <tbody>${C.metricas_zona.map(z => `<tr><th scope="row">${esc(z.zona)}</th><td>${num(z.n)}</td>${usadas.map(({ i }) => {
          const v = z.prom[i];
          if (v == null) return '<td class="vacio">—</td>';
          const fondo = colorCalor(v);
          return `<td style="background:${fondo};color:${Graficas.tintaSobre(fondo)}">${num(v, 0)}</td>`;
        }).join('')}</tr>`).join('')}</tbody>
      </table></div>
      <p class="escala-calor"><span>0%</span><i aria-hidden="true"></i><span>100%</span></p>` : '';
    return seccion(`Desglose de la calificación · ${nombre}`, `Submétricas del ICE en ${esc(D.mes)}: promedio de cumplimiento y cuántos puntos se pierden en promedio por cada una (${oficiales ? 'con los puntos del manual ICE 2026 para el tipo de cliente con que se calificó cada evaluación' : 'peso aproximado × lo que le falta para el 100%'}). La que más quita es donde más conviene trabajar.`,
      `<div class="ice-dos">
        <div class="tabla-scroll"><table class="ice-tabla">
          <thead><tr><th>Submétrica</th><th>Promedio</th><th>Puntos que quita</th></tr></thead>
          <tbody>${filas.map(({ m, i }) => `<tr>
            <th scope="row">${subDisponible(canal, i)
              ? `<button type="button" class="sub-enlace metrica-nombre" data-sub="${i}" title="Ver el promedio de cada parte de ${esc(m.nombre)} en la unidad"><span class="icono-metrica">${svgIcono(m.id)}</span>${esc(m.nombre)}</button>`
              : `<span class="metrica-nombre"><span class="icono-metrica">${svgIcono(m.id)}</span>${esc(m.nombre)}</span>`}</th>
            <td>${num(g.prom[i], 1)}% ${flecha(g.d[i])}</td>
            <td>${p[i] == null ? '<span class="muted">—</span>' : `−${num(p[i], 1)}${mayor === i ? '<span class="mas-impacto">más impacto</span>' : ''}`}</td></tr>`).join('')}</tbody>
        </table></div>
        <figure><figcaption>Puntos que quita cada submétrica</figcaption><div class="grafica" id="gPerd${k}"></div></figure>
      </div>
      ${calor}
      ${bloqueSubDesglose(canal, nombre, k, mayor)}
      ${oficiales ? `<p class="ice-nota">Puntos de cada submétrica al 100% según el manual ICE 2026 (con el bono el máximo es 110). ${esc(oficiales)}.${noCuentan ? ' ' + esc(noCuentan) : ''}</p>` : pesos ? `<p class="ice-nota">Peso aproximado de cada submétrica (puntos que aporta al 100%; con el bono el máximo es 110): ${esc(pesos)}, estimado con ${num(G.n_pesos[canal])} evaluaciones. El reporte no trae la fórmula: los pesos sirven para comparar, no son oficiales.</p>` : ''}`);
  }

  // ── Partes de cada submétrica en la unidad (reporte ICE completo, /addfullice) ──
  // D.desglose_completo[canal] = {mes, corte, n, metricas: [{i, prom, partes: [[nombre, nivel,
  // conteo, promedio, evaluaciones con dato]]}]} (Programas/full_ice.py). Al tocar una submétrica
  // (en la tabla del desglose o en los botones) se pintan las barras de sus partes.
  const llaveFull = canal => canal === 'On Premise' ? 'OnPremise' : canal;
  const subCanal = canal => D.desglose_completo && D.desglose_completo[llaveFull(canal)];
  const subDisponible = (canal, i) => { const S = subCanal(canal); return !!S && S.metricas.some(m => m.i === i && m.partes.length); };
  const mesLargo = am => { const [a, m] = String(am || '').split('-'); return m ? `${MESES[+m - 1]} de ${a}` : ''; };
  function bloqueSubDesglose(canal, nombre, k, inicial) {
    const S = subCanal(canal), metricas = S ? S.metricas.filter(m => m.partes.length && D.metricas[m.i]) : [];
    const tit = `<h3 class="ice-subtitulo" style="margin-top:26px">Promedio de cada parte de las submétricas · ${esc(nombre)}</h3>`;
    if (!metricas.length) {
      return `${tit}<p class="ice-nota" style="margin-top:4px">Todavía no hay desglose por partes de ${esc(nombre)}: sale cuando se carga con /addfullice el reporte ICE completo de ${esc(nombre)} (hoja DetallexCte de Home Market o Base de On Premise).</p>`;
    }
    const sel = metricas.some(m => m.i === inicial) ? inicial : metricas[0].i;
    return `${tit}<p class="ice-nota" style="margin-top:4px">${TACTIL ? 'Toca' : 'Haz clic en'} una submétrica (aquí o en la tabla de arriba) para ver el promedio de cada una de sus partes en toda la unidad: ${plural(S.n, 'evaluación', 'evaluaciones')} de ${esc(mesLargo(S.mes))} del reporte ICE completo (corte del ${esc(fechaCorta(S.corte))}).</p>
      <div class="chips sub-botones" id="subBtns${k}" role="group" aria-label="Submétrica">${metricas.map(m => `<button type="button" class="chip grande" data-sub="${m.i}" aria-pressed="${m.i === sel}"><span class="icono-metrica" aria-hidden="true">${svgIcono(D.metricas[m.i].id)}</span>${esc(D.metricas[m.i].nombre)}${m.prom != null ? ` · ${num(m.prom, 1)}%` : ''}</button>`).join('')}</div>
      <div class="sub-graf" id="gSub${k}" data-sel="${sel}" aria-live="polite"></div>`;
  }
  function pintarSub(canal, k, i) {
    const S = subCanal(canal), M = S && S.metricas.find(m => m.i === i), cont = $(`gSub${k}`);
    if (!M || !cont) return;
    // En rojo, la parte principal (sin sangría) con el promedio más bajo: donde más falta
    const peor = M.partes.filter(p => !p[1] && !p[2] && p[3] != null).reduce((a, p) => (a == null || p[3] < a[3] ? p : a), null);
    // Las partes sin ningún dato en la unidad no se listan (On Premise trae CORE 5 a 10 vacías)
    const filas = M.partes.filter(p => p[4]).map(p => {
      const [n, nivel, conteo, v, ev] = p;
      const tip = `${n}: ${v == null ? 'sin dato' : conteo ? `${num(v, 1)} en promedio por cliente` : `${num(v, 1)}% en promedio`} · ${plural(ev, 'evaluación', 'evaluaciones')} con dato`;
      const barra = conteo || v == null ? '<span class="sg-b vacia" aria-hidden="true"></span>'
        : `<span class="sg-b" aria-hidden="true"><i style="width:${Math.max(0, Math.min(100, v))}%"></i></span>`;
      return `<li class="sg-n${Math.min(2, nivel)}${p === peor ? ' peor' : ''}" title="${esc(tip)}"><span class="sg-t">${esc(n)}</span>${barra}<span class="sg-v">${v == null ? '—' : conteo ? num(v, 1) : `${num(v, 1)}%`}</span></li>`;
    }).join('');
    cont.innerHTML = `<p class="sg-cab"><span class="icono-metrica" aria-hidden="true">${svgIcono(D.metricas[i].id)}</span><span><b>${esc(D.metricas[i].nombre)}</b>${M.prom != null ? ` · promedio ${num(M.prom, 1)}%` : ''} · ${esc(D.unidad)}, ${plural(S.n, 'evaluación', 'evaluaciones')}</span></p>
      <ul class="sg-lista">${filas}</ul>
      <p class="ice-nota">Promedio de cumplimiento de cada parte (100% = completa). Con sangría, las partes de la de arriba.${peor ? ` En rojo, la parte principal con el promedio más bajo: <b>${esc(peor[0])}</b> (${num(peor[3], 1)}%).` : ''}${M.partes.some(p => p[2]) ? ' Sin barra: conteos (por ejemplo, puertas), promedio por cliente.' : ''}</p>`;
    cont.dataset.sel = i;
    $(`subBtns${k}`).querySelectorAll('[data-sub]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.sub === i)));
  }
  function activarSub(panel, canal, k) {
    const cont = $(`gSub${k}`);
    if (!cont) return;
    pintarSub(canal, k, +cont.dataset.sel);
    panel.addEventListener('click', e => {
      const b = e.target.closest('[data-sub]');
      if (!b || !panel.contains(b)) return;
      pintarSub(canal, k, +b.dataset.sub);
      if (b.classList.contains('sub-enlace')) cont.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  function graficaPerdidos(cont, canal, nombre) {
    const g = D.desglose.canal[canal] || {};
    const filas = D.metricas.map((m, i) => ({ m, p: (g.perdidos || [])[i], v: (g.prom || [])[i] })).filter(x => x.p != null).sort((a, b) => b.p - a.p);
    if (!filas.length) { cont.innerHTML = '<p class="muted">Sin datos.</p>'; return; }
    Graficas.barras(cont, {
      titulo: `Puntos que quita cada submétrica en ${nombre}`, max: Math.max(1, ...filas.map(x => x.p)), anchoEtiqueta: 170, margenDerecho: 70, altoFila: 32,
      filas: filas.map((x, j) => ({ etiqueta: x.m.nombre, valor: x.p, color: j === 0 ? ROJO : NEGRO, texto: `−${num(x.p, 1)} pts`,
                                    tip: `<b>${esc(x.m.nombre)} · ${esc(nombre)}</b><br>Promedio ${num(x.v, 1)}% · quita ${num(x.p, 1)} puntos en promedio` })),
    });
  }

  // ── Calificación por tamaño de cliente (Chico, Mediano, Grande) ───────
  // Pestañas On Premise y Home Market de la unidad (con sus botones de periodo) y pestañas de
  // canal del administrador (ice-admin.js, con Ice.util.pintarTamanos). Datos de
  // admin_ice.por_tamano: {grupos: [{tamano, n, clientes, promedio, mediana, valores, perdido[],
  // cumplimiento[]}], sin_tamano, prueba: {kruskal, pares}}. Los tamaños son ordenados: una
  // escala de rojo de claro a oscuro (validada con el script de la guía de gráficas), la misma
  // en el violín y en las barras.
  const TAMANOS = { Chico: { nombre: 'Chicos', color: '#F06A6A' }, Mediano: { nombre: 'Medianos', color: '#D40000' },
                    Grande: { nombre: 'Grandes', color: '#850000' } };
  const CORTO_METRICA = { precio: 'Com. de precios', plataformas: 'Act. plataformas' };
  const ALFA_TAMANOS = 0.05;

  function seccionTamanos(C, nombre, k) {
    if (!C.tamanos || !C.tamanos.length) return '';
    const P = C.tamanos, ini = (P.find(p => p.datos) || P[0]).id;
    return seccion(`Calificación por tamaño de cliente · ${nombre}`,
      `Clientes chicos, medianos y grandes de ${esc(nombre)} (el tamaño con que el auditor calificó cada evaluación): cómo califica cada tamaño y qué submétrica le quita más puntos a cada uno. Elige el periodo.`,
      `<div class="segmento tam-periodos" id="tamPer${k}" role="group" aria-label="Periodo">${P.map(p =>
        `<button type="button" data-p="${esc(p.id)}" aria-pressed="${p.id === ini}">${esc(p.nombre)}</button>`).join('')}</div>
       <div id="tam${k}"></div>`);
  }

  function activarTamanos(C, nombre, k) {
    if (!C.tamanos || !C.tamanos.length) return;
    const grupo = $(`tamPer${k}`);
    const pintar = id => {
      const p = C.tamanos.find(x => x.id === id);
      pintarTamanos($(`tam${k}`), p.datos, { nombre, periodo: p.nombre, id: `tam${k}` });
    };
    grupo.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b || b.getAttribute('aria-pressed') === 'true') return;
      grupo.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
      pintar(b.dataset.p);
    });
    pintar(grupo.querySelector('[aria-pressed="true"]').dataset.p);
  }

  // op = { nombre (canal), periodo, id (prefijo de los elementos), metricas?, alfa? }
  function pintarTamanos(cont, T, op) {
    const mets = op.metricas || D.metricas, alfa = op.alfa || ALFA_TAMANOS, id = op.id;
    if (!T || !T.grupos.length) {
      cont.innerHTML = `<p class="muted tam-vacio">No hay evaluaciones de ${esc(op.nombre)} con tamaño de cliente en ${esc(op.periodo)}.</p>`;
      return;
    }
    const G = T.grupos.map(g => ({ ...g, ...TAMANOS[g.tamano] }));
    // Submétrica que más le quita a cada tamaño
    const mayor = G.map(g => g.perdido.reduce((a, v, i) => (v != null && v > 0 && (a == null || v > g.perdido[a]) ? i : a), null));
    cont.innerHTML = `
      <div class="ice-dos tam-graficas">
        <figure><figcaption>Calificación ICE de cada tamaño</figcaption><div class="g-scroll"><div class="grafica" id="${id}V"></div></div>
          <p class="mapa-ayuda" id="${id}VN"></p></figure>
        <figure><figcaption>Puntos que quita cada submétrica, por tamaño</figcaption><div class="grafica" id="${id}B"></div>
          <p class="mapa-ayuda">Puntos que se pierden en promedio por evaluación en cada submétrica; en negritas, la que más le quita a cada tamaño. ${TACTIL ? 'Toca' : 'Pasa el cursor sobre'} una submétrica para ver su cumplimiento.</p></figure>
      </div>
      <div class="ice-nota tam-palabras">${palabrasTamanos(G, T, mets, mayor, alfa)}</div>`;

    // Violín: solo los tamaños con MIN_VIOLIN evaluaciones o más
    const con = G.filter(g => g.valores.length >= MIN_VIOLIN), pocos = G.filter(g => g.valores.length < MIN_VIOLIN);
    if (con.length) {
      const todos = G.flatMap(g => g.valores), prom = todos.reduce((a, b) => a + b, 0) / todos.length;
      const piso = Math.max(0, Math.floor((Math.min(...todos) - 5) / 10) * 10), techo = Math.max(110, Math.ceil(Math.max(...todos) / 5) * 5);
      Graficas.violin($(`${id}V`), {
        dominio: [piso, techo], alto: 380, minAncho: con.length * 96 + 40,
        titulo: `Calificaciones ICE de ${op.nombre} por tamaño de cliente, ${op.periodo}`,
        series: con.map(g => ({ nombre: g.nombre, valores: g.valores, color: g.color })),
        objetivo: { valor: prom, etiqueta: `Todos ${dec1(prom)}` },
      });
    } else {
      $(`${id}V`).innerHTML = `<p class="muted">Ningún tamaño tiene ${MIN_VIOLIN} o más evaluaciones.</p>`;
    }
    $(`${id}VN`).textContent = pocos.length ? `Con menos de ${MIN_VIOLIN} evaluaciones (sin violín): ${pocos.map(g => `${g.nombre} (${g.valores.length})`).join(', ')}.` : '';

    // Barras: un renglón por submétrica (de la que más quita a la que menos) y una barra por tamaño
    const idx = mets.map((m, i) => i).filter(i => G.some(g => g.perdido[i] != null))
      .sort((a, b) => Math.max(...G.map(g => g.perdido[b] || 0)) - Math.max(...G.map(g => g.perdido[a] || 0)));
    if (!idx.length) { $(`${id}B`).innerHTML = '<p class="muted">Sin submétricas en el periodo.</p>'; return; }
    Graficas.barrasAgrupadas($(`${id}B`), {
      titulo: `Puntos que quita cada submétrica a los clientes chicos, medianos y grandes de ${op.nombre}, ${op.periodo}`,
      categorias: idx.map(i => mets[i].nombre), cortas: idx.map(i => CORTO_METRICA[mets[i].id] || mets[i].nombre),
      series: G.map(g => ({ nombre: g.nombre, color: g.color, valores: idx.map(i => g.perdido[i]) })),
      texto: v => v == null ? '—' : `−${num(v, 1)}`,
      destacar: (k, j) => mayor[k] === idx[j],
      tip: j => `<b>${esc(mets[idx[j]].nombre)}</b><table class="tip-tabla">${G.map(g =>
        `<tr><td><i class="tip-sw" style="background:${g.color}"></i>${esc(g.nombre)}</td><td>${g.perdido[idx[j]] == null ? '—' : `−${num(g.perdido[idx[j]], 1)} pts`}</td>
          <td>${g.cumplimiento[idx[j]] == null ? '' : `${num(g.cumplimiento[idx[j]], 1)}% de cumplimiento`}</td></tr>`).join('')}</table>`,
    });
  }

  // En palabras: promedio y lo que más le quita a cada tamaño, y si el tamaño cambia la calificación
  function palabrasTamanos(G, T, mets, mayor, alfa) {
    const valorP = p => p < 0.001 ? '< 0.001' : `= ${num(p, 3)}`;
    const tamanos = G.map((g, k) => `<b>${esc(g.nombre)}</b>: promedio <b>${dec1(g.promedio)}</b> (${plural(g.n, 'evaluación', 'evaluaciones')})${
      mayor[k] != null ? `; lo que más le quita es <b>${esc(mets[mayor[k]].nombre)}</b> (−${num(g.perdido[mayor[k]], 1)} puntos)` : ''}.`);
    const K = T.prueba && T.prueba.kruskal;
    let relacion;
    if (!K || K.p == null) {
      relacion = 'Con tan pocas evaluaciones no se puede saber si el tamaño cambia la calificación.';
    } else if (K.p < alfa) {
      const pares = T.prueba.pares.filter(x => x.p_dunn_holm != null && x.p_dunn_holm < alfa).map(x => {
        const [alto, bajo, d] = x.dif >= 0 ? [x.a, x.b, x.dif] : [x.b, x.a, -x.dif];
        return `los ${TAMANOS[alto].nombre.toLowerCase()} califican ${num(d, 1)} puntos más que los ${TAMANOS[bajo].nombre.toLowerCase()}`;
      });
      relacion = `<b>Sí hay relación</b>: la calificación cambia con el tamaño del cliente (Kruskal-Wallis, p ${valorP(K.p)})${
        pares.length ? `; ${pares.join('; ')} (prueba de Dunn con corrección de Holm)` : ''}.`;
    } else {
      relacion = `<b>No se ve una relación clara</b> entre el tamaño y la calificación (Kruskal-Wallis, p ${valorP(K.p)}): las diferencias entre los promedios pueden ser azar.`;
    }
    const sin = T.sin_tamano ? ` ${plural(T.sin_tamano, 'evaluación', 'evaluaciones')} sin tamaño en el reporte no ${T.sin_tamano === 1 ? 'entra' : 'entran'}.` : '';
    return `<p>${tamanos.join(' ')}</p><p>${relacion}${sin}</p>`;
  }

  // ── Mix ───────────────────────────────────────────────────────────────
  function mixPanel() {
    const panel = $('p-mix');
    if (panel.dataset.listo === D.unidad) return;
    panel.dataset.listo = D.unidad;
    if (!D.mix) { panel.innerHTML = SIGUIENTE_PUBLICACION; return; }
    const M = D.mix, conFuera = M.total.fuera > 0;
    const pct = (n, t) => t ? `${num(n / t * 100, 1)}%` : '—';
    const cabTipos = M.tipos.map((t, i) => `<th colspan="2" class="centro mix-tipo"><span class="prio ${PRIO[i + 1].clase}">${PRIO[i + 1].corto}</span> ${esc(t)}</th>`).join('');
    const tabla = (clave, llave, fuera) => {
      const celdas = f => {
        const t = f[llave], par = n => `<td class="mix-n">${num(n)}</td><td class="mix-p">${pct(n, t)}</td>`;
        return f[clave].map(par).join('') + (fuera ? par(f.fuera) : '') + `<td class="mix-total">${num(t)}</td>`;
      };
      return `<div class="tabla-scroll"><table class="ice-tabla tabla-mix">
        <thead><tr><th rowspan="2">Jefatura</th>${cabTipos}${fuera ? '<th colspan="2" class="centro mix-tipo">Fuera del universo</th>' : ''}<th rowspan="2">Total</th></tr>
          <tr>${[...M.tipos, ...(fuera ? [''] : [])].map(() => '<th>Clientes</th><th>%</th>').join('')}</tr></thead>
        <tbody>${M.filas.filter(f => f[llave]).map(f => `<tr><th scope="row">${esc(f.zona)}</th>${celdas(f)}</tr>`).join('')}</tbody>
        <tfoot><tr><th scope="row">Unidad</th>${celdas(M.total)}</tr></tfoot>
      </table></div>`;
    };
    const X = M.proximo, P = D.proximo;
    panel.innerHTML = `
      <div class="ice-descargas">
        <button type="button" class="ice-btn rojo" id="btnMix">${svgIcono('excel')}Descargar Mix en Excel</button>
        <span>${X ? `Las tablas de esta pestaña, una por hoja, con el estilo de marca: las dos de ${esc(D.mes)} y las dos de cómo quedaría ${esc(X.mes)}.` : 'Las dos tablas de esta pestaña, una por hoja, con el estilo de marca.'}</span>
      </div>
      ${seccion('Mix de clientes evaluados', `Clientes evaluados en ${esc(D.mes)} por jefatura y tipo. El % es sobre el total de evaluados de cada jefatura.`, tabla('evaluados', 'total_evaluados', conFuera))}
      ${seccion('Clientes de cada tipo', `Cuántos clientes de cada tipo hay en el universo ICE de cada jefatura. El % es sobre el total de clientes de la jefatura.`, tabla('universo', 'total_universo', false))}
      ${X ? seccion(`Cómo se vería en ${X.mes}`, `Los mismos clientes con su tipo <b>recalculado para ${esc(X.mes)}</b> con las evaluaciones ICE de ${esc(D.mes)} que trae el corte${P && P.corte ? ` del ${esc(P.corte)}` : ''} (${P ? esc(P.formula) : ''}). El % es sobre el total de la jefatura y ▲▼ es el cambio contra ${esc(D.mes)}. Es un adelanto: el tipo oficial se fija al iniciar ${esc(X.mes)} con el último corte de ${esc(D.mes)}.`, tablaProximo(X)) : ''}
      ${X ? seccion('Movimientos entre tipos', `De qué tipo vienen los clientes de ${esc(X.mes)}: cada fila es su tipo en ${esc(D.mes)} y cada columna el que tendrían en ${esc(X.mes)}. La diagonal (en gris) se queda igual; a su izquierda suben y a su derecha bajan.`, tablaMovimientos(X)) : ''}
      ${tiposCliente(true)}`;
    $('btnMix').addEventListener('click', () => bajarExcel(M.excel));
  }

  // Mix: clientes de cada tipo como quedarían el próximo mes (M.proximo, _mix en publica_ice.py)
  function tablaProximo(X) {
    const pct = (n, t) => t ? `${num(n / t * 100, 1)}%` : '—';
    const cambio = d => d ? `<span class="mix-cambio ${d > 0 ? 'mas' : 'menos'}">${d > 0 ? '▲' : '▼'} ${num(Math.abs(d))}</span>` : '<span class="mix-cambio">=</span>';
    const celdas = f => f.universo.map((n, i) => `<td class="mix-n">${num(n)}</td><td class="mix-p">${pct(n, f.total_universo)}</td><td class="mix-d">${cambio(f.cambio[i])}</td>`).join('') + `<td class="mix-total">${num(f.total_universo)}</td>`;
    return `<div class="tabla-scroll"><table class="ice-tabla tabla-mix">
      <thead><tr><th rowspan="2">Jefatura</th>${D.mix.tipos.map((t, i) => `<th colspan="3" class="centro mix-tipo"><span class="prio ${PRIO[i + 1].clase}">${PRIO[i + 1].corto}</span> ${esc(t)}</th>`).join('')}<th rowspan="2">Total</th></tr>
        <tr>${D.mix.tipos.map(() => `<th>Clientes</th><th>%</th><th>Cambio</th>`).join('')}</tr></thead>
      <tbody>${X.filas.map(f => `<tr><th scope="row">${esc(f.zona)}</th>${celdas(f)}</tr>`).join('')}</tbody>
      <tfoot><tr><th scope="row">Unidad</th>${celdas(X.total)}</tr></tfoot>
    </table></div>`;
  }

  function tablaMovimientos(X) {
    const M = X.movimientos, cortos = [1, 2, 3, 4].map(t => `<span class="prio ${PRIO[t].clase}">${PRIO[t].corto}</span>`);
    const total = j => M.reduce((a, f) => a + f[j], 0);
    return `<div class="tabla-scroll"><table class="ice-tabla tabla-mix tabla-mov">
      <thead><tr><th>En ${esc(D.mes)} ↓ · en ${esc(X.mes)} →</th>${D.mix.tipos.map((t, j) => `<th class="centro">${cortos[j]} ${esc(t)}</th>`).join('')}<th>Total</th></tr></thead>
      <tbody>${M.map((f, i) => `<tr><th scope="row">${cortos[i]} ${esc(D.mix.tipos[i])}</th>${f.map((n, j) => `<td class="${j === i ? 'mov-igual' : j < i ? 'mov-sube' : 'mov-baja'}">${n ? num(n) : '<span class="muted">0</span>'}</td>`).join('')}<td class="mix-total">${num(f.reduce((a, b) => a + b, 0))}</td></tr>`).join('')}</tbody>
      <tfoot><tr><th scope="row">Total en ${esc(X.mes)}</th>${M.map((_, j) => `<td>${num(total(j))}</td>`).join('')}<td class="mix-total">${num(M.reduce((a, f) => a + f.reduce((x, y) => x + y, 0), 0))}</td></tr></tfoot>
    </table></div>
    <p class="ice-nota">Suben <b>${num(X.suben)}</b> clientes (a la izquierda de la diagonal), bajan <b>${num(X.bajan)}</b> y <b>${num(X.iguales)}</b> se quedan igual.</p>`;
  }

  // ── Mapa ──────────────────────────────────────────────────────────────
  function capaBase(mapa) {
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" rel="noopener noreferrer">OpenStreetMap</a>',
    }).addTo(mapa);
  }

  function limitesRobustos(puntos) {
    if (puntos.length < 20) return L.latLngBounds(puntos);
    const q = (arr, p) => arr[Math.min(arr.length - 1, Math.max(0, Math.round((arr.length - 1) * p)))];
    const la = puntos.map(p => p[0]).sort((a, b) => a - b), lo = puntos.map(p => p[1]).sort((a, b) => a - b);
    return L.latLngBounds([q(la, 0.01), q(lo, 0.01)], [q(la, 0.99), q(lo, 0.99)]);
  }

  // En celular el dedo casi nunca cae exacto: se abre el cliente más cercano
  function toqueCercano(mapa, marcadores) {
    mapa.on('click', e => {
      let mejor = null, dMin = RADIO_TOQUE;
      for (const m of marcadores) {
        if (!mapa.hasLayer(m)) continue;
        const d = mapa.latLngToContainerPoint(m.getLatLng()).distanceTo(e.containerPoint);
        if (d < dMin) { dMin = d; mejor = m; }
      }
      if (mejor) mejor.openPopup();
    });
  }

  function etiqueta(m, nombre, sap) {
    if (!TACTIL) m.bindTooltip(`<b>${esc(nombre || 'Cliente sin nombre')}</b> · SAP ${esc(sap)}`, { direction: 'top', offset: [0, -6], opacity: 0.95 });
  }

  // Botón "Mi ubicación" (GPS del equipo); otro toque lo apaga
  function botonUbicacion(mapa) {
    let vigilancia = null, punto = null, circulo = null, centrado = false, boton = null, avisoEl = null, t = null;
    const avisar = texto => { avisoEl.textContent = texto; avisoEl.hidden = false; clearTimeout(t); t = setTimeout(() => { avisoEl.hidden = true; }, 6000); };
    const estado = e => {
      boton.classList.toggle('activo', e === 'activo');
      boton.classList.toggle('buscando', e === 'buscando');
      boton.setAttribute('aria-pressed', e === 'apagado' ? 'false' : 'true');
      boton.title = e === 'apagado' ? 'Mostrar mi ubicación' : 'Dejar de mostrar mi ubicación';
    };
    const apagar = () => {
      if (vigilancia != null) navigator.geolocation.clearWatch(vigilancia);
      vigilancia = null; centrado = false;
      if (punto) { mapa.removeLayer(punto); mapa.removeLayer(circulo); punto = circulo = null; }
      estado('apagado');
    };
    const encontrada = pos => {
      const ll = [pos.coords.latitude, pos.coords.longitude], prec = Math.round(pos.coords.accuracy);
      if (!punto) {
        circulo = L.circle(ll, { radius: prec, color: '#1a73e8', weight: 1, fillColor: '#1a73e8', fillOpacity: 0.12, interactive: false }).addTo(mapa);
        punto = L.marker(ll, { keyboard: false, zIndexOffset: 2000, icon: L.divIcon({ className: 'yo-icono', html: '<span class="yo-punto"></span>', iconSize: [22, 22] }) }).addTo(mapa);
      }
      punto.setLatLng(ll); circulo.setLatLng(ll).setRadius(prec);
      estado('activo');
      if (!centrado) {
        centrado = true;
        mapa.setView(ll, Math.max(mapa.getZoom(), 16));
        if (prec > 500) avisar(`Ubicación aproximada (±${num(prec)} m): este equipo no tiene GPS o no tiene señal.`);
      }
    };
    const fallo = err => {
      apagar();
      avisar(err.code === 1 ? 'Sin permiso de ubicación: actívalo para esta página en tu navegador.'
           : err.code === 3 ? 'La ubicación tardó demasiado. Intenta de nuevo.' : 'No se pudo obtener tu ubicación.');
    };
    const Control = L.Control.extend({
      options: { position: 'topleft' },
      onAdd() {
        const caja = L.DomUtil.create('div', 'leaflet-bar ctl-ubicacion');
        boton = L.DomUtil.create('button', '', caja);
        boton.type = 'button';
        boton.innerHTML = `<span style="display:block;width:18px;height:18px">${svgIcono('gps')}</span>`;
        boton.setAttribute('aria-label', 'Mi ubicación');
        estado('apagado');
        L.DomEvent.disableClickPropagation(caja);
        L.DomEvent.on(boton, 'click', () => {
          if (vigilancia != null) return apagar();
          if (!('geolocation' in navigator) || !window.isSecureContext) return avisar('Este navegador no puede dar tu ubicación.');
          estado('buscando');
          vigilancia = navigator.geolocation.watchPosition(encontrada, fallo, { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 });
        });
        return caja;
      },
    });
    new Control().addTo(mapa);
    avisoEl = L.DomUtil.create('div', 'mapa-aviso', mapa.getContainer());
    avisoEl.setAttribute('role', 'status');
    avisoEl.hidden = true;
    mapa.on('unload', apagar);
  }

  function enlacesMapa(lat, lon) {
    if (lat == null) return '';
    return `<a class="pc-btn" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/dir/?api=1&destination=${+lat},${+lon}&travelmode=driving">Cómo llegar</a>
            <a class="pc-btn sec" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/search/?api=1&query=${+lat},${+lon}">Ver en Google Maps</a>`;
  }

  const fila = (k, v) => v == null || v === '' ? '' : `<dt>${esc(k)}</dt><dd>${v}</dd>`;
  // GEC del cliente (Oro, Plata o Bronce; CustomerTierCode de la Master Data): clientes[25] y
  // evaluados[18] (publicaciones anteriores no lo traen: no sale la fila)
  const GEC_CLASE = { Oro: 'oro', Plata: 'plata', Bronce: 'bronce' };
  const gecHtml = g => g ? `<span class="gec ${GEC_CLASE[g] || ''}">${esc(g)}</span>` : '';
  const gecDe = sap => { const c = porSapCliente[sap], e = (porSapEval[sap] || [])[0]; return (c && c[25]) || (e && e[18]) || ''; };

  const EPICA_PENDIENTE = '<span class="estado-epica pendiente">Pendiente</span>';
  function textoEpica(sap) {
    const e = D.epica[sap];
    if (!e) return EPICA_PENDIENTE;
    return `<span class="estado-epica">${dec1(e[1])}</span> · ${esc(fechaCorta(e[0]))}${e[2] ? '<span class="alerta">NoGeo</span>' : ''}${e[3] ? '<span class="alerta">Foto de foto</span>' : ''}`;
  }

  // Submétricas del reporte ICE completo (D.desglose_completo, Programas/full_ice.py) de la evaluación
  // (fecha) del cliente para la submétrica i: {metrica, valor, fecha, partes, valores} o null
  const CANAL_FULL = ['Traditional', 'OnPremise'];
  function subDe(ci, sap, fecha, i) {
    const S = D.desglose_completo && D.desglose_completo[CANAL_FULL[ci]];
    const cl = S && sap && S.clientes[sap];
    if (!cl || !fecha || cl[0] !== fecha) return null;
    const k = S.metricas.findIndex(m => m.i === i);
    if (k < 0 || !cl[1][k] || !cl[1][k][1].some(v => v != null)) return null;
    return { metrica: D.metricas[i] ? D.metricas[i].nombre : '', valor: cl[1][k][0], fecha, partes: S.metricas[k].partes, valores: cl[1][k][1] };
  }

  function perdidosDe(ci, mets) {
    const w = D.desglose.pesos[D.canales[ci]] || [];
    return mets.map((v, i) => v == null ? null : (w[i] != null ? w[i] : 0.01) * Math.max(0, 100 - v));
  }

  // Barras de las submétricas de una evaluación u = [fecha, canal, ICE, submétricas,
  // la que más quitó, puntos, formato con que se calificó, formato de la Master Data]:
  // «Enfriador 80% 36/45» (%, puntos que sumó / su total) y a la derecha los que perdió,
  // con los puntos oficiales de su formato (js/ice-checklist.js); en evaluaciones de
  // antes de esas reglas, solo el % y los puntos aproximados de los pesos estimados.
  // Cada barra es un botón que abre el checklist de esa submétrica (hojaChecklist).
  function metricasPopup(u, nombre, sap) {
    const [fecha, ci, , mets, peor, , fmt, fmtM] = u;
    const perd = perdidosDe(ci, mets), conPts = IceChecklist.conPuntos(fecha), noCuentan = [];
    const conSub = D.metricas.some((m, i) => mets[i] != null && subDe(ci, sap, fecha, i));
    const filas = D.metricas.map((m, i) => {
      const v = mets[i];
      if (v == null) return '';
      if (conPts && IceChecklist.noAplica(ci, fmt, i)) { noCuentan.push(m.nombre); return ''; }
      const inf = IceChecklist.info(ci, fmt, i, v, fecha);
      const p = inf ? inf.perdidos : perd[i];
      const datos = esc(JSON.stringify([ci, fmt || '', fmtM || '', i, v, fecha || '', nombre || '', sap || '']));
      return `<button type="button" class="pc-met${peor === i ? ' peor' : ''}" data-ck="${datos}" title="${esc(m.nombre)}: ver su checklist${subDe(ci, sap, fecha, i) ? ' o sus submétricas' : ''}"><span class="icono-metrica">${svgIcono(m.id)}</span>
        <span class="barra"><i style="width:${Math.min(100, v)}%"></i><em>${esc(inf ? CORTO_BARRA[m.id] || m.nombre : m.nombre)}</em><span class="pc-pts">${num(v, 0)}%${inf ? ` ${IceChecklist.pts(inf.ganados)}/${IceChecklist.pts(inf.total)}` : ''}</span></span>
        <b>${p > 0.05 ? '−' + (inf ? IceChecklist.pts(p) : num(p, 1)) : '0'}</b></button>`;
    }).join('');
    if (!filas) return '';
    return `<div class="pc-mets">${filas}</div>
      ${noCuentan.length ? `<p class="pc-ck-nota">${esc(noCuentan.join(' y '))}: no ${noCuentan.length > 1 ? 'cuentan' : 'cuenta'} para un cliente ${esc((IceChecklist.formato(ci, fmt).split(' · ')[1] || '').toLowerCase())}.</p>` : ''}
      ${IceChecklist.hay() || conSub ? `<p class="pc-ck-nota">${TACTIL ? 'Toca' : 'Haz clic en'} una barra para ver su checklist${conSub ? ' o sus submétricas (reporte ICE completo)' : ''}.${conPts ? '' : ' Esta evaluación es de antes de las reglas de hoy: el % es el del reporte y los puntos de la derecha son aproximados.'}</p>` : ''}`;
  }

  // ── Checklist de una submétrica: hoja que sube desde abajo ────────────
  const hojaChecklist = (function () {
    let raiz = null, origen = null, actual = null;
    // Con submétricas del reporte completo se elige qué ver; el título dice lo que se ve
    function ver(modo) {
      const m = actual.metrica;
      $('ckTitulo').textContent = !actual.sub || modo === 'ck' ? `Checklist · ${m}` : modo === 'sub' ? `Submétricas · ${m}` : m;
      $('ckCuerpo').innerHTML = IceChecklist.vista(actual, modo);
      $('ckCuerpo').scrollTop = 0;
    }
    function crear() {
      if (raiz) return;
      const estilo = document.createElement('style');
      estilo.textContent = IceChecklist.css;
      document.head.appendChild(estilo);
      raiz = document.createElement('div');
      raiz.className = 'ck-hoja';
      raiz.hidden = true;
      raiz.innerHTML = `<div class="ck-fondo" data-cerrar></div>
        <section class="ck-panel" role="dialog" aria-modal="true" aria-labelledby="ckTitulo" tabindex="-1">
          <header class="ck-barra"><div><p class="ck-cliente" id="ckCliente"></p><h3 id="ckTitulo">Checklist</h3></div>
            <button type="button" class="ck-cerrar" data-cerrar aria-label="Cerrar el checklist">×</button></header>
          <div class="ck-cuerpo" id="ckCuerpo"></div>
        </section>`;
      document.body.appendChild(raiz);
      raiz.addEventListener('click', e => {
        if (e.target.closest('[data-cerrar]')) return cerrar();
        const b = e.target.closest('[data-ver]');
        if (b && actual) ver(b.dataset.ver);
      });
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && !raiz.hidden) cerrar(); });
      IceChecklist.enlazar($('ckCuerpo'));
    }
    function abrir(datos, boton) {
      crear();
      const [ci, fmt, fmtM, i, pct, fecha, nombre, sap] = datos;
      const metrica = D.metricas[i] ? D.metricas[i].nombre : '';
      origen = boton;
      $('ckCliente').textContent = [nombre || 'Cliente sin nombre', sap ? `SAP ${sap}` : ''].filter(Boolean).join(' · ');
      actual = { ci, fmt, fmtMaster: fmtM, i, pct, fecha, metrica, sub: subDe(ci, sap, fecha, i) };
      ver('');
      raiz.hidden = false;
      document.body.classList.add('ck-abierto');
      raiz.querySelector('.ck-panel').focus();
    }
    function cerrar() {
      if (!raiz || raiz.hidden) return;
      raiz.hidden = true;
      document.body.classList.remove('ck-abierto');
      if (origen && document.contains(origen)) origen.focus();
      origen = null;
    }
    // Las fichas viven en popups de Leaflet, que no dejan subir el clic: se escucha en captura
    document.addEventListener('click', e => {
      const b = e.target.closest && e.target.closest('[data-ck]');
      if (!b || !D) return;
      let datos;
      try { datos = JSON.parse(b.getAttribute('data-ck')); } catch (err) { return; }
      e.preventDefault();
      abrir(datos, b);
    }, true);
    return { abrir, cerrar };
  })();

  // Última evaluación del cliente: [fecha, canal, ICE, submétricas, la que más quitó, puntos]
  const idPeor = u => u[4] == null ? 'ok' : D.metricas[u[4]].id;
  const nombrePeor = u => u[4] != null ? D.metricas[u[4]].nombre : u[3].some(v => v != null) ? 'Todo al 100%' : 'Sin desglose';
  const cortoPeor = u => u[4] != null ? CORTO[idPeor(u)] || D.metricas[u[4]].nombre : nombrePeor(u);
  const contar = (lista, clave) => lista.reduce((a, x) => { const k = clave(x); a[k] = (a[k] || 0) + 1; return a; }, {});

  // Leyenda de los símbolos de las submétricas ({id de la submétrica u 'ok': cuántos})
  function leyendaSimbolos(cuenta) {
    return D.metricas.map(m => cuenta[m.id] ? `<span><span class="ev-mini">${svgIcono(m.id)}</span>${esc(m.nombre)} <b>${num(cuenta[m.id])}</b></span>` : '').join('') +
      (cuenta.ok ? `<span><span class="ev-mini">${svgIcono('ok')}</span>Todo al 100% <b>${num(cuenta.ok)}</b></span>` : '');
  }

  // Última visita ICE de un cliente del universo [fecha, ICE]: la del mes si ya se evaluó
  // (clientes[10] y [11] son de antes del mes)
  function ultimaVisita(c) {
    const ev = porSapEval[c[0]];
    return ev ? [ev[0][5], ev[0][6]] : c[10] ? [c[10], c[11]] : null;
  }

  // extra: HTML debajo de los botones; destino: [lat, lon] de "Cómo llegar" si no son las del universo.
  // prox: [tipo, puntos, meses con ICE] del cliente en el próximo mes (D.proximo.clientes): la
  // ficha queda como se verá ese mes, que aún no empieza: su tipo y sus puntos de ese mes, sin
  // evaluar (ICE y ÉPICA pendientes) y la evaluación de este mes como su última visita
  function popupCliente(c, extra = '', destino = null, prox = null) {
    const [sap, nombre, lat, lon, prio, zi, ruta, zpv, , vant, ultima, ultimoIce, promHist, dir, semana, enSemana, conFecha, ult] = c;
    const evMes = porSapEval[sap] || [], evs = prox ? [] : evMes;
    const tipo = prox ? prox[0] : prio, mes = prox ? D.proximo.mes : D.mes, uv = prox ? ultimaVisita(c) : null;
    // La del mes si ya se evaluó (misma forma que la última evaluación)
    const u = evMes.length ? [evMes[0][5], evMes[0][4], evMes[0][6], evMes[0][7], evMes[0][8], evMes[0][9], evMes[0][16], evMes[0][17]] : ult;
    const cambio = prox && tipo !== prio ? ` · ${tipo < prio ? 'sube' : 'baja'} (en ${esc(D.mes)} es ${PRIO[prio].corto})` : prox ? ' · igual' : '';
    return `<div class="pc"><div class="pc-cab ${PRIO[tipo].clase}"><b>${esc(nombre || 'Cliente sin nombre')}</b>
        <span class="pc-sap">SAP <strong>${esc(sap)}</strong></span>
        <span>${PRIO[tipo].nombre}${prox ? ` en ${esc(mes)}${cambio}` : c[23] ? ` · P${c[23]} oficial` : ''} · ${evs.length ? `evaluado en ${esc(D.mes)}: ICE ${dec1(evs[0][6])}` : `sin evaluar en ${esc(mes)}`}</span></div>
      ${destino ? enlacesMapa(destino[0], destino[1]) : enlacesMapa(lat, lon)}${extra}
      <dl class="pc-cuerpo">${fila('GEC', gecHtml(gecDe(sap)))}${fila('Dirección', esc(dir))}${fila('Zona', esc(D.zonas[zi]))}${fila('Ruta', esc(ruta))}${fila('Frecuencia', esc(zpv))}
        ${prox ? fila(`Puntos para ${mes}`, `<b>${num(prox[1])}</b> <span class="muted">(${num(prox[2])} de ${num(D.prioridad.meses_ventana)} meses con ICE${prox[1] > prox[2] ? ` + 1 por ${esc(D.mes)}` : ''})</span>`)
          : fila('Puntos de prioridad', textoPuntos(c[21], c[22], vant, c[23]))}
        ${!prox && c[23] ? fila('Clasificación oficial ICE', `<span class="prio ${PRIO[c[23]].clase}">${PRIO[c[23]].corto}</span> <b>P${c[23]} oficial</b> <span class="muted">(reporte ICE completo)</span>`) : ''}
        ${prox ? fila('Última visita ICE', uv ? `${esc(fechaCorta(uv[0]))} · ${dec1(uv[1])}` : 'sin visitas')
          : fila('Última visita ICE', ultima ? `${esc(fechaCorta(ultima))} · ${dec1(ultimoIce)}` : 'sin visitas')}
        ${fila('Promedio ICE', dec1(promHist))}${semana ? fila('Semana del mes', `${num(semana)} <span class="muted">(${num(enSemana)} de ${plural(conFecha, 'visita')})</span>`) : ''}
        ${fila(`ÉPICA de ${mes}`, prox ? EPICA_PENDIENTE : textoEpica(sap))}
        ${u ? fila('Le faltó', `<b>${esc(nombrePeor(u))}</b> <span class="muted">(${evs.length ? `ICE de ${esc(D.mes)}` : `última evaluación, ${esc(fechaCorta(u[0]))}`})</span>`) : ''}</dl>
      ${u ? `${evs.length ? '' : `<p class="pc-sub">Última evaluación · ${esc(fechaCorta(u[0]))} · ICE ${dec1(u[2])} · ${esc(D.canales[u[1]])}</p>`}${metricasPopup(u, nombre, sap)}` : ''}</div>`;
  }

  function popupEvaluado(e) {
    const [sap, nombre, lat, lon, ci, fecha, score, , , , zi, prio, ubic] = e;
    const peor = e[8] != null ? D.metricas[e[8]].nombre : null;
    return `<div class="pc"><div class="pc-cab ${prio === 1 ? 'p1' : prio >= 3 ? 'p3' : ''}"><b>${esc(nombre || 'Cliente sin nombre')}</b>
        <span class="pc-sap">SAP <strong>${esc(sap)}</strong></span>
        <span>ICE <b style="display:inline;font-size:13px">${dec1(score)}</b> · ${esc(D.canales[ci])} · ${esc(fechaCorta(fecha))}</span></div>
      ${enlacesMapa(lat, lon)}
      <dl class="pc-cuerpo">${fila('Lo que más quita', peor ? `<b>${esc(peor)}</b>` : 'nada: todo al 100%')}${fila('Tipo', PRIO[prio].nombre)}${fila('GEC', gecHtml(e[18] || gecDe(sap)))}
        ${fila('Zona', esc(D.zonas[zi]))}${fila('Encuesta', ubic === 'Far' ? 'lejos del cliente (Far)' : ubic === 'Near' ? 'cerca del cliente' : '')}
        ${prio ? fila(`ÉPICA de ${D.mes}`, textoEpica(sap)) : ''}</dl>
      ${metricasPopup([fecha, ci, score, e[7], e[8], e[9], e[16], e[17]], nombre, sap)}</div>`;
  }

  function mapa() {
    const panel = $('p-mapa');
    if (mapaM) { setTimeout(() => mapaM.invalidateSize(), 50); return; }
    const P = D.resumen.prioridad, promU = D.resumen.promedio;
    const cuentaPeor = contar(D.evaluados, e => e[8] == null ? 'ok' : D.metricas[e[8]].id);
    const sinCoordEv = D.evaluados.filter(e => e[2] == null).length;
    const sinCoordU = D.clientes.filter(c => c[2] == null).length;
    const total = contar(D.clientes, c => c[4]), hechos = contar(D.clientes.filter(c => porSapEval[c[0]]), c => c[4]);
    const conEval = D.clientes.filter(c => c[17]).length;
    panel.innerHTML = `
      <div class="mapa-barra">
        <p class="mapa-resumen">Universo ICE de ${esc(D.unidad)}: <b>${num(D.clientes.length)}</b> clientes · <b>prioridad 1</b> ${num(P.p1)} · <b>prioridad 2</b> ${num(P.p2)} · <b>prioridad 3</b> ${num(P.p3)} · <b>no prioritarios</b> ${num(P.no_prioritario)}. Evaluados en ${esc(D.mes)}: <b>${num(D.evaluados.length)}</b>${sinCoordEv + sinCoordU ? ` (${num(sinCoordEv + sinCoordU)} sin coordenadas no aparecen en el mapa)` : ''}.</p>
        ${tiposCliente(false)}
        <div class="mapa-controles">
          <div class="chips">
            ${[1, 2, 3, 4].map(p => `<button type="button" class="chip on" aria-pressed="true" data-p="${p}"><span class="punto-prio p${p}" aria-hidden="true"></span>${PRIO[p].nombre} · ${num(hechos[p] || 0)}/${num(total[p] || 0)} evaluados</button>`).join('')}
            <button type="button" class="chip" aria-pressed="false" id="mapaPendientes">Solo sin ICE en ${esc(D.mes)}</button>
          </div>
          <div class="campo-busca"><input type="search" id="buscaMapa" placeholder="Buscar SAP o cliente" aria-label="Buscar SAP o cliente" autocomplete="off"><ul id="buscaMapaRes" class="busca-res" hidden></ul></div>
        </div>
        <div class="chips" role="group" aria-label="Símbolos en el mapa">
          <button type="button" class="chip grande" aria-pressed="false" data-modo="evaluados"><span class="icono-metrica" aria-hidden="true">${svgIcono('ok')}</span>Evaluados en ${esc(D.mes)}: lo que más les quita</button>
          <button type="button" class="chip grande" aria-pressed="false" data-modo="falto"><span class="icono-metrica" aria-hidden="true">${svgIcono('lista')}</span>Lo que les faltó en su última evaluación (${num(conEval)})</button>
        </div>
        <div class="leyenda-metricas" id="leyendaEval" hidden>
          <span>Símbolo = submétrica que más puntos le quita a cada cliente evaluado:</span>
          ${leyendaSimbolos(cuentaPeor)}
          <span><span class="ev-mini bajo">${svgIcono('ok')}</span>Fondo rojo: ICE debajo del promedio de la unidad (${dec1(promU)})</span>
        </div>
        <div class="leyenda-metricas" id="leyendaFalto" hidden></div>
        <p class="mapa-ayuda">${TACTIL ? 'Toca' : 'Haz clic en'} un cliente para ver su ficha, su ÉPICA del mes, lo que le faltó en su última evaluación y cómo llegar. <span class="visto-mini" aria-hidden="true">${svgIcono('ok')}</span> = ya evaluado en ${esc(D.mes)}.</p>
      </div>
      <div id="mapaIce" class="mapa"></div>`;

    mapaM = L.map('mapaIce', { preferCanvas: true });
    capaBase(mapaM);
    botonUbicacion(mapaM);
    const rend = L.canvas({ padding: 0.4, tolerance: TACTIL ? 8 : 4 });
    const capa = L.layerGroup().addTo(mapaM);
    // modo: null = solo prioridad, 'evaluados' = capa de los evaluados del mes, 'falto' = lo que les faltó
    const estado = { prios: new Set([1, 2, 3, 4]), pendientes: false, modo: null };
    const marcadores = [], marcadorDe = {}, indice = [], limites = [];
    const marcaDiv = (html, tam, z) => ({ keyboard: false, zIndexOffset: z, riseOnHover: true,
      icon: L.divIcon({ className: 'ev-icono', html, iconSize: [tam, tam], iconAnchor: [tam / 2, tam / 2], popupAnchor: [0, -tam / 2] }) });
    const pintar = () => {
      capa.clearLayers();
      marcadores.length = 0;
      for (const k of Object.keys(marcadorDe)) delete marcadorDe[k];
      const falto = estado.modo === 'falto', lista = [];
      // No prioritarios abajo y prioridad 1 encima
      for (const c of [...D.clientes].sort((a, b) => b[4] - a[4])) {
        const [sap, nombre, lat, lon, prio, , , , , , , , , , , , , ult] = c;
        const hecho = !!porSapEval[sap];
        if (lat == null || !estado.prios.has(prio) || (estado.pendientes && hecho)) continue;
        const s = PRIO[prio], z = (5 - prio) * 100;
        let m;
        if (falto && ult) {
          lista.push(c);
          m = L.marker([lat, lon], marcaDiv(`<span class="falta-marca p${prio}">${svgIcono(idPeor(ult))}${hecho ? `<i>${svgIcono('ok')}</i>` : ''}</span>`, 26, z));
          if (!TACTIL) m.bindTooltip(`<b>${esc(nombre || 'Cliente sin nombre')}</b> · le faltó: ${esc(nombrePeor(ult))}${hecho ? ` · ya evaluado en ${esc(D.mes)}` : ''}`, { direction: 'top', offset: [0, -12], opacity: 0.95 });
        } else {
          m = hecho ? L.marker([lat, lon], marcaDiv(`<span class="visto-marca p${prio}">${svgIcono('ok')}</span>`, 18, z))
            : L.circleMarker([lat, lon], { renderer: rend, radius: s.radio, color: s.borde, weight: s.grosor, fillColor: s.relleno, fillOpacity: 1 });
          etiqueta(m, nombre, sap);
        }
        m.bindPopup(() => popupCliente(c), { maxWidth: 320 }).addTo(capa);
        marcadores.push(m);
        marcadorDe[sap] = m;
      }
      if (falto) {
        const pend = lista.filter(c => !porSapEval[c[0]]).length;
        $('leyendaFalto').innerHTML = `<p class="leyenda-texto">Símbolo = submétrica que más puntos le quitó a cada cliente en su última evaluación ICE (solo clientes que alguna vez se han evaluado; color = tipo de cliente). <b>${num(lista.length)}</b> en el mapa${lista.length > pend ? `, <b>${num(pend)}</b> aún sin ICE en ${esc(D.mes)}; <span class="visto-mini" aria-hidden="true">${svgIcono('ok')}</span> = ya evaluado (su evaluación de ${esc(D.mes)})` : `, todos aún sin ICE en ${esc(D.mes)}`}:</p>${leyendaSimbolos(contar(lista, c => idPeor(c[17])))}`;
      }
    };
    pintar();
    for (const c of D.clientes) {
      if (c[2] == null) continue;
      indice.push({ sap: c[0], nombre: c[1], lat: c[2], lon: c[3], get m() { return marcadorDe[c[0]]; }, popup: () => popupCliente(c) });
      limites.push([c[2], c[3]]);
    }
    const capaEval = L.layerGroup();
    for (const e of D.evaluados) {
      const [sap, nombre, lat, lon, , , score] = e;
      if (lat == null) continue;
      const id = e[8] == null ? 'ok' : D.metricas[e[8]].id;
      const bajo = promU != null && score != null && score < promU;
      const m = L.marker([lat, lon], marcaDiv(`<span class="ev-marca${bajo ? ' bajo' : ''}">${svgIcono(id)}</span>`, 26, 500))
        .bindPopup(() => popupEvaluado(e), { maxWidth: 320 });
      if (!TACTIL) m.bindTooltip(`<b>${esc(nombre)}</b> · ICE ${dec1(score)}`, { direction: 'top', offset: [0, -12], opacity: 0.95 });
      m.addTo(capaEval);
      indice.push({ sap, nombre, m, lat, lon, ev: true, popup: () => popupEvaluado(e) });
      limites.push([lat, lon]);
    }
    if (limites.length) mapaM.fitBounds(limitesRobustos(limites).pad(0.04));
    else mapaM.setView([19.38, -99.14], 11);
    toqueCercano(mapaM, marcadores);

    panel.querySelectorAll('.chip[data-p]').forEach(b => b.addEventListener('click', () => {
      const on = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', on);
      b.classList.toggle('on', on);
      if (on) estado.prios.add(+b.dataset.p); else estado.prios.delete(+b.dataset.p);
      pintar();
    }));
    $('mapaPendientes').addEventListener('click', e => {
      estado.pendientes = e.currentTarget.getAttribute('aria-pressed') !== 'true';
      e.currentTarget.setAttribute('aria-pressed', estado.pendientes);
      e.currentTarget.classList.toggle('on', estado.pendientes);
      pintar();
    });
    // Los dos botones de símbolos se excluyen: con los dos habría dos marcas por cliente evaluado
    const botonesModo = [...panel.querySelectorAll('[data-modo]')];
    const ponerModo = modo => {
      const cambiaFalto = (estado.modo === 'falto') !== (modo === 'falto');
      estado.modo = modo;
      botonesModo.forEach(x => x.setAttribute('aria-pressed', x.dataset.modo === modo));
      $('leyendaEval').hidden = modo !== 'evaluados';
      $('leyendaFalto').hidden = modo !== 'falto';
      if (modo === 'evaluados') capaEval.addTo(mapaM); else mapaM.removeLayer(capaEval);
      if (cambiaFalto) pintar();
      setTimeout(() => mapaM.invalidateSize(), 50);
    };
    botonesModo.forEach(b => b.addEventListener('click', () => ponerModo(estado.modo === b.dataset.modo ? null : b.dataset.modo)));
    buscador($('buscaMapa'), $('buscaMapaRes'), indice, mapaM, x => {
      if (x.ev && estado.modo !== 'evaluados') ponerModo('evaluados');
    });
  }

  // Si el cliente buscado está oculto por los filtros, su ficha se abre sola en el mapa
  function buscador(input, lista, indice, mapa, antes) {
    const cerrar = () => { lista.hidden = true; lista.innerHTML = ''; };
    input.addEventListener('input', () => {
      const q = normalizar(input.value);
      if (q.length < 3) return cerrar();
      const vistos = new Set();
      const res = indice.filter(x => (x.sap.startsWith(q) || normalizar(x.nombre).includes(q)) && !vistos.has(x.sap + (x.ev ? 'e' : '')) && vistos.add(x.sap + (x.ev ? 'e' : ''))).slice(0, 8);
      lista.innerHTML = res.length ? res.map((x, i) => `<li><button type="button" data-i="${i}"><b>${esc(x.sap)}</b> ${esc(x.nombre)}${x.ev ? ' · evaluado' : ''}</button></li>`).join('')
        : '<li class="muted">Sin coincidencias</li>';
      lista.hidden = false;
      lista.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
        const x = res[+b.dataset.i];
        cerrar(); input.value = x.sap;
        if (antes) antes(x);
        mapa.setView([x.lat, x.lon], 17);
        setTimeout(() => {
          const m = x.m;
          if (m && mapa.hasLayer(m)) m.openPopup();
          else if (x.popup) L.popup({ maxWidth: 320 }).setLatLng([x.lat, x.lon]).setContent(x.popup()).openOn(mapa);
        }, 300);
      }));
    });
    input.addEventListener('keydown', e => { if (e.key === 'Escape') cerrar(); });
    document.addEventListener('click', e => { if (!lista.contains(e.target) && e.target !== input) cerrar(); });
  }

  // ── Polígonos ─────────────────────────────────────────────────────────
  // Tres tipos de polígonos, cada uno con su KMZ. Cuando la publicación trae
  // las manzanas de OpenStreetMap sus límites corren por las calles
  // (Programas/poligonos_calles.py); si no, salen las curvas de densidad.
  //   · ice: zonas donde se concentran los clientes evaluados en ICE (regiones
  //     de mayor densidad de probabilidad de las evaluaciones, kernel gaussiano
  //     adaptativo, ver Programas/poligonos_ice.py) de los últimos meses o de
  //     todo el histórico del universo ICE.
  //   · jefaturas: el terreno de la unidad dividido en jefaturas, según los
  //     clientes de la Master Data y su jefatura (JefaturasFrecuencia).
  //   · restan: zonas que más le restan a la unidad: la misma densidad, pero
  //     cada evaluación pesa los puntos que quedó debajo del promedio de la
  //     unidad en su canal. Al abrir una zona se ven las rutas que la cruzan.
  // En ice y restan cada nivel es la superficie más chica que reúne ese % del
  // peso, así que se enciman (el 50 % queda dentro del 75 % y este del 90 %);
  // se dibujan del más amplio al más chico para que el toque caiga en el de
  // encima.
  const TIPOS_POL = {
    ice: { nombre: 'Concentración ICE', color: ROJO, linea: { 50: '#C40000', 75: ROJO, 90: ROJO },
           niveles: { 50: 'Núcleo', 75: 'Zona alta', 90: 'Zona amplia' } },
    jefaturas: { nombre: 'Jefaturas' },
    restan: { nombre: 'Zonas que más restan', color: NEGRO, linea: { 50: NEGRO, 75: NEGRO, 90: GRIS_OSC },
              niveles: { 50: 'Foco', 75: 'Zona de pérdida', 90: 'Zona amplia' } },
    // Dónde quita más puntos cada submétrica (enfriador, bono...): la misma densidad, cada
    // evaluación pesa los puntos que le quitó esa submétrica. El color es el de la submétrica
    submetricas: { nombre: 'Pérdida por submétrica', niveles: { 50: 'Foco', 75: 'Zona de pérdida', 90: 'Zona amplia' } },
  };
  // Un color por submétrica (sin el rojo, que es la concentración ICE); también en el administrador
  const COLOR_METRICA = { enfriador: '#2F5BD0', portafolio: '#9B30C9', precio: '#B88A00', activacion: '#E87D0D',
                          plataformas: '#0F8F8F', sovi: '#4E9A2A', local: '#8B5A3C', bono: '#D6408E' };
  const colorMetrica = i => COLOR_METRICA[D.metricas[i].id] || NEGRO;
  // Estilo de una submétrica como el de TIPOS_POL
  const tipoMetrica = i => ({ ...TIPOS_POL.submetricas, color: colorMetrica(i), linea: { 50: colorMetrica(i), 75: colorMetrica(i), 90: colorMetrica(i) } });
  // Muestra de relleno de un nivel con el color dado
  const muestraPol = (color, a) => { const [r, g, b] = [1, 3, 5].map(k => parseInt(color.slice(k, k + 2), 16)); return `background:rgba(${r},${g},${b},${a});border-color:${color}`; };
  const RELLENO_POL = { 50: 0.42, 75: 0.24, 90: 0.12 }, GROSOR_POL = { 50: 2, 75: 1.5, 90: 1.2 };
  // Colores de las jefaturas (los mapas de límites usan un color por zona)
  const COLORES_JEF = ['#E8B500', '#111111', '#2F5BD0', '#9B30C9', '#4E9A2A', '#F40000', '#8B5A3C', '#0FA3A3',
                       '#E87D0D', '#D6408E'];
  const colorJef = k => COLORES_JEF[k % COLORES_JEF.length];
  const diaMes = iso => { const { m, d } = partes(iso); return `${d} de ${MESES[m - 1]}`; };
  const periodoPol = M => !M.desde || !M.hasta ? 'sin evaluaciones'
    : `del ${diaMes(M.desde)}${M.desde.slice(0, 4) !== M.hasta.slice(0, 4) ? ` de ${M.desde.slice(0, 4)}` : ''} al ${fechaLarga(M.hasta)}`;
  const partePct = (n, total) => total ? `${num(n / total * 100, 0)} %` : '—';
  const nombreModoPol = modo => modo === 'historico' ? 'Todo el histórico ICE' : `Últimos ${D.poligonos.meses} meses`;

  // Punto dentro de un anillo [[lat, lon]] (regla par-impar)
  function dentroAnillo(a, lat, lon) {
    let dentro = false;
    for (let i = 0, j = a.length - 1; i < a.length; j = i++) {
      const [yi, xi] = a[i], [yj, xj] = a[j];
      if ((yi > lat) !== (yj > lat) && lon < xi + (lat - yi) * (xj - xi) / (yj - yi)) dentro = !dentro;
    }
    return dentro;
  }

  // Un polígono [exterior, huecos...] con su caja
  function conCaja(anillos) {
    const la = anillos[0].map(c => c[0]), lo = anillos[0].map(c => c[1]);
    return { anillos, s: Math.min(...la), n: Math.max(...la), o: Math.min(...lo), e: Math.max(...lo) };
  }
  const enCaja = (q, lat, lon) => lat >= q.s && lat <= q.n && lon >= q.o && lon <= q.e
    && dentroAnillo(q.anillos[0], lat, lon) && !q.anillos.slice(1).some(h => dentroAnillo(h, lat, lon));

  // Polígonos de cada nivel con su caja, del 50 % al 90 %
  function cajasPoligonos(R) {
    return [...R.niveles].sort((a, b) => a.p - b.p).map(n => ({ p: n.p, poligonos: n.poligonos.map(q => conCaja(q.anillos)) }));
  }

  // Nivel más chico (50, 75 o 90) cuya zona contiene al punto, o null
  function nivelDe(cajas, lat, lon) {
    for (const { p, poligonos } of cajas) {
      for (const q of poligonos) if (enCaja(q, lat, lon)) return p;
    }
    return null;
  }

  // Rutas con clientes dentro de unos polígonos ([[exterior, huecos...]]), con
  // los días en que los visitan: [{i, codigo, jefatura, dentro, total, dias}]
  function rutasQueCruzan(poligonos) {
    const S = D.rutas_semana;
    if (!S) return [];
    const cajas = poligonos.map(conCaja), salida = [];
    S.rutas.forEach((r, i) => {
      const idx = new Set();
      r.puntos.forEach(([lat, lon], k) => { if (cajas.some(q => enCaja(q, lat, lon))) idx.add(k); });
      if (!idx.size) return;
      const dias = [];
      let jefatura = '';
      for (const d of S.dias) {
        const f = d.rutas.find(x => x[0] === i);
        if (!f) continue;
        jefatura = jefatura || f[1];
        if (f[2].some(k => idx.has(k))) dias.push(d.letra);
      }
      salida.push({ i, codigo: r.codigo, jefatura, dentro: idx.size, total: r.puntos.length, dias });
    });
    return salida.sort((a, b) => b.dentro - a.dentro || a.codigo.localeCompare(b.codigo));
  }

  function htmlRutasCruzan(poligonos) {
    if (!D.rutas_semana) return '';
    const rs = rutasQueCruzan(poligonos);
    if (!rs.length) return '<p class="pc-nota">Ninguna ruta tiene clientes aquí.</p>';
    return `<div class="pc-rutas"><p class="pc-rutas-tit">Rutas que cruzan aquí · ${num(rs.length)}</p>
      <ul>${rs.map(r => `<li><span class="ruta-sw" style="background:${colorRuta(r.i)}" aria-hidden="true"></span><b>${esc(r.codigo)}</b>
        <span>${plural(r.dentro, 'cliente')} aquí de ${num(r.total)}${r.jefatura ? ` · ${esc(r.jefatura)}` : ''}</span><span class="pc-dias" title="Días en que visita a esos clientes">${esc(r.dias.join(' '))}</span></li>`).join('')}</ul>
      <p class="pc-nota">Clientes activos de cada ruta (Master Data) dentro de la zona y días en que los visita (L M R J V S).</p></div>`;
  }

  // Ruta sobre los polígonos: x = {codigo, jefatura, n, cuenta: {50, 75, 90}}
  function popupRutaPol(x, dia, nombres) {
    const pct = c => `${partePct(c, x.n)} <span class="muted">(${num(c)})</span>`;
    return `<div class="pc"><div class="pc-cab"><b>Ruta ${esc(x.codigo)}</b>
        <span>${esc(dia)} · ${esc(x.jefatura || 'Sin jefatura')} · ${plural(x.n, 'cliente')}</span></div>
      ${nombres ? `<dl class="pc-cuerpo">${[50, 75, 90].map(p => fila(`En ${nombres[p].toLowerCase()}`, pct(x.cuenta[p]))).join('')}</dl>
      <p class="pc-nota">De sus clientes de ese día; cada zona incluye a las más chicas.</p>` : ''}</div>`;
  }

  function popupPoligono(tipo, p, k, q, R, M) {
    const T = TIPOS_POL[tipo], nombre = `${T.niveles[p]} ${k + 1}`;
    const huecos = q.anillos.length > 1 ? fila('Huecos', `${num(q.anillos.length - 1)} <span class="muted">(áreas fuera de la zona)</span>`) : '';
    if (tipo === 'submetricas') {
      const m = D.metricas[M.i], c = colorMetrica(M.i);
      return `<div class="pc"><div class="pc-cab" style="background:${c};color:${Graficas.tintaSobre(c)}"><b>${esc(nombre)} · ${esc(m.nombre)}</b>
          <span>Nivel ${p} %: las zonas que juntan el ${p} % de los puntos que quitó ${esc(m.nombre.toLowerCase())}</span></div>
        <dl class="pc-cuerpo">${fila(`Puntos de ICE que quitó aquí`, `<b>${num(q.puntos, 1)}</b> <span class="muted">(${partePct(q.puntos, M.total)} de la unidad)</span>`)}
          ${fila('Quita por evaluación', `<b>${num(q.perdido, 2)}</b> <span class="muted">(unidad ${num(M.perdido, 2)})</span>`)}
          ${fila(`Cumplimiento de ${esc(m.nombre.toLowerCase())}`, `${num(q.cumplimiento, 1)} % <span class="muted">(unidad ${num(M.cumplimiento, 1)} %)</span>`)}
          ${fila('Evaluaciones', `${num(q.evaluaciones)} <span class="muted">(${plural(q.clientes, 'cliente')})</span>`)}
          ${fila('Superficie', `${num(q.area_km2, 2)} km²`)}${huecos}</dl>
        ${htmlRutasCruzan([q.anillos])}</div>`;
    }
    if (tipo === 'restan') {
      const peor = (q.peor || []).map(([i, pts]) => `${esc(D.metricas[i].nombre)} <b>−${num(pts, 1)}</b>`).join(' · ');
      return `<div class="pc"><div class="pc-cab"><b>${esc(nombre)}</b>
          <span>Nivel ${p} %: las zonas que juntan el ${p} % de los puntos por debajo del promedio de la unidad</span></div>
        <dl class="pc-cuerpo">${fila('ICE promedio aquí', `<b>${num(q.ice, 1)}</b> <span class="muted">(unidad ${num(M.promedio_total, 1)})</span>`)}
          ${q.impacto != null && q.impacto > 0 ? fila('Le resta a la unidad', `<b>${num(q.impacto, 2)}</b> puntos de promedio`) : ''}
          ${fila('Evaluaciones', `${num(q.evaluaciones)} <span class="muted">(${plural(q.clientes, 'cliente')})</span>`)}
          ${fila('Puntos debajo del promedio', `${num(q.puntos)} <span class="muted">(${partePct(q.puntos, R.puntos)} del total)</span>`)}
          ${peor ? fila('Lo que más quita aquí', peor) : ''}
          ${fila('Superficie', `${num(q.area_km2, 2)} km²`)}${huecos}</dl>
        ${htmlRutasCruzan([q.anillos])}</div>`;
    }
    return `<div class="pc"><div class="pc-cab${p === 50 ? ' p1' : ''}"><b>${esc(nombre)}</b>
        <span>Nivel ${p} %: las zonas más densas, que juntas reúnen el ${p} % de la densidad de las evaluaciones</span></div>
      <dl class="pc-cuerpo">${fila('Evaluaciones', `${num(q.evaluaciones)} <span class="muted">(${partePct(q.evaluaciones, R.evaluaciones)} del periodo)</span>`)}
        ${fila('Clientes', num(q.clientes))}${fila('Superficie', `${num(q.area_km2, 2)} km²`)}${huecos}</dl>
      ${htmlRutasCruzan([q.anillos])}</div>`;
  }

  function popupJefatura(j, color) {
    const z = D.por_zona.find(x => x.zona === j.jefatura);
    return `<div class="pc"><div class="pc-cab" style="background:${color};color:${Graficas.tintaSobre(color)}"><b>Jefatura ${esc(j.jefatura)}</b>
        <span>${plural(j.clientes, 'cliente activo', 'clientes activos')} · ${plural(j.rutas, 'ruta')} · ${num(j.area_km2, 1)} km²</span></div>
      <dl class="pc-cuerpo">${fila('Clientes dentro del polígono', `${partePct(j.dentro, j.clientes)} <span class="muted">(${num(j.dentro)} de ${num(j.clientes)})</span>`)}
        ${z ? fila(`ICE de ${D.mes}`, z.promedio == null ? 'sin evaluaciones' : `<b>${num(z.promedio, 1)}</b> <span class="muted">(${plural(z.n, 'evaluación', 'evaluaciones')})</span>`) : ''}
        ${z ? fila('Universo ICE', `${num(z.universo)} clientes · P1 ${num(z.p1_eval)}/${num(z.p1)} evaluados`) : ''}
        ${j.anillos.length > 1 ? fila('Partes', `${num(j.anillos.length)} <span class="muted">(la jefatura tiene zonas separadas)</span>`) : ''}</dl>
      ${htmlRutasCruzan(j.anillos)}</div>`;
  }

  // Datos de los clientes de los puntos (Programas/publica_ice.py, _clientes_poligonos)
  const datosPuntos = () => (D.poligonos && D.poligonos.clientes) || {};
  const nombrePunto = sap => {
    const c = porSapCliente[sap], f = (datosPuntos().fuera || {})[sap];
    return (c ? c[1] : f && f[0]) || 'Cliente sin nombre';
  };

  // Calificaciones ICE del cliente de un punto. En gris, las que quedan fuera del
  // periodo que se ve; en "zonas que más restan", en rojo las debajo del promedio
  function htmlCalificaciones(pt, tipo, M) {
    const restan = tipo === 'restan', lista = (datosPuntos().calificaciones || {})[pt[3]] || [];
    const resumen = restan
      ? `${esc(periodoPol(M))}: ICE promedio <b>${num(pt[5], 1)}</b> en ${plural(pt[4], 'evaluación', 'evaluaciones')} · <b>${num(pt[2], 1)}</b> puntos debajo del promedio de la unidad`
      : tipo === 'submetricas'
        ? `${esc(periodoPol(M))}: ${esc(D.metricas[M.i].nombre)} le quitó <b>${num(pt[2], 1)}</b> puntos de ICE en ${plural(pt[4], 'evaluación', 'evaluaciones')}`
        : `${esc(periodoPol(M))}: <b>${plural(pt[2], 'evaluación', 'evaluaciones')}</b>`;
    const filas = lista.map(([f, ci, v]) => {
      const canal = D.canales[ci], ref = restan ? M.promedio[canal] : null;
      const bajo = v != null && ref != null && v < ref;
      return `<tr${M.desde && f < M.desde ? ' class="fuera"' : ''}><td>${f ? `${esc(fechaCorta(f))} ${partes(f).a}` : '—'}</td><td>${esc(canal)}</td><td class="${bajo ? 'bajo' : ''}">${dec1(v)}</td></tr>`;
    }).join('');
    return `<div class="pc-cal"><p class="pc-rutas-tit">Calificaciones ICE${lista.length ? ` · ${num(lista.length)}` : ''}</p>
      <p class="pc-cal-res">${resumen}</p>
      ${filas ? `<table class="pc-cal-tabla"><thead><tr><th>Fecha</th><th>Canal</th><th>ICE</th></tr></thead><tbody>${filas}</tbody></table>` : ''}</div>`;
  }

  // Ficha de un punto de cliente: pt = [lat, lon, peso, sap, ...]
  function popupPuntoPol(pt, tipo, M) {
    const [lat, lon, , sap] = pt, c = porSapCliente[sap], cal = htmlCalificaciones(pt, tipo, M);
    if (c) return popupCliente(c, cal, [lat, lon]);
    const [, ruta, jefatura, dir, u] = (datosPuntos().fuera || {})[sap] || [];
    return `<div class="pc"><div class="pc-cab p3"><b>${esc(nombrePunto(sap))}</b>
        <span class="pc-sap">SAP <strong>${esc(sap)}</strong></span>
        <span>Fuera del universo ICE de ${esc(D.unidad)}</span></div>
      ${enlacesMapa(lat, lon)}${cal}
      <dl class="pc-cuerpo">${fila('GEC', gecHtml(gecDe(sap)))}${fila('Dirección', esc(dir || ''))}${fila('Jefatura', esc(jefatura || ''))}${fila('Ruta', esc(ruta || ''))}
        ${u ? fila('Le faltó', `<b>${esc(nombrePeor(u))}</b> <span class="muted">(última evaluación, ${esc(fechaCorta(u[0]))})</span>`) : ''}</dl>
      ${u ? metricasPopup(u, nombrePunto(sap), sap) : ''}</div>`;
  }

  function poligonos() {
    const panel = $('p-poligonos');
    if (mapaP) { setTimeout(() => mapaP.invalidateSize(), 50); return; }
    const PG = D.poligonos;
    if (!PG) {
      panel.innerHTML = '<div class="mapa-barra"><p class="mapa-resumen">Los polígonos aparecen a partir de la siguiente publicación del sitio.</p></div>';
      return;
    }
    const JEF = PG.jefaturas || [];
    // Pérdida por submétrica (publicaciones desde el 22-nov): la que más quita va primero
    const SM = PG.submetricas && PG.submetricas.metricas && PG.submetricas.metricas.length ? PG.submetricas : null;
    const hay = { ice: true, jefaturas: JEF.length > 0, restan: !!PG.restan, submetricas: !!SM };
    const cuadrado = !!((PG.recientes.resultado || {}).calles);
    const falta = { jefaturas: 'Las jefaturas se trazan con las calles de OpenStreetMap; aparecen en la siguiente publicación en que se puedan bajar.',
                    restan: 'Aparece a partir de la siguiente publicación del sitio.',
                    submetricas: 'Aparece a partir de la siguiente publicación del sitio.' };
    const mayorPerdida = SM ? SM.metricas.reduce((a, m) => m.total > a.total ? m : a).i : null;
    panel.innerHTML = `
      <div class="mapa-barra">
        <div class="mapa-controles">
          <div class="segmento" id="poliTipo" role="group" aria-label="Tipo de polígonos">
            ${Object.entries(TIPOS_POL).map(([t, T]) => `<button type="button" data-tipo="${t}" aria-pressed="${t === 'ice'}"${hay[t] ? '' : ` disabled title="${esc(falta[t])}"`}>${esc(T.nombre)}</button>`).join('')}
          </div>
          <div class="segmento" id="poliPeriodo" role="group" aria-label="Evaluaciones de los polígonos">
            <button type="button" data-modo="recientes" aria-pressed="true">${esc(nombreModoPol('recientes'))}</button>
            <button type="button" data-modo="historico" aria-pressed="false">${esc(nombreModoPol('historico'))}</button>
          </div>
        </div>
        <div class="chips poli-metricas" id="poliMetrica" role="group" aria-label="Submétrica" hidden>
          <span class="poli-rutas-tit">Submétrica:</span>
          ${SM ? [...SM.metricas].sort((a, b) => b.total - a.total).map(m => `<button type="button" class="chip" data-metrica="${m.i}" aria-pressed="${m.i === mayorPerdida}">
            <span class="icono-metrica" style="background:${colorMetrica(m.i)}" aria-hidden="true">${svgIcono(D.metricas[m.i].id)}</span>${esc(D.metricas[m.i].nombre)} · −${num(m.total, 0)} pts</button>`).join('') : ''}
        </div>
        <div class="poli-descargas" id="poliDescargas" role="group" aria-label="Descargas en KMZ">
          <span class="poli-rutas-tit">Descargar KMZ:</span>
          <button type="button" class="ice-btn rojo" data-kmz="ice">${svgIcono('descarga')}Concentración ICE</button>
          <button type="button" class="ice-btn" data-kmz="jefaturas"${hay.jefaturas ? '' : ' disabled'}>${svgIcono('descarga')}Jefaturas</button>
          <button type="button" class="ice-btn sec" data-kmz="restan"${hay.restan ? '' : ' disabled'}>${svgIcono('descarga')}Zonas que más restan</button>
          <button type="button" class="ice-btn sec" data-kmz="submetricas"${hay.submetricas ? '' : ' disabled'}>${svgIcono('descarga')}Pérdida por submétrica</button>
        </div>
        <p class="mapa-resumen" id="poliResumen"></p>
        <div class="chips" id="poliNiveles" role="group" aria-label="Zonas en el mapa"></div>
        <div class="chips poli-rutas" id="poliRutas" role="group" aria-label="Rutas del día de la semana"></div>
        <p class="mapa-ayuda" id="poliAyuda"></p>
        <p class="mapa-ayuda" id="kmzEstado" role="status" aria-live="polite"></p>
      </div>
      <div class="rutas-cuerpo">
        <div id="mapaPoli" class="mapa"></div>
        <aside class="rutas-lista" aria-label="Zonas y rutas"><ul id="listaPoli"></ul></aside>
      </div>`;

    mapaP = L.map('mapaPoli');
    capaBase(mapaP);
    botonUbicacion(mapaP);
    const capaPol = L.layerGroup().addTo(mapaP), capaPts = L.layerGroup(), capaNombres = L.layerGroup().addTo(mapaP);
    // Rutas y puntos de clientes en un solo lienzo, encima de los polígonos
    // (los puntos se agregan después y quedan sobre las rutas); etiquetas al acercar
    mapaP.createPane('rutasPoli').style.zIndex = 450;
    const rendRutas = L.canvas({ pane: 'rutasPoli', padding: 0.4, tolerance: TACTIL ? 10 : 5 });
    const capaRutas = L.layerGroup().addTo(mapaP), capaEtiq = L.layerGroup();
    const S = D.rutas_semana;
    // dia = índice en S.dias (null = sin rutas); jefs = jefaturas encendidas
    const estado = { tipo: 'ice', modo: 'recientes', niveles: new Set([50, 75, 90]), jefs: new Set(JEF.map((_, k) => k)),
                     puntos: false, dia: null, metrica: mayorPerdida };
    let capas = {}, lineas = {}, resaltada = null, encuadrado = false;
    const calles = cuadrado ? 'Los límites corren por las calles: cada zona es la unión de las manzanas (calles de OpenStreetMap) que cubre. ' : '';
    const AYUDA = {
      ice: `Cada zona sombreada es la superficie más chica que reúne el 50, 75 o 90 % de la densidad de probabilidad de las evaluaciones ICE (kernel gaussiano adaptativo: más fino donde hay muchos clientes evaluados y más amplio donde hay pocos; cada cliente pesa las veces que se evaluó). ${calles}Las zonas se enciman: el núcleo está dentro de la zona alta y esta dentro de la amplia. ${TACTIL ? 'Toca' : 'Haz clic en'} una zona para ver cuántas evaluaciones y clientes reúne y qué rutas la cruzan. Con <b>Clientes evaluados</b> encendido, ${TACTIL ? 'toca' : 'haz clic en'} un punto para ver sus calificaciones ICE, cómo llegar y sus datos.`,
      jefaturas: `Cada polígono encierra a los clientes activos de una jefatura (Master Data y JefaturasFrecuencia). Cada manzana es de la jefatura con más clientes dentro y los límites se emparejan por las calles (calles de OpenStreetMap), así que algún cliente puede quedar del otro lado: cada jefatura dice qué parte de sus clientes quedó dentro. ${TACTIL ? 'Toca' : 'Haz clic en'} una jefatura para ver sus clientes, su ICE del mes y sus rutas.`,
      restan: `Zonas donde se juntan los puntos que las evaluaciones ICE quedaron por debajo del promedio de la unidad en su canal: ahí es donde más baja la calificación de la unidad (una evaluación arriba del promedio no pesa). ${calles}El foco reúne el 50 % de esos puntos, la zona de pérdida el 75 % y la amplia el 90 %. ${TACTIL ? 'Toca' : 'Haz clic en'} una zona para ver su ICE, cuánto le resta al promedio de la unidad, las submétricas que más quitan ahí y <b>las rutas que la cruzan</b>. Con <b>Clientes debajo del promedio</b> encendido, ${TACTIL ? 'toca' : 'haz clic en'} un punto para ver sus calificaciones ICE, cómo llegar y sus datos.`,
      submetricas: `Elige una submétrica: las zonas pintadas son donde se juntan los puntos de ICE que esa submétrica les quitó a los clientes evaluados (puntos del manual ICE para el tipo de cliente con que se calificó cada evaluación). ${calles}El foco reúne el 50 % de esos puntos, la zona de pérdida el 75 % y la amplia el 90 %; los botones van de la submétrica que más quita a la que menos. ${TACTIL ? 'Toca' : 'Haz clic en'} una zona para ver cuántos puntos se pierden ahí, cuánto quita por evaluación contra el promedio de la unidad y <b>las rutas que la cruzan</b>. Con <b>Clientes con pérdida</b> encendido, ${TACTIL ? 'toca' : 'haz clic en'} un punto para ver sus calificaciones ICE.`,
    };
    const ayudaComun = ' Con <b>Rutas</b> se dibujan las del día elegido (solo líneas y su código, que aparece al acercar el mapa). Cada tipo de polígono se descarga en su botón de KMZ, sin clientes ni rutas, para abrirlo en Google Earth, Google My Maps o QGIS.';
    const ponerEtiquetas = () => {
      if (estado.dia != null && mapaP.getZoom() >= ZOOM_ETIQUETAS) capaEtiq.addTo(mapaP); else mapaP.removeLayer(capaEtiq);
    };
    mapaP.on('zoomend', ponerEtiquetas);
    if (S) $('poliRutas').innerHTML = '<span class="poli-rutas-tit">Rutas:</span><button type="button" class="chip" aria-pressed="true" data-dia="">Sin rutas</button>'
      + S.dias.map((d, i) => `<button type="button" class="chip" aria-pressed="false" data-dia="${i}">${esc(d.dia)}${d.hoy ? ' · hoy' : ''}</button>`).join('');
    // Una submétrica con la forma de los otros tipos: puntos = [lat, lon, puntos que quitó, sap, evaluaciones]
    const datosMetrica = i => {
      const m = SM.metricas.find(x => x.i === i) || SM.metricas[0];
      return { ...m, desde: SM.desde, hasta: SM.hasta,
               puntos: SM.clientes.map((c, k) => [c[0], c[1], m.pts[k], c[2], c[3]]).filter(p => p[2] >= 0.05) };
    };
    const datosDe = tipo => tipo === 'ice' ? PG[estado.modo] : tipo === 'restan' ? PG.restan
      : tipo === 'submetricas' ? (SM ? datosMetrica(estado.metrica) : null) : null;

    // Rutas del día elegido sobre los polígonos: líneas, etiquetas y, por
    // ruta, cuántos de sus clientes caen en cada zona (R = niveles; null en
    // jefaturas). Devuelve [texto para el resumen, renglones de la lista]
    const pintarRutas = (R, nombres) => {
      capaRutas.clearLayers();
      capaEtiq.clearLayers();
      lineas = {};
      resaltada = null;
      if (!S || estado.dia == null) { ponerEtiquetas(); return ['', '']; }
      const d = S.dias[estado.dia], dia = d.dia.toLowerCase(), cajas = R ? cajasPoligonos(R) : null;
      const chico = nombres ? nombres[50].toLowerCase() : '';
      const infos = d.rutas.map(([i, jefatura, orden]) => {
        const ruta = S.rutas[i], coords = orden.map(k => ruta.puntos[k]), color = colorRuta(i);
        const unicos = [...new Set(orden)].map(k => ruta.puntos[k]);
        const cuenta = { 50: 0, 75: 0, 90: 0 };
        if (cajas) for (const [lat, lon] of unicos) {
          const p = nivelDe(cajas, lat, lon);
          if (p) for (const q of [50, 75, 90]) if (q >= p) cuenta[q]++;
        }
        const x = { i, codigo: ruta.codigo, jefatura, color, n: unicos.length, cuenta };
        if (coords.length > 1) {
          L.polyline(coords, { renderer: rendRutas, color: BLANCO, weight: 6, opacity: 0.8, interactive: false }).addTo(capaRutas);
          x.linea = L.polyline(coords, { renderer: rendRutas, color, weight: 3, opacity: 0.95 })
            .bindPopup(() => popupRutaPol(x, d.dia, cajas ? nombres : null), { maxWidth: 300 }).addTo(capaRutas);
          if (!TACTIL) x.linea.bindTooltip(`Ruta <b>${esc(ruta.codigo)}</b>${cajas ? ` · ${partePct(cuenta[50], x.n)} en ${esc(chico)}` : ''}`, { sticky: true, opacity: 0.95 });
        }
        const c = coords.reduce((a, p) => [a[0] + p[0] / coords.length, a[1] + p[1] / coords.length], [0, 0]);
        L.marker(c, { interactive: false, keyboard: false,
          icon: L.divIcon({ className: 'ruta-etiqueta', html: `<span style="background:${color};color:${Graficas.tintaSobre(color)}">${esc(ruta.codigo)}</span>`, iconSize: null }) })
          .addTo(capaEtiq);
        lineas[i] = x;
        return x;
      });
      ponerEtiquetas();
      const parte = (x, q) => x.n ? x.cuenta[q] / x.n : 0;
      infos.sort((a, b) => parte(b, 50) - parte(a, 50) || parte(b, 75) - parte(a, 75) || b.n - a.n);
      const mitad = infos.filter(x => parte(x, 50) >= 0.5).length;
      const texto = ` · Rutas del <b>${esc(dia)}</b>${d.hoy ? ' (hoy)' : ''}: <b>${num(infos.length)}</b> rutas${cajas ? `, <b>${num(mitad)}</b> con la mitad o más de sus clientes en un ${esc(chico)}` : ''}.`;
      const lista = `<li class="poli-grupo">Rutas del ${esc(dia)} <span>${plural(infos.length, 'ruta')}${cajas ? ` · por % de clientes en ${esc(chico)}` : ''}</span></li>`
        + infos.map(x => `<li><button type="button" class="ruta-item" data-ruta="${x.i}">
          <span class="ruta-sw" style="background:${x.color}" aria-hidden="true"></span>
          <span class="ruta-cod">${esc(x.codigo)}</span>${cajas ? `<span class="poli-pct">${partePct(x.cuenta[50], x.n)} ${esc(chico)}</span>` : '<span></span>'}
          <span class="ruta-info">${cajas ? `${partePct(x.cuenta[75], x.n)} en ${esc(nombres[75].toLowerCase())} · ${partePct(x.cuenta[90], x.n)} en amplia · ` : ''}${esc(x.jefatura || 'Sin jefatura')} · ${plural(x.n, 'cliente')}</span></button></li>`).join('');
      return [texto, lista];
    };

    const encuadrar = () => {
      if (encuadrado) return;
      const pts = PG.recientes.puntos.map(p => [p[0], p[1]]);
      if (pts.length) mapaP.fitBounds(limitesRobustos(pts).pad(0.04)); else mapaP.setView([19.38, -99.14], 11);
      encuadrado = true;
    };

    // Jefaturas: un color por jefatura, borde grueso y su nombre encima
    const pintarJefaturas = () => {
      const [textoRutas, listaRutas] = pintarRutas(null, null);
      const total = JEF.reduce((a, j) => a + j.clientes, 0), dentro = JEF.reduce((a, j) => a + j.dentro, 0);
      $('poliResumen').innerHTML = `<b>Jefaturas</b>: <b>${num(JEF.length)}</b> jefaturas con <b>${num(total)}</b> clientes activos de la Master Data; el <b>${partePct(dentro, total)}</b> queda dentro del polígono de su jefatura.${textoRutas}`;
      $('poliNiveles').innerHTML = JEF.map((j, k) => `<button type="button" class="chip" aria-pressed="${estado.jefs.has(k)}" data-jef="${k}"><span class="poli-sw jef" style="--c:${colorJef(k)}" aria-hidden="true"></span>${esc(j.jefatura)} · ${num(j.clientes)} clientes</button>`).join('')
        + `<button type="button" class="chip" aria-pressed="${estado.puntos}" data-puntos="1"><span class="poli-pt" aria-hidden="true"></span>Clientes del universo ICE (${num(D.clientes.filter(c => c[2] != null).length)})</button>`;
      const indice = Object.fromEntries(JEF.map((j, k) => [j.jefatura, k]));
      JEF.forEach((j, k) => {
        const color = colorJef(k);
        const capa = L.polygon(j.anillos, { color, weight: 4, opacity: 0.95, fillColor: color, fillOpacity: 0.16, lineJoin: 'miter' })
          .bindPopup(() => popupJefatura(j, color), { maxWidth: 330 });
        capa.anillosPol = j.anillos;
        capa.orden = 0;
        if (!TACTIL) capa.bindTooltip(`<b>Jefatura ${esc(j.jefatura)}</b> · ${num(j.clientes)} clientes · ${num(j.area_km2, 1)} km²`, { sticky: true, opacity: 0.95 });
        // El nombre va en el centro de su parte más grande
        const mayor = j.anillos.reduce((a, b) => b[0].length > a[0].length ? b : a)[0];
        const c = mayor.reduce((a, p) => [a[0] + p[0] / mayor.length, a[1] + p[1] / mayor.length], [0, 0]);
        capa.nombre = L.marker(c, { interactive: false, keyboard: false,
          icon: L.divIcon({ className: 'ruta-etiqueta jef-etiqueta', html: `<span style="background:${color};color:${Graficas.tintaSobre(color)}">${esc(j.jefatura)}</span>`, iconSize: null }) });
        capas[`j-${k}`] = capa;
        if (estado.jefs.has(k)) { capa.addTo(capaPol); capa.nombre.addTo(capaNombres); }
      });
      for (const c of D.clientes) {
        if (c[2] == null) continue;
        const k = indice[D.zonas[c[5]]];
        const m = L.circleMarker([c[2], c[3]], { renderer: rendRutas, radius: 3.5, color: BLANCO, weight: 0.8, fillColor: k == null ? GRIS : colorJef(k), fillOpacity: 0.95 });
        if (!TACTIL) m.bindTooltip(`<b>${esc(c[1] || 'Cliente sin nombre')}</b> · SAP ${esc(c[0])} · ${esc(D.zonas[c[5]])}`, { direction: 'top', offset: [0, -4], opacity: 0.95 });
        m.addTo(capaPts);
      }
      if (estado.puntos) capaPts.addTo(mapaP); else mapaP.removeLayer(capaPts);
      $('listaPoli').innerHTML = listaRutas + `<li class="poli-grupo">Jefaturas <span>${plural(JEF.length, 'jefatura')}</span></li>`
        + JEF.map((j, k) => {
          const z = D.por_zona.find(x => x.zona === j.jefatura);
          return `<li><button type="button" class="ruta-item" data-capa="j-${k}">
            <span class="poli-sw jef" style="--c:${colorJef(k)}" aria-hidden="true"></span>
            <span class="ruta-cod">${esc(j.jefatura)}</span><span>${num(j.area_km2, 1)} km²</span>
            <span class="ruta-info">${num(j.clientes)} clientes · ${plural(j.rutas, 'ruta')}${z && z.promedio != null ? ` · ICE ${num(z.promedio, 1)}` : ''}</span></button></li>`;
        }).join('');
    };

    const pintar = () => {
      const tipo = estado.tipo, M = datosDe(tipo), sub = tipo === 'submetricas';
      const T = sub ? tipoMetrica(M.i) : TIPOS_POL[tipo];
      capaPol.clearLayers();
      capaPts.clearLayers();
      capaNombres.clearLayers();
      capas = {};
      $('poliPeriodo').hidden = tipo !== 'ice';
      $('poliMetrica').hidden = !sub;
      $('poliAyuda').innerHTML = AYUDA[tipo] + ayudaComun;
      if (tipo === 'jefaturas') { pintarJefaturas(); encuadrar(); return; }
      const porPuntos = tipo === 'restan' || sub;      // el peso de las zonas son puntos, no evaluaciones
      const R = M.resultado, total = R ? (porPuntos ? R.puntos : R.evaluaciones) : 0;
      const peso = q => porPuntos ? q.puntos : q.evaluaciones;
      const nombreM = sub ? D.metricas[M.i].nombre : '';
      const notas = [M.sin_coord ? `${plural(M.sin_coord, porPuntos ? 'cliente' : 'evaluación', porPuntos ? 'clientes' : 'evaluaciones')} sin coordenadas en la Master Data` : '',
                     R && R.fuera ? `${num(R.fuera)} con coordenadas lejos de la unidad` : '']
        .filter(Boolean).join(' y ');
      const [textoRutas, listaRutas] = pintarRutas(R, T.niveles);
      $('poliResumen').innerHTML = (tipo === 'restan'
        ? `<b>Zonas que más restan</b>: ${esc(periodoPol(M))} · <b>${num(M.debajo)}</b> de <b>${num(M.clientes)}</b> clientes evaluados quedaron debajo del promedio de la unidad (${Object.entries(M.promedio).filter(([, v]) => v != null).map(([c, v]) => `${esc(c)} ${num(v, 1)}`).join(', ')}) y juntan <b>${num(M.total_puntos)}</b> puntos por debajo`
        : sub
          ? `<b>Pérdida por submétrica · ${esc(nombreM)}</b>: ${esc(periodoPol(M))} · le quitó <b>${num(M.total, 0)}</b> puntos de ICE a <b>${num(M.con_perdida)}</b> clientes en ${plural(M.evaluaciones, 'evaluación', 'evaluaciones')} (<b>${num(M.perdido, 2)}</b> por evaluación; cumplimiento promedio ${num(M.cumplimiento, 1)} %)`
          : `<b>${esc(nombreModoPol(estado.modo))}</b>${estado.modo === 'historico' ? ' (clientes del universo ICE)' : ''}: ${esc(periodoPol(M))} · <b>${num(M.evaluaciones)}</b> evaluaciones ICE de <b>${num(M.clientes)}</b> clientes`)
        + `${notas ? ` (${esc(notas)} no ${(M.sin_coord || 0) + (R && R.fuera || 0) === 1 ? 'cuenta' : 'cuentan'})` : ''}.${R ? ` Ancho de banda base ${num(R.ancho_m)} m.` : ''}${textoRutas}`;
      const muestra = p => sub ? `<span class="poli-sw" style="${muestraPol(T.color, RELLENO_POL[p])}" aria-hidden="true"></span>`
        : `<span class="poli-sw${tipo === 'restan' ? ' negro' : ''}" style="--a:${RELLENO_POL[p]}" aria-hidden="true"></span>`;
      $('poliNiveles').innerHTML = (R ? R.niveles.map(n =>
        `<button type="button" class="chip" aria-pressed="${estado.niveles.has(n.p)}" data-nivel="${n.p}">${muestra(n.p)}${esc(T.niveles[n.p])} (${n.p} %) · ${partePct(peso(n), total)} de ${porPuntos ? 'los puntos' : 'las evaluaciones'} · ${num(n.area_km2, 1)} km²</button>`).join('') : '')
        + `<button type="button" class="chip" aria-pressed="${estado.puntos}" data-puntos="1"><span class="poli-pt" aria-hidden="true"${sub ? ` style="background:${T.color}"` : ''}></span>${tipo === 'restan' ? 'Clientes debajo del promedio' : sub ? 'Clientes con pérdida' : 'Clientes evaluados'} (${num(M.puntos.length)})</button>`;

      // De la zona más amplia a la más chica: la chica queda encima
      if (R) for (const n of [...R.niveles].sort((a, b) => b.p - a.p)) {
        n.poligonos.forEach((q, k) => {
          const capa = L.polygon(q.anillos, { color: T.linea[n.p], weight: GROSOR_POL[n.p], fillColor: T.color, fillOpacity: RELLENO_POL[n.p], lineJoin: 'miter' })
            .bindPopup(() => popupPoligono(tipo, n.p, k, q, R, M), { maxWidth: 330 });
          capa.anillosPol = [q.anillos];
          capa.orden = n.p;
          if (!TACTIL) capa.bindTooltip(tipo === 'restan'
            ? `<b>${esc(T.niveles[n.p])} ${k + 1}</b> · ICE ${num(q.ice, 1)} · ${num(q.evaluaciones)} evaluaciones`
            : sub ? `<b>${esc(T.niveles[n.p])} ${k + 1} · ${esc(nombreM)}</b> · quitó ${num(q.puntos, 1)} puntos · ${num(q.perdido, 2)} por evaluación`
            : `<b>${esc(T.niveles[n.p])} ${k + 1}</b> · ${num(q.evaluaciones)} evaluaciones · ${num(q.area_km2, 2)} km²`, { sticky: true, opacity: 0.95 });
          capas[`${n.p}-${k}`] = capa;
          if (estado.niveles.has(n.p)) capa.addTo(capaPol);
        });
      }
      // Los puntos chicos van al final: quedan encima y se pueden tocar
      const altoFicha = Math.max(240, mapaP.getSize().y - 100);
      for (const pt of [...M.puntos].sort((a, b) => b[2] - a[2])) {
        const [lat, lon, n, sap] = pt;
        const nombre = `<b>${esc(nombrePunto(sap))}</b> · SAP ${esc(sap)}`;
        const m = L.circleMarker([lat, lon], { renderer: rendRutas, radius: Math.min(7, 2.5 + Math.sqrt(porPuntos ? n / 4 : n)), color: BLANCO, weight: 1,
                                               fillColor: tipo === 'restan' ? ROJO : sub ? T.color : NEGRO, fillOpacity: 0.85 })
          .bindPopup(() => popupPuntoPol(pt, tipo, M), { maxWidth: 330, maxHeight: altoFicha, className: 'ficha-punto' })
          .on('popupopen', e => e.target.closeTooltip());
        if (!TACTIL) m.bindTooltip(tipo === 'restan'
          ? `${nombre} · ICE ${num(pt[5], 1)} en ${plural(pt[4], 'evaluación', 'evaluaciones')} · ${num(n, 1)} puntos debajo del promedio`
          : sub ? `${nombre} · ${esc(nombreM)} le quitó ${num(n, 1)} puntos en ${plural(pt[4], 'evaluación', 'evaluaciones')}`
          : `${nombre} · ${plural(n, 'evaluación', 'evaluaciones')}`, { direction: 'top', offset: [0, -4], opacity: 0.95 });
        m.addTo(capaPts);
      }
      if (estado.puntos) capaPts.addTo(mapaP); else mapaP.removeLayer(capaPts);

      $('listaPoli').innerHTML = listaRutas + (R ? R.niveles.map(n => `
        <li class="poli-grupo">${esc(T.niveles[n.p])} · ${n.p} % <span>${plural(n.poligonos.length, 'zona')}</span></li>
        ${n.poligonos.map((q, k) => `<li><button type="button" class="ruta-item" data-capa="${n.p}-${k}">
          ${muestra(n.p)}
          <span class="ruta-cod">${esc(T.niveles[n.p])} ${k + 1}</span><span>${num(q.area_km2, 2)} km²</span>
          <span class="ruta-info">${tipo === 'restan'
            ? `ICE ${num(q.ice, 1)} · ${num(q.evaluaciones)} evaluaciones${q.impacto > 0 ? ` · resta ${num(q.impacto, 2)}` : ''}`
            : sub ? `Quitó ${num(q.puntos, 1)} puntos (${partePct(q.puntos, M.total)}) · ${num(q.perdido, 2)} por evaluación · ${num(q.evaluaciones)} evaluaciones`
            : `${num(q.evaluaciones)} evaluaciones (${partePct(q.evaluaciones, total)}) · ${plural(q.clientes, 'cliente')}`}</span></button></li>`).join('')}`).join('')
        : `<li class="poli-grupo">Muy pocos clientes ${tipo === 'restan' ? 'debajo del promedio' : sub ? `con pérdida en ${esc(nombreM.toLowerCase())}` : 'evaluados'} con coordenadas para calcular zonas.</li>`);
      encuadrar();
    };
    pintar();

    // El lienzo de rutas y puntos se queda con los clics que caen sobre los
    // polígonos: el que no dio en una ruta ni en un cliente abre la zona de abajo
    mapaP.on('click', e => {
      const { lat, lng } = e.latlng;
      const zona = Object.values(capas).filter(c => capaPol.hasLayer(c)).sort((a, b) => a.orden - b.orden)
        .find(c => (c.cajas = c.cajas || c.anillosPol.map(conCaja)).some(q => enCaja(q, lat, lng)));
      if (zona) zona.openPopup(e.latlng);
    });

    const segmento = (id, clave, dato) => $(id).querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
      if (estado[clave] === b.dataset[dato]) return;
      $(id).querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
      estado[clave] = b.dataset[dato];
      if (clave === 'tipo') estado.puntos = false;
      $('kmzEstado').textContent = '';
      mapaP.closePopup();
      pintar();
    }));
    segmento('poliTipo', 'tipo', 'tipo');
    segmento('poliPeriodo', 'modo', 'modo');
    $('poliMetrica').addEventListener('click', e => {
      const b = e.target.closest('[data-metrica]');
      if (!b || +b.dataset.metrica === estado.metrica) return;
      $('poliMetrica').querySelectorAll('[data-metrica]').forEach(x => x.setAttribute('aria-pressed', x === b));
      estado.metrica = +b.dataset.metrica;
      $('kmzEstado').textContent = '';
      mapaP.closePopup();
      pintar();
    });
    $('poliNiveles').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      const on = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', on);
      if (b.dataset.puntos) {
        estado.puntos = on;
        if (on) capaPts.addTo(mapaP); else mapaP.removeLayer(capaPts);
        return;
      }
      if (b.dataset.jef != null) {
        const k = +b.dataset.jef, capa = capas[`j-${k}`];
        if (on) { estado.jefs.add(k); capa.addTo(capaPol); capa.nombre.addTo(capaNombres); }
        else { estado.jefs.delete(k); capaPol.removeLayer(capa); capaNombres.removeLayer(capa.nombre); }
        return;
      }
      const p = +b.dataset.nivel;
      if (on) estado.niveles.add(p); else estado.niveles.delete(p);
      // Se vuelven a poner todas para conservar el orden (la más chica encima)
      capaPol.clearLayers();
      for (const q of [90, 75, 50]) {
        if (!estado.niveles.has(q)) continue;
        for (const [clave, capa] of Object.entries(capas)) if (clave.startsWith(q + '-')) capa.addTo(capaPol);
      }
    });
    if (S) $('poliRutas').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      const dia = b.dataset.dia === '' ? null : +b.dataset.dia;
      if (dia === estado.dia) return;
      estado.dia = dia;
      $('poliRutas').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
      pintar();
    });
    $('listaPoli').addEventListener('click', e => {
      const r = e.target.closest('[data-ruta]');
      if (r) {
        const x = lineas[+r.dataset.ruta];
        if (resaltada) resaltada.setStyle({ weight: 3 });
        $('listaPoli').querySelectorAll('[aria-current]').forEach(y => y.removeAttribute('aria-current'));
        r.setAttribute('aria-current', 'true');
        if (!x || !x.linea) return;
        resaltada = x.linea.setStyle({ weight: 7 });
        x.linea.bringToFront();
        mapaP.fitBounds(x.linea.getBounds().pad(0.2));
        setTimeout(() => x.linea.openPopup(x.linea.getCenter()), 300);
        if (window.innerWidth < 860) mapaP.getContainer().scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      const b = e.target.closest('[data-capa]');
      if (!b) return;
      const capa = capas[b.dataset.capa], [grupo, k] = b.dataset.capa.split('-');
      const chip = $('poliNiveles').querySelector(grupo === 'j' ? `[data-jef="${k}"]` : `[data-nivel="${grupo}"]`);
      if (chip && chip.getAttribute('aria-pressed') !== 'true') chip.click();
      $('listaPoli').querySelectorAll('[aria-current]').forEach(x => x.removeAttribute('aria-current'));
      b.setAttribute('aria-current', 'true');
      mapaP.fitBounds(capa.getBounds().pad(0.25));
      setTimeout(() => capa.openPopup(grupo === 'j' ? capa.nombre.getLatLng() : capa.getBounds().getCenter()), 300);
      if (window.innerWidth < 860) mapaP.getContainer().scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    // Un KMZ por tipo de polígono: [título, descripción, carpetas, nombre del archivo]
    const fuente = cuadrado ? ' Límites trazados sobre las calles de OpenStreetMap (© colaboradores de OpenStreetMap).' : '';
    const kmzDe = tipo => {
      if (tipo === 'jefaturas') {
        return [`Jefaturas · ${D.unidad}`,
          `Polígonos de las jefaturas de la unidad ${D.unidad}: cada uno encierra a los clientes activos de la jefatura (Master Data y JefaturasFrecuencia).${fuente} Publicado ${D.generado}.`,
          [{ nombre: `Jefaturas de ${D.unidad}`, marcas: JEF.map((j, k) => {
            const z = D.por_zona.find(x => x.zona === j.jefatura);
            return { nombre: `Jefatura ${j.jefatura}`, color: colorJef(k), relleno: 0.25, ancho: 3, poligonos: j.anillos,
                     descripcion: `${num(j.clientes)} clientes activos (${partePct(j.dentro, j.clientes)} dentro del polígono) · ${num(j.rutas)} rutas · ${num(j.area_km2, 1)} km²${z && z.promedio != null ? ` · ICE de ${D.mes}: ${num(z.promedio, 1)}` : ''}`,
                     datos: { jefatura: j.jefatura, unidad: D.unidad, clientes: j.clientes, clientes_dentro: j.dentro, rutas: j.rutas, area_km2: j.area_km2,
                              ice_del_mes: z && z.promedio != null ? z.promedio : '' } };
          }) }],
          `Jefaturas_${D.unidad}_${D.hoy}.kmz`];
      }
      if (tipo === 'submetricas') {
        // Una carpeta por submétrica (de la que más quita a la que menos) y, dentro, sus niveles
        const carpetas = [...SM.metricas].filter(m => m.resultado).sort((a, b) => b.total - a.total).map(m => {
          const T = tipoMetrica(m.i), nm = D.metricas[m.i].nombre, R = m.resultado;
          return {
            nombre: `${nm}: quitó ${num(m.total, 1)} puntos de ICE (${num(m.perdido, 2)} por evaluación)`,
            carpetas: [...R.niveles].sort((a, b) => b.p - a.p).map(n => ({
              nombre: `${nm} · ${T.niveles[n.p]} (${n.p} %): ${partePct(n.puntos, R.puntos)} de los puntos, ${num(n.area_km2, 1)} km²`,
              marcas: n.poligonos.map((q, k) => {
                const rutas = rutasQueCruzan([q.anillos]).map(r => r.codigo).join(', ');
                return { nombre: `${nm} · ${T.niveles[n.p]} ${k + 1}`, color: T.color, relleno: RELLENO_POL[n.p], ancho: GROSOR_POL[n.p], poligonos: [q.anillos],
                         descripcion: `${nm} quitó ${num(q.puntos, 1)} puntos de ICE aquí (${partePct(q.puntos, m.total)} de la unidad), ${num(q.perdido, 2)} por evaluación (unidad ${num(m.perdido, 2)}); cumplimiento ${num(q.cumplimiento, 1)} % (unidad ${num(m.cumplimiento, 1)} %) · ${num(q.evaluaciones)} evaluaciones de ${num(q.clientes)} clientes · ${num(q.area_km2, 2)} km²${rutas ? ` · rutas que la cruzan: ${rutas}` : ''}`,
                         datos: { submetrica: nm, nivel_pct: n.p, zona: `${T.niveles[n.p]} ${k + 1}`, puntos_perdidos: q.puntos, perdido_por_evaluacion: q.perdido == null ? '' : q.perdido,
                                  cumplimiento_pct: q.cumplimiento == null ? '' : q.cumplimiento, evaluaciones: q.evaluaciones, clientes: q.clientes, area_km2: q.area_km2, rutas_que_cruzan: rutas } };
              }),
            })),
          };
        });
        return [`Pérdida por submétrica · ${D.unidad}`,
                `Dónde quita más puntos de ICE cada submétrica en la unidad ${D.unidad}, ${periodoPol(SM)}: cada evaluación pesa los puntos que le quitó la submétrica (puntos del manual ICE para el tipo de cliente con que se calificó). Cada nivel es la superficie más chica que reúne el 50, 75 o 90 % de esos puntos.${fuente} Publicado ${D.generado}.`,
                carpetas, `PerdidaPorSubmetrica_${D.unidad}_ultimos_${PG.meses}_meses_${SM.hasta}.kmz`];
      }
      const M = datosDe(tipo), R = M.resultado, T = TIPOS_POL[tipo], restan = tipo === 'restan';
      const total = restan ? R.puntos : R.evaluaciones, peso = q => restan ? q.puntos : q.evaluaciones;
      const carpetas = [...R.niveles].sort((a, b) => b.p - a.p).map(n => ({
        nombre: `${T.niveles[n.p]} (${n.p} %): ${partePct(peso(n), total)} de ${restan ? 'los puntos debajo del promedio' : 'las evaluaciones'}, ${num(n.area_km2, 1)} km²`,
        marcas: n.poligonos.map((q, k) => {
          const rutas = rutasQueCruzan([q.anillos]).map(r => r.codigo).join(', ');
          const peor = (q.peor || []).map(([i, pts]) => `${D.metricas[i].nombre} −${num(pts, 1)}`).join(', ');
          return { nombre: `${T.niveles[n.p]} ${k + 1}`, color: T.color, relleno: RELLENO_POL[n.p], ancho: GROSOR_POL[n.p], poligonos: [q.anillos],
                   descripcion: restan
                     ? `ICE promedio ${num(q.ice, 1)} en ${num(q.evaluaciones)} evaluaciones de ${num(q.clientes)} clientes${q.impacto > 0 ? ` · le resta ${num(q.impacto, 2)} puntos al promedio de la unidad` : ''} · ${num(q.area_km2, 2)} km²${peor ? ` · lo que más quita: ${peor}` : ''}${rutas ? ` · rutas que la cruzan: ${rutas}` : ''}`
                     : `${num(q.evaluaciones)} evaluaciones (${partePct(q.evaluaciones, total)} del total) de ${num(q.clientes)} clientes · ${num(q.area_km2, 2)} km²${rutas ? ` · rutas que la cruzan: ${rutas}` : ''}`,
                   datos: { nivel_pct: n.p, zona: `${T.niveles[n.p]} ${k + 1}`, evaluaciones: q.evaluaciones, clientes: q.clientes, area_km2: q.area_km2,
                            ...(restan ? { ice_promedio: q.ice, puntos_debajo_del_promedio: q.puntos, resta_al_promedio: q.impacto == null ? '' : q.impacto, lo_que_mas_quita: peor } : {}),
                            rutas_que_cruzan: rutas } };
        }),
      }));
      return restan
        ? [`Zonas que más restan · ${D.unidad}`,
           `Zonas donde se juntan los puntos que las evaluaciones ICE de la unidad ${D.unidad} quedaron debajo de su promedio (por canal), ${periodoPol(M)}: ${num(M.debajo)} clientes debajo del promedio, ${num(M.total_puntos)} puntos. Cada nivel es la superficie más chica que reúne el 50, 75 o 90 % de esos puntos.${fuente} Publicado ${D.generado}.`,
           carpetas, `ZonasQueRestan_${D.unidad}_ultimos_${PG.meses}_meses_${M.hasta}.kmz`]
        : [`Polígonos ICE · ${D.unidad} · ${nombreModoPol(estado.modo)}`,
           `Zonas donde se concentran los clientes evaluados en ICE de la unidad ${D.unidad}${estado.modo === 'historico' ? ' (todo el histórico de los clientes del universo ICE)' : ''}, ${periodoPol(M)}: ${num(R.evaluaciones)} evaluaciones de ${num(R.clientes)} clientes. Regiones de mayor densidad de probabilidad (kernel gaussiano adaptativo, ancho base ${num(R.ancho_m)} m): cada nivel es la superficie más chica que reúne el 50, 75 o 90 % de la densidad.${fuente} Publicado ${D.generado}.`,
           carpetas, `PoligonosICE_${D.unidad}_${estado.modo === 'historico' ? 'historico' : `ultimos_${PG.meses}_meses`}_${M.hasta}.kmz`];
    };
    $('poliDescargas').addEventListener('click', async e => {
      const boton = e.target.closest('[data-kmz]'), aviso = $('kmzEstado');
      if (!boton || boton.disabled) return;
      const tipo = boton.dataset.kmz, M = datosDe(tipo);
      const hayZonas = tipo === 'jefaturas' || (tipo === 'submetricas' ? SM.metricas.some(m => m.resultado) : !!(M && M.resultado));
      if (!hayZonas) { aviso.textContent = 'No hay zonas que descargar: muy pocos clientes con coordenadas.'; return; }
      boton.disabled = true;
      aviso.textContent = 'Generando el KMZ...';
      try {
        const [titulo, descripcion, carpetas, nombre] = kmzDe(tipo);
        Archivos.descargar(await Archivos.kmzCarpetas(titulo, descripcion, carpetas), nombre);
        aviso.textContent = `KMZ de ${TIPOS_POL[tipo].nombre.toLowerCase()} listo: revisa tus descargas.`;
      } catch (err) {
        console.error(err);
        aviso.textContent = 'No se pudo generar el KMZ.';
      } finally {
        boton.disabled = false;
      }
    });
  }

  // ── Excel de la clasificación ─────────────────────────────────────────
  // ── Semanas del mes ───────────────────────────────────────────────────
  // Semana 1 = días 1–7, 2 = 8–14, 3 = 15–21, 4 = del 22 al fin de mes
  // (igual que Programas/prioridad_ice.py)
  const semanaDe = dia => Math.min(4, Math.floor((dia - 1) / 7) + 1);
  let mapaS = null;

  function semanas() {
    const panel = $('p-semanas');
    if (mapaS) { setTimeout(() => mapaS.invalidateSize(), 50); return; }
    const hoy = new Date(), sHoy = semanaDe(hoy.getDate()), sSig = sHoy === 4 ? 1 : sHoy + 1;
    const mesSig = MESES[(hoy.getMonth() + (sHoy === 4 ? 1 : 0)) % 12];
    // Prioridad 1, 2 y 3 (todos con ICE en la ventana de prioridad: también tienen semana)
    const prior = D.clientes.filter(c => c[4] >= 1 && c[4] <= 3 && c[14]);
    const cuenta = { 1: 0, 2: 0, 3: 0, 4: 0 };
    for (const c of prior) cuenta[c[14]]++;
    const etiqueta = s => `Semana ${s}${s === sHoy ? ' · esta' : s === sSig ? ' · próxima' : ''} (${num(cuenta[s])})`;
    panel.innerHTML = `
      <div class="mapa-barra">
        <p class="mapa-resumen">Clientes <b>prioridad 1, 2 y 3</b> según la semana del mes en que más veces los ha evaluado el auditor (todo su histórico ICE; si hay empate, la de su visita más reciente): <b>semana 1</b> = días 1–7, <b>2</b> = 8–14, <b>3</b> = 15–21 y <b>4</b> = del 22 al fin de mes. Hoy, ${hoy.getDate()} de ${MESES[hoy.getMonth()]}, es la <b>semana ${sHoy}</b>; la próxima es la <b>semana ${sSig}</b>${sHoy === 4 ? ` de ${esc(mesSig)}` : ''}.</p>
        ${tiposCliente(false)}
        <div class="mapa-controles">
          <div class="chips" role="group" aria-label="Semana del mes" id="botonesSemana">
            <button type="button" class="chip grande" data-s="${sHoy},${sSig}" aria-pressed="true">Esta semana y la próxima (${num(cuenta[sHoy] + cuenta[sSig])})</button>
            ${[1, 2, 3, 4].map(s => `<button type="button" class="chip grande" data-s="${s}" aria-pressed="false">${etiqueta(s)}</button>`).join('')}
            <button type="button" class="chip grande" data-s="1,2,3,4" aria-pressed="false">Todas (${num(prior.length)})</button>
          </div>
          <div class="chips">
            ${[1, 2, 3].map(p => `<button type="button" class="chip on" aria-pressed="true" data-p="${p}"><span class="punto-prio p${p}" aria-hidden="true"></span>${PRIO[p].nombre} (${num(prior.filter(c => c[4] === p).length)})</button>`).join('')}
            <button type="button" class="chip" aria-pressed="false" id="semPendientes">Solo sin ICE en ${esc(D.mes)}</button>
            <button type="button" class="chip grande" aria-pressed="false" id="semFalto"><span class="icono-metrica" aria-hidden="true">${svgIcono('lista')}</span>Lo que les faltó en su última evaluación</button>
          </div>
        </div>
        <div class="leyenda-metricas" id="leyendaFaltoS" hidden></div>
        <p class="mapa-ayuda">El número de cada punto es su semana. Relleno: aún sin ICE en ${esc(D.mes)}; solo borde: ya evaluado este mes (en prioridad 3, que va en blanco, el borde punteado). ${TACTIL ? 'Toca' : 'Haz clic en'} un cliente para ver su ficha; abajo del mapa está la lista.</p>
      </div>
      <div id="mapaSemanas" class="mapa"></div>
      <section class="ruta-detalle" id="semanaLista"></section>`;

    mapaS = L.map('mapaSemanas');
    capaBase(mapaS);
    botonUbicacion(mapaS);
    const capa = L.layerGroup().addTo(mapaS);
    // falto: solo los que se ven y aún no tienen ICE en el mes, con lo que les faltó en su última evaluación
    const estado = { semanas: [sHoy, sSig], prios: new Set([1, 2, 3]), pendientes: false, falto: false };
    const visibles = () => prior.filter(c => estado.semanas.includes(c[14]) && estado.prios.has(c[4]) &&
                                             (!(estado.pendientes || estado.falto) || !porSapEval[c[0]]));
    const pintar = encuadrar => {
      capa.clearLayers();
      const lista = visibles(), limites = [];
      // Prioridad 3 abajo, luego la 2 y la prioridad 1 encima
      for (const c of [...lista].sort((a, b) => b[4] - a[4])) {
        if (c[2] == null) continue;
        const hecho = !!porSapEval[c[0]], ult = estado.falto && c[17];
        const html = ult ? `<span class="falta-marca p${c[4]}">${svgIcono(idPeor(ult))}<i>${num(c[14])}</i></span>`
          : `<span class="sem-marca p${c[4]}${hecho ? ' hecho' : ''}">${num(c[14])}</span>`;
        const tam = ult ? 26 : 24;
        const m = L.marker([c[2], c[3]], { keyboard: false, zIndexOffset: c[4] === 1 ? 200 : c[4] === 2 ? 100 : 0, riseOnHover: true,
          icon: L.divIcon({ className: 'ev-icono', html, iconSize: [tam, tam], iconAnchor: [tam / 2, tam / 2], popupAnchor: [0, -tam / 2] }) })
          .bindPopup(() => popupCliente(c), { maxWidth: 320 });
        if (!TACTIL) m.bindTooltip(`<b>${esc(c[1])}</b> · semana ${num(c[14])}${hecho ? ` · ICE ${esc(D.mes)}: ${dec1(porSapEval[c[0]][0][6])}` : ''}${ult ? ` · le faltó: ${esc(nombrePeor(ult))}` : ''}`,
                                   { direction: 'top', offset: [0, -10], opacity: 0.95 });
        m.addTo(capa);
        limites.push([c[2], c[3]]);
      }
      if (encuadrar) {
        if (limites.length) mapaS.fitBounds(limitesRobustos(limites).pad(0.06), { maxZoom: 15 });
        else if (!mapaS._loaded) mapaS.setView([19.38, -99.14], 11);
      }
      if (estado.falto) {
        const con = lista.filter(c => c[17]);
        $('leyendaFaltoS').innerHTML = `<p class="leyenda-texto">Solo los clientes de las semanas y prioridades elegidas que aún no tienen ICE en ${esc(D.mes)} (<b>${num(lista.length)}</b>). Símbolo = submétrica que más puntos le quitó en su última evaluación ICE (es en la que conviene trabajar); el número chico es su semana:</p>${leyendaSimbolos(contar(con, c => idPeor(c[17])))}`;
      }
      listaSemana(lista);
    };
    pintar(true);
    panel.querySelectorAll('#botonesSemana [data-s]').forEach(b => b.addEventListener('click', () => {
      panel.querySelectorAll('#botonesSemana [data-s]').forEach(x => x.setAttribute('aria-pressed', x === b));
      estado.semanas = b.dataset.s.split(',').map(Number);
      pintar(true);
    }));
    panel.querySelectorAll('.chip[data-p]').forEach(b => b.addEventListener('click', () => {
      const on = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', on);
      b.classList.toggle('on', on);
      if (on) estado.prios.add(+b.dataset.p); else estado.prios.delete(+b.dataset.p);
      pintar(false);
    }));
    $('semPendientes').addEventListener('click', e => {
      estado.pendientes = e.currentTarget.getAttribute('aria-pressed') !== 'true';
      e.currentTarget.setAttribute('aria-pressed', estado.pendientes);
      e.currentTarget.classList.toggle('on', estado.pendientes);
      pintar(false);
    });
    // "Lo que les faltó" ya deja solo a los que no tienen ICE: el otro filtro queda fijo mientras tanto
    $('semFalto').addEventListener('click', e => {
      estado.falto = e.currentTarget.getAttribute('aria-pressed') !== 'true';
      e.currentTarget.setAttribute('aria-pressed', estado.falto);
      const pend = $('semPendientes');
      pend.disabled = estado.falto;
      pend.setAttribute('aria-pressed', estado.falto || estado.pendientes);
      pend.classList.toggle('on', estado.falto || estado.pendientes);
      $('leyendaFaltoS').hidden = !estado.falto;
      pintar(false);
      setTimeout(() => mapaS.invalidateSize(), 50);
    });
  }

  function listaSemana(lista) {
    const orden = [...lista].sort((a, b) => a[14] - b[14] || a[4] - b[4] || D.zonas[a[5]].localeCompare(D.zonas[b[5]]) || a[6].localeCompare(b[6]));
    const hechos = orden.filter(c => porSapEval[c[0]]).length;
    $('semanaLista').innerHTML = `<div class="ruta-detalle-cab"><div>
        <h3>${plural(orden.length, 'cliente')}</h3>
        <p>${num(hechos)} ya con ICE en ${esc(D.mes)} · ${num(orden.length - hechos)} sin ICE todavía · orden: semana, prioridad, zona y ruta</p></div></div>
      <div class="tabla-scroll"><table class="ice-tabla">
        <thead><tr><th class="izq">Semana</th><th class="izq">Tipo</th><th class="izq">SAP</th><th class="izq">Cliente</th><th class="izq">Dirección</th>
          <th class="izq">Zona</th><th class="izq">Ruta</th><th class="izq">Frecuencia</th><th>Visitas en su semana</th><th>Último ICE</th><th>ICE ${esc(D.mes)}</th><th class="izq">Le faltó (última evaluación)</th><th class="izq">ÉPICA del mes</th></tr></thead>
        <tbody>${orden.length ? orden.map(c => {
          const ev = porSapEval[c[0]], u = c[17];
          return `<tr><td class="izq"><b>${num(c[14])}</b></td><td class="izq"><span class="prio ${PRIO[c[4]].clase}">${PRIO[c[4]].corto}</span></td>
            <td class="izq">${esc(c[0])}</td><td class="izq">${esc(c[1])}</td><td class="izq">${esc(c[13])}</td><td class="izq">${esc(D.zonas[c[5]])}</td>
            <td class="izq">${esc(c[6])}</td><td class="izq">${esc(c[7])}</td><td>${num(c[15])} de ${num(c[16])}</td>
            <td>${c[10] ? `${dec1(c[11])} <span class="muted">(${esc(fechaCorta(c[10]))})</span>` : '<span class="muted">—</span>'}</td>
            <td>${ev ? `<b>${dec1(ev[0][6])}</b>` : '<span class="muted">—</span>'}</td>
            <td class="izq">${u ? `<span class="metrica-nombre"><span class="icono-metrica">${svgIcono(idPeor(u))}</span>${esc(nombrePeor(u))}</span>` : '<span class="muted">—</span>'}</td>
            <td class="izq">${textoEpica(c[0])}</td></tr>`;
        }).join('') : '<tr><td class="izq muted" colspan="13">No hay clientes con estos filtros.</td></tr>'}</tbody>
      </table></div>`;
  }

  // ── Preventa y Farmers ────────────────────────────────────────────────
  // Las dos pestañas son la misma vista con otros datos y textos: Preventa = rutas
  // de la Master Data con su frecuencia ZPV (D.rutas, D.rutas_semana) y Farmers =
  // ClaveFarmer con su FrecuenciaFarmer de JefaturasFrecuencia (D.farmers,
  // D.farmers_semana). En sus PDF la ÉPICA del mes es la de su grupo o, si después se la
  // volvieron a hacer en el mes, la más reciente (epicaVigente).
  //
  // ÉPICA de los PDF, Maps y Clientes_ya_evaluados de Preventa ('epica_preventa') o Farmers
  // ('epica_farmers'): {sap: [fecha, calificación, NoGeo, foto de foto, ...]} con los clientes
  // que tienen ÉPICA del grupo en el mes; si a uno se la volvió a hacer después cualquiera
  // (brigadista, preventa o farmer: D.epica, D.epica_preventa, D.epica_farmers, cada una ya la
  // más reciente de su grupo), va esa. Las fechas son 'AAAA-MM-DD HH:MM': se comparan como texto.
  // Se calcula una vez por unidad (D cambia al cambiar de unidad).
  let cacheEpicaVigente = { D: null };
  function epicaVigente(clave) {
    if (cacheEpicaVigente.D !== D) cacheEpicaVigente = { D };
    if (!cacheEpicaVigente[clave]) {
      const grupos = [D.epica || {}, D.epica_preventa || {}, D.epica_farmers || {}], salida = {};
      for (const [sap, propia] of Object.entries(D[clave] || {})) {
        let e = propia;
        for (const g of grupos) { const o = g[sap]; if (o && String(o[0]) > String(e[0])) e = o; }
        salida[sap] = e;
      }
      cacheEpicaVigente[clave] = salida;
    }
    return cacheEpicaVigente[clave];
  }
  const ZOOM_ETIQUETAS = 13;   // igual que en el sitio de brigadistas (js/unidad.js)
  const VISTAS_RUTA = {
    rutas: {
      datos: () => D.rutas, semana: () => D.rutas_semana, epica: () => epicaVigente('epica_preventa'),
      Uno: 'Ruta', uno: 'ruta', Varios: 'Rutas', varios: 'rutas', losVarios: 'las rutas', unUno: 'una ruta', estaUno: 'Esta ruta',
      delUno: 'de la ruta', cadaUno: 'cada ruta', clave: 'el código', frecuencia: 'ZPV',
      quien: 'preventa', quienUno: 'preventa', colEpica: 'ÉPICA preventa',
      botonHoy: 'Impresión Hoy Rutas', tituloHoy: 'Rutas de hoy', archivoHoy: 'ICE_Rutas_Hoy',
      tituloDia: dia => `Lista de preventa del ${dia}`, archivoDia: 'ICE_Preventa', listaDias: 'Lista de preventa por día',
      nota: '',
      porCanal: 'rutas',                   // botón de canal propio, arriba de la pestaña (canalSel.rutas)
      canalPropio: true,
      proximo: true,                       // botón «Clientes hoy calculados para próximo mes» (D.proximo)
      otro: 'su farmer', listaOtro: 'la lista del farmer',   // clientes compartidos (r.cedidos)
      iCliente: 6, iEvaluado: 14,          // ruta del cliente en clientes[] y en evaluados[] (carpetas Maps y Clientes_ya_evaluados)
    },
    farmers: {
      datos: () => D.farmers, semana: () => D.farmers_semana, epica: () => epicaVigente('epica_farmers'),
      Uno: 'Farmer', uno: 'farmer', Varios: 'Farmers', varios: 'farmers', losVarios: 'los farmers', unUno: 'un farmer', estaUno: 'Este farmer',
      delUno: 'del farmer', cadaUno: 'cada farmer', clave: 'la clave', frecuencia: 'Farmer',
      quien: 'farmers', quienUno: 'farmer', colEpica: 'ÉPICA farmer',
      botonHoy: 'Impresión Hoy Farmers', tituloHoy: 'Farmers de hoy', archivoHoy: 'ICE_Farmers_Hoy',
      tituloDia: dia => `Lista de farmers del ${dia}`, archivoDia: 'ICE_Farmers', listaDias: 'Lista de farmers por día',
      nota: ' Cada cliente va con su farmer y se visita los días de su frecuencia Farmer (clave y frecuencia Farmer de JefaturasFrecuencia, /addjefaturas); la jefatura de cada farmer es la de la mayoría de sus clientes.',
      sinDatos: 'Esta publicación no trae los recorridos de los farmers: la base de jefaturas (JefaturasFrecuencia) no tiene las columnas de clave y frecuencia Farmer. Hay que volver a mandar el Excel de OBJETIVOS con /addjefaturas y publicar de nuevo.',
      panel: 'p-farmers-recorridos',      // dentro de la pestaña Farmers (farmersPestana)
      porCanal: 'farmers',                 // botón de canal de la pestaña Farmers (canalSel.farmers)
      carpetaUnica: 'Farmers',             // ZIP sin carpeta por jefatura: un farmer abarca varias
      proximo: true,                       // el mismo botón de próximo mes que Preventa
      otro: 'su preventa', listaOtro: 'la lista de la preventa',
      iCliente: 19, iEvaluado: 15,         // clave de farmer del cliente en clientes[] y en evaluados[]
    },
  };
  // Farmers, vista Zona y cercanos (crearVistaCercanos): sus PDF agregan los cercanos
  VISTAS_RUTA.cercanos = { ...VISTAS_RUTA.farmers, panel: 'p-farmers-cercanos', cercanos: true, nota: '', proximo: false,
    botonHoy: 'Impresión Hoy Farmers y cercanos', tituloHoy: 'Farmers y cercanos de hoy', archivoHoy: 'ICE_Farmers_Cercanos_Hoy',
    tituloDia: dia => `Farmers y cercanos del ${dia}`, archivoDia: 'ICE_Farmers_Cercanos', listaDias: 'Lista con cercanos por día' };
  let vistasRuta = {};
  // Clientes que el mismo día visitan su preventa y su farmer (_reparto_compartidos en publica_ice.py)
  const AYUDA_COMPARTIDOS = '<b>Clientes compartidos entre preventa y farmer:</b> un cliente prioridad 1, 2 o 3 que el mismo día visitan su preventa y su farmer va en la lista de solo uno de los dos, para que ese día no vayan los dos al mismo: la primera vez que coinciden en la semana se reparten <b>mitad y mitad</b> (por tipo: si son 10 P1, 5 y 5) y, si vuelven a coincidir en la misma semana, se cambian (cada quien lleva los que la vez anterior llevó el otro).';
  // Carpetas Maps y Clientes_ya_evaluados del ZIP (pdfRutas)
  const AYUDA_MAPS_EVALUADOS = V => `También van la carpeta <b>Maps</b>, con <b>un Excel por ${esc(V.uno)}</b> con todo su universo ICE (prioridad 1, 2, 3 y no prioritarios, de todos sus días) listo para subirlo a Google My Maps: SAP, cliente, dirección, código postal, Latitude, Longitude, prioridad, frecuencia, último ICE, cuántas veces lo han evaluado, si lo evaluaron el mes anterior y si ya lo evaluaron este mes, lo que más le afectó, si tuvo ÉPICA de ${esc(V.quien)} este mes (calificación y fecha; la más reciente si después se la volvieron a hacer) y si tuvo NG o FDF; y la carpeta <b>Clientes_ya_evaluados</b>, con <b>un PDF por ${esc(V.uno)}</b>: sus clientes ya evaluados en ${esc(D.mes)} con su calificación, lo que más le quitó y su ÉPICA y, abajo, por canal (Home Market y On Premise), su promedio ICE, una gráfica con el promedio de cada submétrica y qué parte falló de cada submétrica que quitó puntos (reporte ICE completo). Estas dos carpetas traen ${V.carpetaUnica ? `todos los ${esc(V.varios)}, no solo los del día` : `todas las ${esc(V.varios)} de la jefatura, no solo las del día`}.`;
  // SAP de una ruta que ese día lleva el otro grupo (r.cedidos), solo los del canal elegido
  const canalSap = s => porSapCliente[s] ? porSapCliente[s][18] : null;
  const cedidosDe = rutas => rutas.reduce((a, r) => a + (r.cedidos || []).length, 0);

  // Un color por ruta (ángulo dorado), sin rojos: el rojo es prioridad 1
  function colorRuta(i) {
    const h = 25 + (i * 137.508) % 310, s = 0.55, l = 0.42;
    const f = n => { const k = (n + h / 30) % 12, a = s * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
    return `rgb(${f(0)},${f(8)},${f(4)})`;
  }

  const cuentaTipos = puntos => puntos.reduce((a, p) => { a[p[4]] = (a[p[4]] || 0) + 1; return a; }, {});

  // Tipo de un cliente calculado para el próximo mes (D.proximo.clientes[sap] = [tipo,
  // puntos, meses con ICE]); sin ese dato se queda con el de este mes
  const tipoProximo = (sap, tipo) => { const x = D.proximo && D.proximo.clientes[sap]; return x ? x[0] : tipo; };
  // Tipo de este mes de un cliente del universo (0 si no es ICE)
  const tipoActual = sap => porSapCliente[sap] ? porSapCliente[sap][4] : 0;
  const textoDia = dia => dia === 'manana' ? 'mañana' : 'hoy';
  // «▲ era P3» / «▼ era P1» al lado del tipo del próximo mes cuando cambia
  function cambioTipo(tipo, antes) {
    if (!antes || !tipo || antes === tipo) return '';
    const sube = tipo < antes;
    return ` <span class="prio-cambio ${sube ? 'sube' : 'baja'}" title="${sube ? 'Sube' : 'Baja'}: en ${esc(D.mes)} es ${esc(PRIO[antes].nombre)}">${sube ? '▲' : '▼'} era ${PRIO[antes].corto}</span>`;
  }

  // Fila de la tabla de clientes de una ruta (detalle de una ruta o de un farmer).
  // `antes`: tipo de este mes, cuando la tabla muestra el del próximo mes; ese mes aún no
  // empieza, así que nadie tiene ICE ni ÉPICA de ese mes y la evaluación de este mes, si
  // la hubo, ya es su último ICE
  function filaClienteRuta(p, k, antes = null) {
    const [, , sap, nombre, tipo] = p;
    const c = porSapCliente[sap], prox = antes != null;
    const ev = !prox && porSapEval[sap];
    const uv = c ? (prox ? ultimaVisita(c) : c[10] ? [c[10], c[11]] : null) : null;
    const ultimo = uv ? `${dec1(uv[1])} <span class="muted">(${esc(fechaCorta(uv[0]))})</span>` : '<span class="muted">—</span>';
    return `<tr><td class="izq">${k}</td><td class="izq${antes != null ? ' nowrap' : ''}"><span class="prio ${PRIO[tipo].clase}">${PRIO[tipo].corto}</span>${antes != null ? cambioTipo(tipo, antes) : ''}</td>
      <td class="izq">${esc(sap)}</td><td class="izq">${esc(nombre)}</td><td class="izq">${c ? esc(c[13]) : ''}</td>
      <td>${tipo ? ultimo : ''}</td><td>${ev ? dec1(ev[0][6]) : tipo ? '<span class="muted">—</span>' : ''}</td>
      <td class="izq">${tipo ? (prox ? EPICA_PENDIENTE : textoEpica(sap)) : ''}</td></tr>`;
  }

  // Vista de la pestaña `id` ('rutas' = Preventa o 'farmers'): se arma la primera
  // vez que se abre; quitar() borra su mapa al cambiar de unidad (administrador)
  function crearVistaRuta(id) {
    const V = VISTAS_RUTA[id], I = n => id + n;   // ids de la vista: rutasMapa, farmersMapa...
    let mapa = null, capa = null, capaEtiq = null, grupos = [], diaSel = 'hoy', Rdia = null;

    // Letrero con el código de cada ruta (en el centro de sus clientes), solo al acercar el mapa
    function pintarEtiquetas() {
      if ($(I('Etiquetas')).checked && mapa.getZoom() >= ZOOM_ETIQUETAS) capaEtiq.addTo(mapa);
      else mapa.removeLayer(capaEtiq);
    }

    function abrir() {
      const panel = (V.panel && $(V.panel)) || $('p-' + id);
      if (mapa) { setTimeout(() => mapa.invalidateSize(), 50); return; }
      const datos = V.datos();
      if (!datos) {
        panel.innerHTML = seccion(V.Varios, '', `<p class="ice-nota">${esc(V.sinDatos || 'Esta publicación no trae estos datos.')}</p>`);
        return;
      }
      const H = datos.hoy, M = datos.manana, S = V.semana();
      const canal = V.canalPropio ? botonCanal(V, I('Canal'), `Por omisión van <b>todos los canales</b>. Con <b>On Premise</b> o <b>Home Market</b>, el mapa, la lista y los PDF (el de hoy y los de cada día) quedan solo con los clientes de ese canal: prioridad 1, 2 y 3 de cada ruta (y los no ICE, si los incluyes).`) : '';
      panel.innerHTML = `
      ${canal ? `<div class="ice-subpestanas farmers-barra">${canal}</div>` : ''}
      <div class="mapa-barra">
        <div class="mapa-controles">
          <div class="rutas-acciones">
            <button type="button" class="ice-btn rojo" data-pdf="hoy">${svgIcono('imprimir')}${esc(V.botonHoy)}</button>
          </div>
          <label class="ice-check"><input type="checkbox" id="${I('PdfTodos')}"> Incluir a los clientes no ICE en la impresión de hoy</label>
        </div>
        <div class="rutas-acciones rutas-semana" role="group" aria-label="${esc(V.listaDias)} de la semana">
          <span class="poli-rutas-tit">${esc(V.listaDias)}:</span>
          ${(S ? S.dias : []).map((d, i) => `<button type="button" class="ice-btn sec" data-pdf-dia="${i}">${svgIcono('imprimir')}${esc(d.dia)}${d.hoy ? ' · hoy' : d.dia === M.dia ? ' · mañana' : ''}</button>`).join('')}
        </div>
        <p class="mapa-ayuda">${V.carpetaUnica ? `Cada botón baja un <b>ZIP con una sola carpeta, ${esc(V.carpetaUnica)}</b> (no se separa por jefatura: un ${esc(V.uno)} abarca varias). Dentro: ` : 'Cada botón baja un <b>ZIP con una carpeta por jefatura</b>, para mandarle a cada jefatura lo suyo. Dentro de cada una: '}la carpeta <b>PDFs_de_clientes_de_hoy</b> (con un botón de otro día, <b>PDFs_de_clientes_del_lunes</b>, etc.), con <b>un PDF por ${esc(V.uno)}</b> para que cada ${esc(V.quienUno)} se lleve su hoja; la carpeta <b>Tablas_PNG</b>, con la tabla de cada ${esc(V.uno)} en imagen (para mandarla por chat), y <b>Todas_las_tablas.pdf</b>, con las hojas de ${V.carpetaUnica ? 'todos los' : 'todas sus'} ${esc(V.varios)} juntas (una hoja por ${esc(V.uno)}, con sus QR y semanas de prioridad 3), para imprimirlas de una vez, y un <b>Excel para Google My Maps</b> (Clientes_….xlsx) con los clientes de esas hojas: SAP, cliente, prioridad, visitas en meses anteriores, ${esc(V.uno)}, frecuencia, Latitude, Longitude, último ICE y lo que más le afectó. ${AYUDA_MAPS_EVALUADOS(V)} Todo sale con lo que elijas en los botones (día${V.porCanal ? ', canal' : ''}). En la hoja de cada ${esc(V.uno)} van los clientes <b>prioridad 1, 2 y 3</b> que visita ese día y que aún no tienen ICE en ${esc(D.mes)}, con su canal (On Premise o Home Market) y la submétrica que más puntos le quitó a cada uno en su última evaluación y, arriba, qué es cada tipo de cliente. Si cabe en la hoja, abajo va la <b>ubicación de los clientes prioridad 1 y 2</b>: nombre, SAP y un QR que abre su ubicación en Google Maps; debajo, si también cabe, las <b>semanas de los clientes prioridad 3</b>: SAP, nombre y la semana del mes en que más veces los ha evaluado el auditor. Los ya evaluados en el mes no se imprimen, ni los no prioritarios (sin ICE en ${esc(D.prioridad.ventana)}). En los PDF la ÉPICA del mes es la hecha por ${esc(V.quien)}; si después se la volvieron a hacer en el mes (brigadista, preventa o farmer), va la más reciente. En esta página se ve la de brigadistas.${esc(V.nota)} ${AYUDA_COMPARTIDOS}</p>
        ${tiposCliente(false)}
        <div class="mapa-controles">
          <div class="segmento" role="group" aria-label="Día de ${esc(V.losVarios)}">
            <button type="button" data-dia="hoy" aria-pressed="true">Hoy · ${esc(H.dia)} ${esc(fechaCorta(H.fecha))}</button>
            ${V.proximo && D.proximo ? `<button type="button" data-dia="proximo" aria-pressed="false" title="Los clientes de hoy con su tipo ya calculado para ${esc(D.proximo.mes)}">Clientes hoy calculados para próximo mes</button>` : ''}
            <button type="button" data-dia="manana" aria-pressed="false">Mañana · ${esc(M.dia)} ${esc(fechaCorta(M.fecha))}</button>
          </div>
          <div class="chips" aria-label="Simbología">
            ${[1, 2, 3, 4].map(p => `<span class="chip" style="cursor:default"><span class="punto-prio p${p}" aria-hidden="true"></span>${PRIO[p].nombre}</span>`).join('')}
            <span class="chip" style="cursor:default"><span class="punto-prio p0" aria-hidden="true"></span>No ICE (color ${esc(V.delUno)})</span>
          </div>
        </div>
        <p class="mapa-resumen" id="${I('Resumen')}" role="status"></p>
        ${V.proximo && D.proximo ? `<div class="proximo-nota" id="${I('Proximo')}" hidden></div>` : ''}
        <p class="mapa-ayuda" id="${I('PdfEstado')}" role="status" aria-live="polite"></p>
      </div>
      <div class="rutas-cuerpo">
        <div id="${I('Mapa')}" class="mapa"></div>
        <aside class="rutas-lista" aria-label="${esc(V.Varios)} del día">
          <input type="search" id="${I('Busca')}" placeholder="Buscar ${esc(V.uno)} o jefatura" aria-label="Buscar ${esc(V.uno)} o jefatura">
          <label class="ice-check"><input type="checkbox" id="${I('SoloIce')}"> Solo ${esc(V.varios)} con clientes ICE</label>
          <label class="ice-check"><input type="checkbox" id="${I('Etiquetas')}" checked> Etiquetas de ${esc(V.uno)} (al acercar el mapa)</label>
          <ul id="${I('Lista')}"></ul>
        </aside>
      </div>
      <section class="ruta-detalle" id="${I('Detalle')}"></section>`;
      mapa = L.map(I('Mapa'), { preferCanvas: true });
      capaBase(mapa);
      botonUbicacion(mapa);
      capa = L.layerGroup().addTo(mapa);
      capaEtiq = L.layerGroup();
      pintarDia('hoy');
      mapa.on('zoomend', pintarEtiquetas);

      panel.querySelectorAll('.segmento button[data-dia]').forEach(b => b.addEventListener('click', () => {
        panel.querySelectorAll('.segmento button[data-dia]').forEach(x => x.setAttribute('aria-pressed', x === b));
        pintarDia(b.dataset.dia);
      }));
      $(I('Busca')).addEventListener('input', filtrarLista);
      $(I('SoloIce')).addEventListener('change', filtrarLista);
      $(I('Etiquetas')).addEventListener('change', pintarEtiquetas);
      panel.querySelectorAll('[data-pdf], [data-pdf-dia]').forEach(b => b.addEventListener('click', () =>
        imprimir(V, b, $(I('PdfEstado')), $(I('PdfTodos')).checked)));
      if (V.canalPropio) alElegirCanal(V, I('Canal'), () => { $(I('PdfEstado')).textContent = ''; pintarDia(diaSel); });
    }

    function filtrarLista() {
      const q = normalizar($(I('Busca')).value), solo = $(I('SoloIce')).checked;
      const R = Rdia.rutas;
      document.querySelectorAll(`#${I('Lista')} li`).forEach((li, i) => {
        const r = R[i];
        li.hidden = (!!q && !normalizar(`${r.codigo} ${r.jefatura}`).includes(q)) || (solo && !r.puntos.some(p => p[4]));
      });
    }

    function pintarDia(dia) {
      diaSel = dia;
      const R = Rdia = rutasVista(V, dia), sel = canalVista(V);
      capa.clearLayers();
      capaEtiq.clearLayers();
      grupos = [];
      const rend = L.canvas({ padding: 0.4, tolerance: TACTIL ? 8 : 4 });
      const limites = [], marcadores = [], ice = [];
      const total = R.rutas.reduce((a, r) => a + r.puntos.length, 0);
      const tipos = cuentaTipos(R.rutas.flatMap(r => r.puntos));
      R.rutas.forEach((r, i) => {
        const color = colorRuta(i), coords = r.puntos.filter(p => p[0] != null).map(p => [p[0], p[1]]);
        const g = { r, color, limites: coords.length ? L.latLngBounds(coords) : null, linea: null };
        if (coords.length > 1) {
          g.linea = L.polyline(coords, { renderer: rend, color, weight: 2, opacity: 0.6 }).bindTooltip(`${esc(V.Uno)} ${esc(r.codigo)} · ${plural(r.puntos.length, 'cliente')}`, { sticky: true });
          g.linea.addTo(capa);
        }
        for (const p of r.puntos) {
          if (p[0] == null) continue;
          limites.push([p[0], p[1]]);
          if (p[4]) { ice.push({ p, r }); continue; }
          const m = L.circleMarker([p[0], p[1]], { renderer: rend, radius: 3.5, color: BLANCO, weight: 1, fillColor: color, fillOpacity: 1 })
            .bindPopup(() => popupRuta(p, r), { maxWidth: 320 });
          etiqueta(m, p[3], p[2]);
          m.addTo(capa);
          marcadores.push(m);
        }
        if (coords.length) {
          const c = coords.reduce((a, p) => [a[0] + p[0] / coords.length, a[1] + p[1] / coords.length], [0, 0]);
          L.marker(c, { interactive: false, keyboard: false,
            icon: L.divIcon({ className: 'ruta-etiqueta', html: `<span style="background:${color};color:${Graficas.tintaSobre(color)}">${esc(r.codigo)}</span>`, iconSize: null }) })
            .addTo(capaEtiq);
        }
        grupos.push(g);
      });
      // Los clientes ICE van encima de todo, con la prioridad 1 hasta arriba
      ice.sort((a, b) => b.p[4] - a.p[4]).forEach(({ p, r }) => {
        const s = PRIO[p[4]];
        const m = L.circleMarker([p[0], p[1]], { renderer: rend, radius: s.radio, color: s.borde, weight: s.grosor, fillColor: s.relleno, fillOpacity: 1 })
          .bindPopup(() => popupRuta(p, r), { maxWidth: 320 });
        etiqueta(m, p[3], p[2]);
        m.addTo(capa);
        marcadores.push(m);
      });
      if (limites.length) mapa.fitBounds(limitesRobustos(limites).pad(0.04));
      else mapa.setView([19.38, -99.14], 11);
      mapa.off('click');
      toqueCercano(mapa, marcadores);
      pintarEtiquetas();

      const prox = dia === 'proximo';
      let suben = 0, bajan = 0;
      if (prox) for (const r of R.rutas) for (const p of r.puntos) {
        const a = tipoActual(p[2]);
        if (p[4] && a && p[4] < a) suben++;
        else if (p[4] && a && p[4] > a) bajan++;
      }
      $(I('Resumen')).innerHTML = `${esc(V.Varios)} que visitan el <b>${esc(R.dia.toLowerCase())} ${esc(fechaLarga(R.fecha))}</b> (frecuencia ${esc(V.frecuencia)} <b>${esc(R.letra)}</b>)${sel != null ? `, solo sus clientes <b>${esc(nombreCanalCorto(sel))}</b>` : ''}${prox ? `, con el tipo de cada cliente <b>calculado para ${esc(D.proximo.mes)}</b>` : ''}: <b>${num(R.rutas.length)}</b> ${esc(V.varios)} · <b>${num(total)}</b> clientes · ICE${prox ? ` en ${esc(D.proximo.mes)}` : ''}: <b>${num(tipos[1] || 0)}</b> prioridad 1, <b>${num(tipos[2] || 0)}</b> prioridad 2, <b>${num(tipos[3] || 0)}</b> prioridad 3 y <b>${num(tipos[4] || 0)}</b> no prioritarios.${cedidosDe(R.rutas) ? ` <b>${num(cedidosDe(R.rutas))}</b> clientes ICE que este día también visita ${esc(V.otro)} van en ${esc(V.listaOtro)} (se reparten mitad y mitad).` : ''}${prox ? ` Cambian de tipo <b>${num(suben + bajan)}</b>: <b>${num(suben)}</b> suben y <b>${num(bajan)}</b> bajan (en la lista de cada ${esc(V.uno)} se ve su tipo de ${esc(D.mes)}). Todos van <b>sin evaluar</b>: ${esc(D.proximo.mes)} aún no empieza.` : ''} Las líneas unen a los clientes de ${esc(V.cadaUno)}; al acercar el mapa aparece la etiqueta con ${esc(V.clave)} de ${esc(V.cadaUno)}.`;
      if ($(I('Proximo'))) {
        $(I('Proximo')).hidden = !prox;
        if (prox) {
          const P = D.proximo, T = P.tipos;
          $(I('Proximo')).innerHTML = `<p><b>Tipo calculado para ${esc(P.mes)}.</b> ${esc(P.formula)} Ya cuentan las evaluaciones ICE de ${esc(D.mes)} que trae el corte${P.corte ? ` del ${esc(P.corte)}` : ''}: quien se evaluó este mes sube y quien no se ha evaluado puede bajar. Como ${esc(P.mes)} aún no empieza, aquí todos los clientes ${esc(V.delUno)} aparecen <b>sin evaluar</b>, aunque ya tengan ICE en ${esc(D.mes)}: ICE y ÉPICA de ${esc(P.mes)} pendientes, y la evaluación de ${esc(D.mes)} queda como su último ICE. Es un adelanto: el tipo oficial se fija al iniciar ${esc(P.mes)} con el último corte de ${esc(D.mes)}. Las impresiones de arriba siguen con el tipo de ${esc(D.mes)} y sin los ya evaluados.</p>
            <p class="proximo-tipos">${[1, 2, 3, 4].map(t => `<span><span class="prio ${PRIO[t].clase}">${PRIO[t].corto}</span> ${esc(T[t][0])}</span>`).join('')}</p>`;
        }
      }
      $(I('Lista')).innerHTML = R.rutas.map((r, i) => {
        const t = cuentaTipos(r.puntos);
        return `<li><button type="button" class="ruta-item" data-i="${i}">
          <span class="ruta-sw" style="background:${grupos[i].color}" aria-hidden="true"></span>
          <span class="ruta-cod">${esc(r.codigo)}</span>
          <span class="ruta-conteo">${[1, 2, 3, 4].map(p => t[p] ? `<span class="prio p${p}" title="${PRIO[p].nombre}">${PRIO[p].corto} ${t[p]}</span>` : '').join('')}</span>
          <span class="ruta-info">${esc(r.jefatura || 'Sin jefatura')} · ${plural(r.puntos.length, 'cliente')}</span></button></li>`;
      }).join('') || `<li class="muted" style="padding:9px 6px">No hay ${esc(V.varios)}${sel != null ? ` con clientes ${esc(nombreCanalCorto(sel))}` : ''} este día.</li>`;
      document.querySelectorAll(`#${I('Lista')} .ruta-item`).forEach(b => b.addEventListener('click', () => elegirRuta(+b.dataset.i)));
      filtrarLista();
      $(I('Detalle')).innerHTML = `<p class="muted">Elige ${esc(V.unUno)} de la lista para ver sus clientes de ${textoDia(dia)}${prox ? ` con su tipo de ${esc(D.proximo.mes)}` : ''}.</p>`;
    }

    function popupRuta(p, r) {
      const [lat, lon, sap, nombre, tipo] = p;
      const c = porSapCliente[sap];
      // Con «próximo mes», la ficha como se verá ese mes: su tipo nuevo y sin evaluar
      const prox = diaSel === 'proximo' && D.proximo && D.proximo.clientes[sap];
      if (c) return popupCliente(c, '', null, prox || null).replace('<span class="pc-sap">', `<span>${esc(V.Uno)} ${esc(r.codigo)}</span><span class="pc-sap">`);
      return `<div class="pc"><div class="pc-cab p3"><b>${esc(nombre || 'Cliente sin nombre')}</b><span class="pc-sap">SAP <strong>${esc(sap)}</strong></span>
        <span>${esc(V.Uno)} ${esc(r.codigo)} · ${PRIO[tipo].nombre}</span></div>${enlacesMapa(lat, lon)}
        <dl class="pc-cuerpo">${fila('Jefatura', esc(r.jefatura))}</dl></div>`;
    }

    function elegirRuta(i) {
      document.querySelectorAll(`#${I('Lista')} .ruta-item`).forEach(b => b.setAttribute('aria-current', +b.dataset.i === i ? 'true' : 'false'));
      const g = grupos[i];
      if (g.limites) mapa.fitBounds(g.limites.pad(0.15));
      if (g.linea) {
        g.linea.setStyle({ weight: 6, opacity: 0.9 });
        setTimeout(() => g.linea && g.linea.setStyle({ weight: 2, opacity: 0.6 }), 1800);
      }
      detalleRuta(g.r);
    }

    function detalleRuta(r) {
      const ice = r.puntos.filter(p => p[4]).sort((a, b) => a[4] - b[4]);
      const otros = r.puntos.filter(p => !p[4]);
      const t = cuentaTipos(r.puntos);
      const cont = $(I('Detalle'));
      // Con «próximo mes» el tipo es el de ese mes y al lado va el de este mes si cambia
      const prox = diaSel === 'proximo' && D.proximo;
      const fila = (p, k) => filaClienteRuta(p, k, prox ? tipoActual(p[2]) : null);
      const cambian = prox ? ice.filter(p => tipoActual(p[2]) !== p[4]).length : 0;
      cont.innerHTML = `<div class="ruta-detalle-cab"><div>
          <h3>${esc(V.Uno)} ${esc(r.codigo)}</h3>
          <p>${esc(r.jefatura || 'Sin jefatura')} · ${plural(r.puntos.length, 'cliente')} ${textoDia(diaSel)} · ICE${prox ? ` en ${esc(D.proximo.mes)}` : ''}: ${num(t[1] || 0)} P1, ${num(t[2] || 0)} P2, ${num(t[3] || 0)} P3, ${num(t[4] || 0)} NP${(r.cedidos || []).length ? ` · ${plural(r.cedidos.length, `compartido va`, `compartidos van`)} en ${esc(V.listaOtro)}` : ''}${prox ? ` · cambian de tipo ${num(cambian)} · todos sin evaluar: ${esc(D.proximo.mes)} aún no empieza` : ''}</p></div>
          ${otros.length ? `<button type="button" class="ice-btn sec" id="${I('VerOtros')}" aria-expanded="false">Ver los ${num(otros.length)} clientes no ICE</button>` : ''}</div>
        <div class="tabla-scroll"><table class="ice-tabla">
          <thead><tr><th class="izq">#</th><th class="izq">${prox ? `Tipo en ${esc(D.proximo.mes)}` : 'Tipo'}</th><th class="izq">SAP</th><th class="izq">Cliente</th><th class="izq">Dirección</th><th>Último ICE</th><th>ICE ${esc(prox ? D.proximo.mes : D.mes)}</th><th class="izq">ÉPICA ${prox ? `de ${esc(D.proximo.mes)}` : 'del mes'}</th></tr></thead>
          <tbody id="${I('Filas')}">${ice.length ? ice.map((p, k) => fila(p, k + 1)).join('') : `<tr><td class="izq muted" colspan="8">${esc(V.estaUno)} no tiene clientes ICE.</td></tr>`}</tbody>
        </table></div>`;
      const btn = $(I('VerOtros'));
      if (btn) btn.addEventListener('click', () => {
        const abierto = btn.getAttribute('aria-expanded') === 'true';
        btn.setAttribute('aria-expanded', !abierto);
        btn.textContent = abierto ? `Ver los ${num(otros.length)} clientes no ICE` : 'Ocultar clientes no ICE';
        $(I('Filas')).innerHTML = (ice.length ? ice.map((p, k) => fila(p, k + 1)).join('') : '') +
          (abierto ? '' : otros.map((p, k) => fila(p, ice.length + k + 1)).join(''));
      });
    }

    // Al cambiar el canal (Farmers) se vuelve a pintar el día que se está viendo
    return { abrir, refrescar() { if (mapa) pintarDia(diaSel); }, quitar() { if (mapa) mapa.remove(); mapa = null; } };
  }

  // ── Farmers: vistas Recorridos y Zona y cercanos ──────────────────────
  // Recorridos = crearVistaRuta('farmers'). Zona y cercanos = crearVistaCercanos():
  // por cada día de la semana, la zona de trabajo de cada farmer (polígono de su recorrido
  // del día y sus cercanos) y sus cercanos: 4 P1 y 4 P2 libres ese día (sin preventa,
  // brigadistas ni otro farmer) y los P3 de la semana que caen en la zona
  // (farmers_semana.dias[].zonas, _zonas_farmers en publica_ice.py).
  let farmersSub = 'recorridos';

  // Botón de canal de Farmers: null = todos los canales; si no, el índice del canal en
  // D.canales ('Traditional' = Home Market). Lo respetan la pantalla y los PDF de las dos
  // vistas: solo quedan los clientes de ese canal (P1, P2, P3 y cercanos) y los cercanos
  // se escogen solo entre los de ese canal (farmers_semana.dias[].zonas_canal).
  // Preventa tiene su propio botón (canalSel.rutas), con los mismos efectos en sus rutas y PDF.
  const canalSel = { rutas: null, farmers: null };
  const nombreCanalCorto = i => D.canales[i] === 'Traditional' ? 'Home Market' : D.canales[i];
  const canalVista = V => V.porCanal && canalSel[V.porCanal] != null ? canalSel[V.porCanal] : null;
  // ¿La publicación trae el canal de cada punto? (antes del 22-nov Preventa no lo traía)
  const conCanales = V => D.clientes.length > 0 && D.clientes[0].length > 18 && !!V.datos()
    && ['hoy', 'manana'].every(d => V.datos()[d].rutas.every(r => r.canales));
  // Botón de canal (Todos, On Premise, Home Market) de una vista; null si no hay datos de canal
  function botonCanal(V, id, texto) {
    if (!conCanales(V)) return '';
    const sel = canalSel[V.porCanal];
    const opciones = [[null, 'Todos los canales'], ...['On Premise', 'Traditional'].map(c => [D.canales.indexOf(c), c === 'Traditional' ? 'Home Market' : c])];
    return `<div class="farmers-canal"><span class="poli-rutas-tit">Canal:</span>
      <div class="segmento" id="${id}" role="group" aria-label="Canal de los clientes de la pestaña ${esc(V.Varios === 'Rutas' ? 'Preventa' : V.Varios)}">
        ${opciones.map(([i, n]) => `<button type="button" data-canal="${i == null ? '' : i}" aria-pressed="${i === sel}">${esc(n)}</button>`).join('')}
      </div></div>
      <p class="mapa-ayuda farmers-canal-ayuda">${texto}</p>`;
  }
  function alElegirCanal(V, id, refrescar) {
    if (!$(id)) return;
    $(id).addEventListener('click', e => {
      const b = e.target.closest('[data-canal]');
      if (!b) return;
      canalSel[V.porCanal] = b.dataset.canal === '' ? null : +b.dataset.canal;
      $(id).querySelectorAll('[data-canal]').forEach(x => x.setAttribute('aria-pressed', x === b));
      refrescar();
    });
  }

  // Rutas de hoy o de mañana de una vista (D.rutas.hoy, D.farmers.hoy...), solo con los
  // clientes del canal elegido (rutas[].canales: canal de cada punto)
  function rutasVista(V, dia) {
    let R = V.datos()[dia === 'proximo' ? 'hoy' : dia];
    const sel = canalVista(V);
    // «Clientes hoy calculados para próximo mes»: las rutas de hoy con el tipo de cada
    // cliente ICE ya calculado para el mes siguiente
    if (dia === 'proximo') R = { ...R, rutas: R.rutas.map(r => ({ ...r, puntos: r.puntos.map(p => p[4] ? [...p.slice(0, 4), tipoProximo(p[2], p[4]), ...p.slice(5)] : p) })) };
    if (sel == null) return R;
    return { ...R, rutas: R.rutas.map(r => ({ ...r, puntos: r.puntos.filter((p, k) => r.canales[k] === sel),
                                              cedidos: (r.cedidos || []).filter(s => canalSap(s) === sel) })).filter(r => r.puntos.length) };
  }

  function farmersPestana() {
    if (!D.farmers) { vistasRuta.farmers.abrir(); return; }   // aviso: la base no trae farmers
    const p = $('p-farmers');
    if (!$('farmersSub')) {
      p.innerHTML = `<div class="ice-subpestanas farmers-barra"><div class="segmento" id="farmersSub" role="group" aria-label="Vista de la pestaña Farmers">
          <button type="button" data-sub="recorridos" aria-pressed="true">Recorridos</button>
          <button type="button" data-sub="cercanos" aria-pressed="false">Zona y clientes cercanos</button></div>
          ${botonCanal(VISTAS_RUTA.farmers, 'farmersCanal', 'Con <b>On Premise</b> o <b>Home Market</b>, el mapa, la lista y los PDF de las dos vistas quedan solo con los clientes de ese canal: prioridad 1, 2 y 3 de cada recorrido y, en Zona y clientes cercanos, sus cercanos, que se escogen solo entre los de ese canal.')}</div>
        <div id="p-farmers-recorridos"></div><div id="p-farmers-cercanos" hidden></div>`;
      $('farmersSub').addEventListener('click', e => {
        const b = e.target.closest('[data-sub]');
        if (b) { farmersSub = b.dataset.sub; farmersPestana(); }
      });
      alElegirCanal(VISTAS_RUTA.farmers, 'farmersCanal', () => { vistasRuta.farmers.refrescar(); vistasRuta.cercanos.refrescar(); });
    }
    $('farmersSub').querySelectorAll('[data-sub]').forEach(b => b.setAttribute('aria-pressed', b.dataset.sub === farmersSub));
    $('p-farmers-recorridos').hidden = farmersSub !== 'recorridos';
    $('p-farmers-cercanos').hidden = farmersSub !== 'cercanos';
    vistasRuta[farmersSub === 'recorridos' ? 'farmers' : 'cercanos'].abrir();
  }

  const esCercano = p => p.length > 5;     // [lat, lon, sap, nombre, tipo, metros a la ruta]

  function filaCercano(p, k) {
    const [, , sap, nombre, tipo, metros] = p;
    const c = porSapCliente[sap], u = c && c[17];
    const ultimo = c && c[10] ? `${dec1(c[11])} <span class="muted">(${esc(fechaCorta(c[10]))})</span>` : '<span class="muted">—</span>';
    return `<tr><td class="izq">C${k}</td><td class="izq"><span class="prio ${PRIO[tipo].clase}">${PRIO[tipo].corto}</span></td>
      <td class="izq">${esc(sap)}</td><td class="izq">${esc(nombre)}</td><td class="izq">${c ? esc(c[13]) : ''}</td>
      <td>${num(metros)} m</td><td>${ultimo}</td><td class="izq">${u ? esc(nombrePeor(u)) : '<span class="muted">—</span>'}</td>
      <td class="izq">${textoEpica(sap)}</td></tr>`;
  }

  function crearVistaCercanos() {
    const V = VISTAS_RUTA.cercanos, I = n => 'cercanos' + n;
    let mapa = null, capa = null, capaEtiq = null, grupos = [], R = null, diaI = 0;

    function pintarEtiquetas() {
      if ($(I('Etiquetas')).checked && mapa.getZoom() >= ZOOM_ETIQUETAS) capaEtiq.addTo(mapa);
      else mapa.removeLayer(capaEtiq);
    }

    function abrir() {
      const panel = $(V.panel);
      if (mapa) { setTimeout(() => mapa.invalidateSize(), 50); return; }
      const S = V.semana(), K = D.farmers_zonas_criterio;
      if (!S || !S.dias.length || !S.dias.every(d => d.zonas) || !K) {
        panel.innerHTML = seccion('Zona y clientes cercanos', '', '<p class="ice-nota">Esta publicación no trae las zonas de los farmers: no se pudieron armar. Se reintenta en la siguiente publicación.</p>');
        return;
      }
      const iHoy = S.dias.findIndex(d => d.hoy), M = D.farmers.manana;
      panel.innerHTML = `
      <div class="mapa-barra">
        ${iHoy >= 0 ? `<div class="mapa-controles"><div class="rutas-acciones">
          <button type="button" class="ice-btn rojo" data-pdf="hoy">${svgIcono('imprimir')}${esc(V.botonHoy)}</button></div></div>` : ''}
        <div class="rutas-acciones rutas-semana" role="group" aria-label="${esc(V.listaDias)} de la semana">
          <span class="poli-rutas-tit">${esc(V.listaDias)}:</span>
          ${S.dias.map((d, i) => `<button type="button" class="ice-btn sec" data-pdf-dia="${i}">${svgIcono('imprimir')}${esc(d.dia)}${d.hoy ? ' · hoy' : d.dia === M.dia ? ' · mañana' : ''}</button>`).join('')}
        </div>
        <p class="mapa-ayuda">La idea es que, el mismo día, cada farmer trabaje <b>otra sección además de su recorrido</b>. A cada farmer, cada día, se le asignan <b>${num(K.p1)} clientes prioridad 1 y ${num(K.p2)} prioridad 2</b> que aún no tienen ICE en ${esc(D.mes)} y que <b>ese día no visita la preventa (su frecuencia), un brigadista (su listado del día) ni otro farmer</b> (◆ en el mapa): los más cercanos a su recorrido, a no más de ${num(K.margen_max)} m (si ni así llega, se queda con los que haya); nunca clientes de su propio recorrido. Su <b>zona de trabajo</b> (línea punteada) es el polígono que encierra su recorrido del día y esos clientes; si en ella hay <b>clientes prioridad 3 cuya semana a evaluar es la de ese día</b> (la semana del mes en que más se les ha evaluado), también se le asignan, hasta ${num(K.p3)}. Se reparten de lo más cercano a lo más lejano <b>de su recorrido</b> (el camino que une a sus clientes en orden), así ningún cliente se repite: cada uno va con el farmer que pasa más cerca de él. Con el botón de canal se buscan solo entre los de ese canal. Cada botón baja un <b>ZIP con una sola carpeta, Farmers</b> (no se separa por jefatura: un farmer abarca varias) y, dentro, la carpeta <b>PDFs_de_clientes_de_hoy</b> (o del día que elijas) con <b>un PDF por farmer</b>, la carpeta <b>Tablas_PNG</b> con sus tablas en imagen, <b>Todas_las_tablas.pdf</b> con las hojas de todos los farmers juntas (una hoja por farmer, con sus QR y semanas de prioridad 3) y un <b>Excel para Google My Maps</b> (Clientes_….xlsx) con los clientes de esas hojas y sus cercanos. ${AYUDA_MAPS_EVALUADOS(V)} Cada PDF lleva sus clientes prioridad 1, 2 y 3 del día (con su canal, On Premise o Home Market) y, aparte, sus <b>clientes cercanos, aclarando que están cerca de su ruta pero no en ella</b>; la ubicación con QR también los incluye (si no caben todos los QR en la hoja, van al menos los de los cercanos). En los PDF la ÉPICA del mes es solo la hecha por farmers; en esta página se ve la de brigadistas.</p>
        ${tiposCliente(false)}
        <div class="mapa-controles">
          <div class="segmento dias" role="group" aria-label="Día en el mapa">
            ${S.dias.map((d, i) => `<button type="button" data-dia="${i}" aria-pressed="${i === (iHoy >= 0 ? iHoy : 0)}">${esc(d.dia)}${d.hoy ? ' · hoy' : ''}</button>`).join('')}
          </div>
          <div class="chips" aria-label="Simbología">
            ${[1, 2, 3].map(p => `<span class="chip" style="cursor:default"><span class="punto-prio p${p}" aria-hidden="true"></span>${PRIO[p].nombre}</span>`).join('')}
            <span class="chip" style="cursor:default"><span class="punto-cercano p1" aria-hidden="true"></span>Cercano P1</span>
            <span class="chip" style="cursor:default"><span class="punto-cercano p2" aria-hidden="true"></span>Cercano P2</span>
            <span class="chip" style="cursor:default"><span class="punto-cercano p3" aria-hidden="true"></span>Cercano P3</span>
            <span class="chip" style="cursor:default"><span class="zona-muestra" aria-hidden="true"></span>Zona de trabajo</span>
          </div>
        </div>
        <p class="mapa-resumen" id="${I('Resumen')}" role="status"></p>
        <p class="mapa-ayuda" id="${I('PdfEstado')}" role="status" aria-live="polite"></p>
      </div>
      <div class="rutas-cuerpo">
        <div id="${I('Mapa')}" class="mapa"></div>
        <aside class="rutas-lista" aria-label="Farmers del día">
          <input type="search" id="${I('Busca')}" placeholder="Buscar farmer o jefatura" aria-label="Buscar farmer o jefatura">
          <label class="ice-check"><input type="checkbox" id="${I('Solo')}"> Solo farmers con clientes cercanos</label>
          <label class="ice-check"><input type="checkbox" id="${I('Etiquetas')}" checked> Etiquetas de farmer (al acercar el mapa)</label>
          <ul id="${I('Lista')}"></ul>
        </aside>
      </div>
      <section class="ruta-detalle" id="${I('Detalle')}"></section>`;
      mapa = L.map(I('Mapa'), { preferCanvas: true });
      capaBase(mapa);
      botonUbicacion(mapa);
      capa = L.layerGroup().addTo(mapa);
      capaEtiq = L.layerGroup();
      pintarDia(iHoy >= 0 ? iHoy : 0);
      mapa.on('zoomend', pintarEtiquetas);
      panel.querySelectorAll('.segmento [data-dia]').forEach(b => b.addEventListener('click', () => {
        panel.querySelectorAll('.segmento [data-dia]').forEach(x => x.setAttribute('aria-pressed', x === b));
        pintarDia(+b.dataset.dia);
      }));
      $(I('Busca')).addEventListener('input', filtrarLista);
      $(I('Solo')).addEventListener('change', filtrarLista);
      $(I('Etiquetas')).addEventListener('change', pintarEtiquetas);
      panel.querySelectorAll('[data-pdf], [data-pdf-dia]').forEach(b => b.addEventListener('click', () =>
        imprimir(V, b, $(I('PdfEstado')), false)));
    }

    function filtrarLista() {
      const q = normalizar($(I('Busca')).value), solo = $(I('Solo')).checked;
      document.querySelectorAll(`#${I('Lista')} li`).forEach((li, i) => {
        const r = R.rutas[i];
        if (!r) return;
        li.hidden = (!!q && !normalizar(`${r.codigo} ${r.jefatura}`).includes(q)) || (solo && !r.cercanos.length);
      });
    }

    function pintarDia(i) {
      const S = V.semana(), d = S.dias[i], sel = canalVista(V);
      diaI = i;
      R = rutasDeSemana(V, i);
      capa.clearLayers();
      capaEtiq.clearLayers();
      grupos = [];
      const rend = L.canvas({ padding: 0.4, tolerance: TACTIL ? 8 : 4 });
      // Recorrido completo de cada farmer ese día (todas sus paradas, en orden)
      const lineas = {};
      for (const [k, , orden] of d.rutas || []) lineas[S.rutas[k].codigo] = orden.map(j => S.rutas[k].puntos[j]);
      const limites = [], marcadores = [], ice = [], cerc = [];
      R.rutas.forEach((r, k) => {
        const color = colorRuta(k), linea = lineas[r.codigo] || [];
        const g = { r, color, limites: null };
        if (r.poligono) {
          const pol = L.polygon(r.poligono, { renderer: rend, color, weight: 1.6, opacity: 0.9, dashArray: '6 4', fillColor: color, fillOpacity: 0.1 })
            .bindPopup(() => popupZona(r), { maxWidth: 300 }).addTo(capa);
          g.limites = pol.getBounds();
          for (const p of r.poligono) limites.push(p);
        }
        if (linea.length > 1) L.polyline(linea, { renderer: rend, color, weight: 2, opacity: 0.65, interactive: false }).addTo(capa);
        for (const p of linea) L.circleMarker(p, { renderer: rend, radius: 2.5, color: BLANCO, weight: 0.8, fillColor: color, fillOpacity: 1, interactive: false }).addTo(capa);
        for (const p of r.puntos) if (p[0] != null) ice.push({ p, r });
        for (const p of r.cercanos) if (p[0] != null) cerc.push({ p, r, color });
        const centro = linea.length ? linea : (r.poligono || []);
        if (centro.length) {
          const c = centro.reduce((a, p) => [a[0] + p[0] / centro.length, a[1] + p[1] / centro.length], [0, 0]);
          L.marker(c, { interactive: false, keyboard: false,
            icon: L.divIcon({ className: 'ruta-etiqueta', html: `<span style="background:${color};color:${Graficas.tintaSobre(color)}">${esc(r.codigo)}</span>`, iconSize: null }) })
            .addTo(capaEtiq);
        }
        grupos.push(g);
      });
      // Clientes P1–P3 de los recorridos y, encima, los cercanos (◆)
      ice.sort((a, b) => b.p[4] - a.p[4]).forEach(({ p, r }) => {
        const s = PRIO[p[4]];
        const m = L.circleMarker([p[0], p[1]], { renderer: rend, radius: s.radio, color: s.borde, weight: s.grosor, fillColor: s.relleno, fillOpacity: 1 })
          .bindPopup(() => popupRecorrido(p, r), { maxWidth: 320 });
        etiqueta(m, p[3], p[2]);
        m.addTo(capa);
        marcadores.push(m);
      });
      cerc.forEach(({ p, r, color }) => {
        const m = L.marker([p[0], p[1]], { zIndexOffset: 1000, keyboard: false,
          icon: L.divIcon({ className: 'cercano-icono', html: `<span class="cercano-rombo p${p[4]}" style="--c:${color}"></span>`, iconSize: [18, 18], iconAnchor: [9, 9] }) })
          .bindPopup(() => popupCercano(p, r), { maxWidth: 320 });
        etiqueta(m, p[3], p[2]);
        m.addTo(capa);
        marcadores.push(m);
      });
      if (limites.length) mapa.fitBounds(limitesRobustos(limites).pad(0.04));
      else mapa.setView([19.38, -99.14], 11);
      mapa.off('click');
      toqueCercano(mapa, marcadores);
      pintarEtiquetas();

      const tipos = cuentaTipos(R.rutas.flatMap(r => r.puntos)), tc = cuentaTipos(R.rutas.flatMap(r => r.cercanos));
      const nc = (tc[1] || 0) + (tc[2] || 0) + (tc[3] || 0), con = R.rutas.filter(r => r.cercanos.length).length;
      $(I('Resumen')).innerHTML = `Zonas de los farmers del <b>${esc(R.dia.toLowerCase())} ${esc(fechaLarga(R.fecha))}</b> (frecuencia Farmer <b>${esc(R.letra)}</b>)${sel != null ? `, solo clientes <b>${esc(nombreCanalCorto(sel))}</b>` : ''}: <b>${num(R.rutas.length)}</b> farmers · ICE en sus recorridos: <b>${num(tipos[1] || 0)}</b> prioridad 1, <b>${num(tipos[2] || 0)}</b> prioridad 2 y <b>${num(tipos[3] || 0)}</b> prioridad 3 · <b>${num(nc)}</b> clientes cercanos (<b>${num(tc[1] || 0)}</b> P1, <b>${num(tc[2] || 0)}</b> P2 y <b>${num(tc[3] || 0)}</b> P3) para <b>${num(con)}</b> de ellos. Las líneas punteadas son la zona de cada farmer y la línea continua su recorrido del día.`;
      $(I('Lista')).innerHTML = R.rutas.map((r, k) => {
        const t = cuentaTipos(r.puntos);
        return `<li><button type="button" class="ruta-item" data-i="${k}">
          <span class="ruta-sw" style="background:${grupos[k].color}" aria-hidden="true"></span>
          <span class="ruta-cod">${esc(r.codigo)}</span>
          <span class="ruta-conteo">${[1, 2, 3].map(p => t[p] ? `<span class="prio p${p}" title="${PRIO[p].nombre}">${PRIO[p].corto} ${t[p]}</span>` : '').join('')}${r.cercanos.length ? `<span class="prio cercano" title="Clientes cercanos a su ruta">◆ ${r.cercanos.length}</span>` : ''}</span>
          <span class="ruta-info">${esc(r.jefatura || 'Sin jefatura')} · ${plural(r.total, 'cliente')}${r.cercanos.length ? ` · cercanos hasta ${num(r.margen)} m` : ''}</span></button></li>`;
      }).join('') || '<li class="muted" style="padding:9px 6px">No hay farmers este día.</li>';
      document.querySelectorAll(`#${I('Lista')} .ruta-item`).forEach(b => b.addEventListener('click', () => elegir(+b.dataset.i)));
      filtrarLista();
      $(I('Detalle')).innerHTML = `<p class="muted">Elige un farmer de la lista para ver sus clientes del ${esc(R.dia.toLowerCase())} y los cercanos a su ruta.</p>`;
    }

    function popupZona(r) {
      const t = cuentaTipos(r.puntos);
      return `<div class="pc"><div class="pc-cab p3"><b>Zona de trabajo de ${esc(r.codigo)}</b><span>${esc(R.dia)} · ${esc(nombreJefatura(r.jefatura || SIN_JEFATURA))}</span></div>
        <dl class="pc-cuerpo">${fila('Recorrido del día', plural(r.total, 'cliente'))}${r.cercanos.length ? fila('Cercano más lejano', `a ${num(r.margen)} m de su recorrido`) : ''}
          ${fila('ICE del recorrido', `P1 ${num(t[1] || 0)} · P2 ${num(t[2] || 0)} · P3 ${num(t[3] || 0)}`)}${fila('Clientes cercanos', num(r.cercanos.length))}</dl></div>`;
    }

    function popupRecorrido(p, r) {
      const c = porSapCliente[p[2]];
      if (c) return popupCliente(c).replace('<span class="pc-sap">', `<span>Farmer ${esc(r.codigo)}</span><span class="pc-sap">`);
      return `<div class="pc"><div class="pc-cab p3"><b>${esc(p[3] || 'Cliente sin nombre')}</b><span class="pc-sap">SAP <strong>${esc(p[2])}</strong></span><span>Farmer ${esc(r.codigo)}</span></div>${enlacesMapa(p[0], p[1])}</div>`;
    }

    function popupCercano(p, r) {
      const c = porSapCliente[p[2]];
      const nota = `<p class="pc-nota"><b>Cercano a la ruta de ${esc(r.codigo)}</b> (a ${num(p[5])} m de su recorrido del ${esc(R.dia.toLowerCase())}): no está en su ruta y ese día no lo visita la preventa, un brigadista ni otro farmer.</p>`;
      return c ? popupCliente(c, nota) : `<div class="pc"><div class="pc-cab p3"><b>${esc(p[3] || 'Cliente sin nombre')}</b><span class="pc-sap">SAP <strong>${esc(p[2])}</strong></span></div>${enlacesMapa(p[0], p[1])}${nota}</div>`;
    }

    function elegir(k) {
      document.querySelectorAll(`#${I('Lista')} .ruta-item`).forEach(b => b.setAttribute('aria-current', +b.dataset.i === k ? 'true' : 'false'));
      const g = grupos[k];
      if (g.limites) mapa.fitBounds(g.limites.pad(0.08));
      const r = g.r, ice = r.puntos.slice().sort((a, b) => a[4] - b[4]), t = cuentaTipos(r.puntos);
      $(I('Detalle')).innerHTML = `<div class="ruta-detalle-cab"><div>
          <h3>Farmer ${esc(r.codigo)}</h3>
          <p>${esc(r.jefatura || 'Sin jefatura')} · ${plural(r.total, 'cliente')} el ${esc(R.dia.toLowerCase())} · ICE: ${num(t[1] || 0)} P1, ${num(t[2] || 0)} P2, ${num(t[3] || 0)} P3 · ${plural(r.cercanos.length, 'cliente cercano', 'clientes cercanos')}${r.cercanos.length ? ` (hasta ${num(r.margen)} m)` : ''}</p></div></div>
        <div class="tabla-scroll"><table class="ice-tabla">
          <thead><tr><th class="izq">#</th><th class="izq">Tipo</th><th class="izq">SAP</th><th class="izq">Cliente</th><th class="izq">Dirección</th><th>Último ICE</th><th>ICE ${esc(D.mes)}</th><th class="izq">ÉPICA del mes</th></tr></thead>
          <tbody>${ice.length ? ice.map((p, j) => filaClienteRuta(p, j + 1)).join('') : `<tr><td class="izq muted" colspan="8">Este farmer no tiene clientes${canalVista(V) != null ? ` ${esc(nombreCanalCorto(canalVista(V)))}` : ''} prioridad 1, 2 o 3 este día.</td></tr>`}</tbody>
        </table></div>
        <h4 class="cercanos-tit">Clientes cercanos a su ruta (no están en ella)</h4>
        <div class="tabla-scroll"><table class="ice-tabla">
          <thead><tr><th class="izq">#</th><th class="izq">Tipo</th><th class="izq">SAP</th><th class="izq">Cliente</th><th class="izq">Dirección</th><th>A su recorrido</th><th>Último ICE</th><th class="izq">Le faltó</th><th class="izq">ÉPICA del mes</th></tr></thead>
          <tbody>${r.cercanos.length ? r.cercanos.map((p, j) => filaCercano(p, j + 1)).join('') : `<tr><td class="izq muted" colspan="9">No hay clientes${canalVista(V) != null ? ` ${esc(nombreCanalCorto(canalVista(V)))}` : ''} prioridad 1 o 2 sin ICE y libres ese día (sin preventa, brigadistas ni otro farmer) a menos de ${num(D.farmers_zonas_criterio.margen_max)} m de su recorrido.</td></tr>`}</tbody>
        </table></div>`;
    }

    return { abrir, refrescar() { if (mapa) pintarDia(diaI); }, quitar() { if (mapa) mapa.remove(); mapa = null; } };
  }

  // ── Impresiones (PDF) ─────────────────────────────────────────────────
  // Una hoja por ruta (o por farmer), para que cada quien se lleve la suya. Si una
  // ruta no cabe sigue en otra hoja, con el mismo encabezado. ctx.V = la vista
  // (VISTAS_RUTA) de la que sale el PDF: textos y ÉPICA de su grupo.
  const PDF_M = 32, PDF_FILA = 16;
  const SIN_JEFATURA = 'Sin jefatura';     // igual que SIN_ZONA de Programas/publica_ice.py
  const nombreJefatura = j => j === SIN_JEFATURA ? j : `Jefatura ${j}`;

  // ctx.rutaPaginas: ruta de cada hoja (para el pie)
  function documentoRutas(V, titulo) {
    const doc = new PDF.Documento({ titulo: `${titulo} · ${D.unidad}` });
    const ctx = { doc, y: 0, titulo, rutaPaginas: [], V };
    doc.pie((n, total) => {
      const ruta = ctx.rutaPaginas[n - 1];
      let hoja = '';
      if (ruta != null) {
        const suyas = ctx.rutaPaginas.filter(r => r === ruta).length;
        const k = ctx.rutaPaginas.slice(0, n).filter(r => r === ruta).length;
        hoja = ` · ${V.Uno.toUpperCase()} ${ruta} (HOJA ${k} DE ${suyas})`;
      }
      doc.linea(PDF_M, doc.H - 30, doc.W - PDF_M, doc.H - 30, { color: GRIS, grosor: 0.5 });
      doc.texto(PDF_M, doc.H - 19, `BRIGADAS VDM · ${titulo.toUpperCase()} · UNIDAD ${D.unidad.toUpperCase()}${hoja}`, { tam: 6.5, color: GRIS_OSC, max: doc.W - 2 * PDF_M - 90 });
      doc.texto(doc.W - PDF_M, doc.H - 19, `Página ${n} de ${total}`, { tam: 6.5, color: GRIS_OSC, alinear: 'der' });
    });
    return ctx;
  }

  function insigniaPdf(doc, x, y, tipo) {
    const s = PRIO[tipo];
    if (tipo) doc.circulo(x + 4, y - 3, 3.6, { relleno: s.relleno, borde: tipo >= 3 ? GRIS_OSC : s.relleno, grosor: 1.2 });
    doc.texto(x + 11, y, s.corto, { tam: 7.5, negrita: true, color: NEGRO });
  }

  // Franja, unidad, título del PDF y día: lo primero de cada hoja
  function cabezaHoja(ctx, R) {
    const { doc } = ctx;
    doc.pagina();
    doc.rect(0, 0, doc.W, 8, { relleno: ROJO });
    doc.texto(PDF_M, 25, `REPORTE ICE · UNIDAD ${D.unidad.toUpperCase()} · ${ctx.titulo.toUpperCase()}`, { tam: 7.5, negrita: true, color: GRIS_OSC, max: doc.W - 2 * PDF_M - 210 });
    doc.texto(doc.W - PDF_M, 25, `${R.dia} ${fechaLarga(R.fecha)} · frecuencia ${ctx.V.frecuencia} ${R.letra}`, { tam: 8, color: NEGRO, alinear: 'der' });
  }

  // Encabezado de la hoja de una ruta (h = {codigo, jefatura, resumen}), con qué
  // es cada tipo de cliente (los criterios de tiposCliente)
  function hojaRuta(ctx, R, h, sigue) {
    const { doc, V } = ctx, ancho = doc.W - 2 * PDF_M;
    cabezaHoja(ctx, R);
    ctx.rutaPaginas[doc.paginas.length - 1] = h.codigo;
    const w = doc.texto(PDF_M, 50, `${V.Uno.toUpperCase()} ${h.codigo}`, { tam: 20, negrita: true, color: ROJO });
    if (sigue) doc.texto(PDF_M + w + 8, 50, '(continuación)', { tam: 9, color: GRIS_OSC });
    doc.texto(doc.W - PDF_M, 50, nombreJefatura(h.jefatura).toUpperCase(), { tam: 11, negrita: true, color: NEGRO, alinear: 'der', max: 240 });
    doc.texto(PDF_M, 65, h.resumen, { tam: 8.5, color: NEGRO, max: ancho });
    ctx.y = cajaTipos(ctx, 73);
  }

  // Qué es cada tipo de cliente (los criterios de tiposCliente) y qué dicen las columnas
  // Más le quitó y ÉPICA, desde y; devuelve la y de abajo
  function cajaTipos(ctx, y) {
    const { doc, V } = ctx, ancho = doc.W - 2 * PDF_M;
    const tipos = [1, 2, 3].map(p => [p, textoTipo(D.prioridad.tipos[p])]);
    doc.rect(PDF_M, y, ancho, 54, { relleno: '#F4F4F4' });
    const wt = doc.texto(PDF_M + 8, y + 11, 'QUÉ ES CADA TIPO DE CLIENTE', { tam: 6.5, negrita: true, color: GRIS_OSC });
    doc.texto(PDF_M + 16 + wt, y + 11, D.prioridad.formula, { tam: 6.5, color: GRIS_OSC, max: ancho - 24 - wt });
    tipos.forEach(([p, texto], i) => {
      const yy = y + 23 + i * 11.5;
      insigniaPdf(doc, PDF_M + 8, yy, p);
      const wn = doc.texto(PDF_M + 34, yy, `${PRIO[p].nombre}:`, { tam: 8, negrita: true, color: NEGRO });
      doc.texto(PDF_M + 38 + wn, yy, texto, { tam: 8, color: NEGRO, max: ancho - 46 - wn });
    });
    y += 54 + 4;
    for (const linea of PDF.renglones(notaColumnas(V), ancho, 7)) {
      y += 9;
      doc.texto(PDF_M, y, linea, { tam: 7, color: GRIS_OSC });
    }
    return y + 8;
  }
  const notaColumnas = V => `Más le quitó: la submétrica que más puntos le quitó en su última evaluación ICE. ${V.colEpica}: la ÉPICA de ${D.mes} hecha por ${V.quien}; si después se la volvieron a hacer en el mes (brigadista, preventa o farmer), la más reciente${epicaAl() ? ` (datos al ${fechaLarga(epicaAl())})` : ''}, con calificación y fecha (en verde si no tuvo incidencias y en rojo si tuvo alguna), o Pendiente. ${notaNgFdf()}`;
  const notaNgFdf = () => `NG y FDF: el triángulo de advertencia marca que esa ÉPICA tuvo NoGeo (se levantó a más de ${num(D.no_geo_metros || 20)} m del cliente) o posible foto de foto.`;

  // Tabla con cortes de hoja: hojaNueva() abre la siguiente y se repiten los encabezados.
  // alto: alto de cada renglón (PDF_FILA si no se da; el ranking Top / Bottom lo baja para que
  // cada grupo quepa en su hoja); con renglones bajos la letra baja de 8 a 7
  function tablaPdf(ctx, columnas, filas, hojaNueva, alto = PDF_FILA) {
    const { doc } = ctx, limite = doc.H - 42, base = alto * 11 / 16, tam = alto < 13 ? 7 : 8;
    // c.partir: el título se parte en hasta 3 renglones (pegados abajo) en vez de recortarse
    const CAB_RENGLON = 7.5;
    const titulos = columnas.map(c => {
      const t = c.literal ? c.titulo : c.titulo.toUpperCase(), max = c.ancho - 6 - (c.integral ? 8 : 0);
      if (!c.partir) return [t];
      const r = PDF.renglones(t, max, 6.5, true);
      return r.length > 3 ? [...r.slice(0, 2), r.slice(2).join(' ')] : r;
    });
    const extra = (Math.max(...titulos.map(t => t.length)) - 1) * CAB_RENGLON;
    const cabecera = () => {
      let x = PDF_M;
      columnas.forEach((c, j) => {
        // c.integral: el signo ∫ antes del título (se dibuja: las fuentes del PDF no lo traen)
        const der = c.alinear === 'der', dx = c.integral && !der ? 8 : 0, t = titulos[j];
        const y0 = ctx.y + 10 + extra - (t.length - 1) * CAB_RENGLON;
        t.forEach((r, n) => {
          const w = doc.texto(der ? x + c.ancho - 4 : x + 4 + dx, y0 + n * CAB_RENGLON, r, { tam: 6.5, negrita: true, color: GRIS_OSC, alinear: der ? 'der' : 'izq', max: c.ancho - 6 - (c.integral ? 8 : 0) });
          if (c.integral && n === 0) doc.integral(der ? x + c.ancho - 4 - w - 7 : x + 4, y0 + 1.5, 10, { color: GRIS_OSC });
        });
        x += c.ancho;
      });
      doc.linea(PDF_M, ctx.y + 14 + extra, doc.W - PDF_M, ctx.y + 14 + extra, { color: NEGRO, grosor: 0.8 });
      ctx.y += 15 + extra;
    };
    cabecera();
    filas.forEach((f, k) => {
      if (ctx.y + alto > limite) { hojaNueva(); cabecera(); }
      if (k % 2) doc.rect(PDF_M, ctx.y, doc.W - 2 * PDF_M, alto, { relleno: '#F4F4F4' });
      let x = PDF_M;
      columnas.forEach((c, j) => {
        const v = f[j];
        if (v && v.tipo != null) insigniaPdf(doc, x + 4, ctx.y + base, v.tipo);
        else if (v && v.aviso) doc.aviso(x + c.ancho / 2, ctx.y + alto - 3.5, Math.min(10, alto - 5));
        else if (v && v.palomita) doc.palomita(x + c.ancho / 2, ctx.y + alto - 3.5, Math.min(10, alto - 5.5));
        else {
          const t = v && typeof v === 'object' ? v : { texto: v };
          if (t.fondo) doc.rect(x, ctx.y, c.ancho, alto, { relleno: t.fondo });
          doc.texto(c.alinear === 'der' ? x + c.ancho - 4 : x + 4, ctx.y + base, t.texto == null ? '' : String(t.texto),
                    { tam, negrita: !!t.negrita, color: t.color || NEGRO, alinear: c.alinear === 'der' ? 'der' : 'izq', max: c.ancho - 7 });
        }
        x += c.ancho;
      });
      ctx.y += alto;
    });
    doc.linea(PDF_M, ctx.y, doc.W - PDF_M, ctx.y, { color: GRIS, grosor: 0.5 });
  }

  // Ubicación de clientes prioritarios: una tarjeta por cliente P1 y P2 de la hoja
  // con nombre, SAP y un QR que abre su ubicación en Google Maps. Va solo si caben
  // todas en lo que queda de la última hoja de la ruta; si no, no se pone.
  const QR_COLUMNAS = 3, QR_ALTO = 80, QR_SEP = 6;
  const urlUbicacion = (lat, lon) => `https://www.google.com/maps/search/?api=1&query=${(+lat).toFixed(6)},${(+lon).toFixed(6)}`;

  // Clientes con QR de ubicación: los P1 y P2 de la hoja y todos sus cercanos (P1, P2 o P3: no
  // están en su ruta). Lo usan el PDF y la tabla PNG de cada ruta
  const conUbicacion = puntos => puntos.filter(p => p[4] === 1 || p[4] === 2 || esCercano(p));
  const textoUbicacion = (lista, soloCercanos) => `${soloCercanos ? 'Clientes cercanos a tu ruta (no están en ella)'
    : `Clientes prioridad 1 y 2 de esta hoja${lista.some(esCercano) ? ' y tus clientes cercanos (los marcados CERCANO no están en tu ruta)' : ''}`}. Escanea el QR con la cámara del celular para abrir su ubicación en Google Maps.`;
  const cacheQr = new Map();
  function qrDe(lat, lon) {
    const url = urlUbicacion(lat, lon);
    if (!cacheQr.has(url)) cacheQr.set(url, QR.crear(url, { nivel: 'M' }));
    return cacheQr.get(url);
  }

  // soloCercanos: solo los clientes cercanos a la ruta (Farmers, Zona y cercanos)
  function ubicacionesPdf(ctx, puntos, soloCercanos = false) {
    const lista = conUbicacion(puntos);
    if (!lista.length) return false;
    const { doc } = ctx, ancho = doc.W - 2 * PDF_M, filas = Math.ceil(lista.length / QR_COLUMNAS);
    let y = ctx.y + 18;
    if (y + 30 + filas * (QR_ALTO + QR_SEP) - QR_SEP > doc.H - 42) return false;
    doc.rect(PDF_M, y, 4, 13, { relleno: ROJO });
    doc.texto(PDF_M + 10, y + 10.5, soloCercanos ? 'UBICACIÓN DE LOS CLIENTES CERCANOS' : 'UBICACIÓN DE CLIENTES PRIORITARIOS', { tam: 10.5, negrita: true, color: NEGRO });
    doc.texto(PDF_M, y + 24, textoUbicacion(lista, soloCercanos), { tam: 7, color: GRIS_OSC, max: ancho });
    y += 30;
    const w = (ancho - (QR_COLUMNAS - 1) * QR_SEP) / QR_COLUMNAS, lado = QR_ALTO - 8;
    lista.forEach((p, k) => {
      const x = PDF_M + (k % QR_COLUMNAS) * (w + QR_SEP), yy = y + Math.floor(k / QR_COLUMNAS) * (QR_ALTO + QR_SEP);
      doc.rect(x, yy, w, QR_ALTO, { borde: GRIS, grosor: 0.6 });
      if (p[0] != null && p[1] != null) doc.qr(x + 4, yy + 4, lado, qrDe(p[0], p[1]));
      else {
        doc.rect(x + 4, yy + 4, lado, lado, { relleno: '#F4F4F4' });
        doc.texto(x + 4 + lado / 2, yy + 4 + lado / 2 - 2, 'Sin', { tam: 7, color: GRIS_OSC, alinear: 'centro' });
        doc.texto(x + 4 + lado / 2, yy + 4 + lado / 2 + 7, 'coordenadas', { tam: 7, color: GRIS_OSC, alinear: 'centro' });
      }
      const tx = x + lado + 10, tw = w - lado - 14;
      insigniaPdf(doc, tx, yy + 15, p[4]);
      if (esCercano(p)) doc.texto(tx + 27, yy + 15, 'CERCANO', { tam: 6.5, negrita: true, color: ROJO });
      const nombre = PDF.renglones(p[3] || 'Cliente sin nombre', tw, 8, true);
      nombre.slice(0, 3).forEach((linea, i) => {
        const resto = i === 2 && nombre.length > 3 ? nombre.slice(2).join(' ') : linea;
        doc.texto(tx, yy + 30 + i * 10, resto, { tam: 8, negrita: true, color: NEGRO, max: tw });
      });
      doc.texto(tx, yy + QR_ALTO - 9, `SAP ${p[2]}`, { tam: 8, color: NEGRO, max: tw });
    });
    ctx.y = y + filas * (QR_ALTO + QR_SEP) - QR_SEP;
    return true;
  }

  // Semanas de clientes prioridad 3: SAP, nombre y la semana del mes en que más veces
  // lo ha evaluado el auditor (la de la pestaña Semanas). Va debajo de los QR (o de la
  // tabla, si los QR no cupieron), en dos columnas para que ocupe la mitad de alto, y
  // solo si cabe completa en lo que queda de la última hoja de la ruta; si no, no se pone.
  // Anchos: el SAP de 10 dígitos en negritas y el encabezado «SEMANA MÁS EVALUADA»; lo demás es del nombre
  const P3_FILA = 13, P3_SEP = 14, P3_ANCHO_SAP = 52, P3_ANCHO_SEMANA = 89;

  // Clientes prioridad 3 de la hoja (con sus cercanos P3) ordenados por la semana en que más se evalúan
  const listaSemanasP3 = puntos => puntos.filter(p => p[4] === 3)
    .map((p, k) => ({ p, k, s: (porSapCliente[p[2]] || [])[14] || null }))
    .sort((a, b) => (a.s || 9) - (b.s || 9) || a.k - b.k);
  const nombreSemanas = p => `${p[3] || 'Cliente sin nombre'}${esCercano(p) ? ' (cercano)' : ''}`;
  // Semana de la fecha de la hoja, días de cada semana del mes y la nota de la sección
  function infoSemanas(R) {
    const f = partes(R.fecha), semHoja = semanaDe(f.d), finMes = new Date(f.a, f.m, 0).getDate();
    return { semHoja, dias: { 1: '1–7', 2: '8–14', 3: '15–21', 4: `22–${finMes}` },
             nota: `Semana del mes en que más veces lo ha evaluado el auditor (si hay empate, la de su visita más reciente). ` +
                   `El ${R.dia.toLowerCase()} ${f.d} de ${MESES[f.m - 1]} es semana ${semHoja}: esos van en negritas.` };
  }

  function semanasP3Pdf(ctx, puntos, R) {
    const lista = listaSemanasP3(puntos);
    if (!lista.length) return false;
    const { doc } = ctx, ancho = doc.W - 2 * PDF_M;
    const { semHoja, dias, nota: textoNota } = infoSemanas(R);
    const nota = PDF.renglones(textoNota, ancho, 7);
    const filas = Math.ceil(lista.length / 2);
    let y = ctx.y + 18;
    const ty = y + 24 + (nota.length - 1) * 9 + 6;
    if (ty + 15 + filas * P3_FILA > doc.H - 42) return false;
    doc.rect(PDF_M, y, 4, 13, { relleno: ROJO });
    doc.texto(PDF_M + 10, y + 10.5, 'SEMANAS DE CLIENTES PRIORIDAD 3', { tam: 10.5, negrita: true, color: NEGRO });
    nota.forEach((linea, i) => doc.texto(PDF_M, y + 24 + i * 9, linea, { tam: 7, color: GRIS_OSC }));
    // Dos bloques lado a lado: primero se llena el izquierdo
    const w = (ancho - P3_SEP) / 2, columnas = [['SAP', P3_ANCHO_SAP], ['Cliente', w - P3_ANCHO_SAP - P3_ANCHO_SEMANA], ['Semana más evaluada', P3_ANCHO_SEMANA]];
    const bloques = [lista.slice(0, filas), lista.slice(filas)].filter(b => b.length);
    bloques.forEach((bloque, b) => {
      const x0 = PDF_M + b * (w + P3_SEP);
      let x = x0;
      for (const [titulo, a] of columnas) {
        doc.texto(x + 4, ty + 10, titulo.toUpperCase(), { tam: 6.5, negrita: true, color: GRIS_OSC, max: a - 6 });
        x += a;
      }
      doc.linea(x0, ty + 14, x0 + w, ty + 14, { color: NEGRO, grosor: 0.8 });
      let yy = ty + 15;
      bloque.forEach(({ p, s }, k) => {
        if (k % 2) doc.rect(x0, yy, w, P3_FILA, { relleno: '#F4F4F4' });
        const negrita = s === semHoja, valores = [p[2], nombreSemanas(p), s ? `${s} (días ${dias[s]})` : 'Sin fecha'];
        let xc = x0;
        columnas.forEach(([, a], j) => {
          doc.texto(xc + 4, yy + 9.3, String(valores[j]), { tam: 8, negrita, color: s || j < 2 ? NEGRO : GRIS_OSC, max: a - 7 });
          xc += a;
        });
        yy += P3_FILA;
      });
      doc.linea(x0, yy, x0 + w, yy, { color: GRIS, grosor: 0.5 });
    });
    ctx.y = ty + 15 + filas * P3_FILA;
    return true;
  }

  // En los PDF imprimibles la ÉPICA del mes es la del grupo de la vista (preventa en los de
  // Preventa y farmers en los de Farmers) o, si después se la volvieron a hacer, la más
  // reciente (epicaVigente); en pantalla, la de brigadistas
  const epicaAl = () => D.epica_base_corte || D.epica_corte;

  // ÉPICA del mes en los listados (e = [fecha, calificación, NoGeo, foto de foto, ...]): calificación
  // y fecha en verde si no tuvo incidencias y en rojo si tuvo NoGeo o foto de foto (que van aparte,
  // en las columnas NG y FDF con el triángulo de advertencia); sin ÉPICA, Pendiente
  const VERDE_EPICA = '#1B7A33', ROJO_EPICA = '#C40000';
  function celdaEpica(e) {
    if (!e) return { texto: 'Pendiente', negrita: true, color: GRIS_OSC };
    return { texto: `${dec1(e[1])} · ${ddmm(e[0])}`, negrita: true, color: e[2] || e[3] ? ROJO_EPICA : VERDE_EPICA };
  }
  const celdaNg = e => e && e[2] ? { aviso: true } : '';
  const celdaFdf = e => e && e[3] ? { aviso: true } : '';
  // Las tres columnas de la ÉPICA de una fila (vacías si no va ÉPICA)
  const columnasEpica = (V, sap) => { const e = V.epica()[sap]; return [celdaEpica(e), celdaNg(e), celdaFdf(e)]; };

  // Día de la semana (índice en rutas_semana.dias o farmers_semana.dias) con la forma de
  // D.rutas.hoy: sus clientes P1, P2 y P3
  function rutasDeSemana(V, i) {
    const d = V.semana().dias[i], base = partes(D.hoy), sel = canalVista(V);
    let f = new Date(base.a, base.m - 1, base.d);
    for (let k = 0; k < 7 && DIAS[f.getDay()] !== d.dia; k++) f.setDate(f.getDate() + 1);
    const fecha = `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`;
    const punto = s => { const c = porSapCliente[s]; return [c ? c[2] : null, c ? c[3] : null, s, c ? c[1] : '', c ? c[4] : 3]; };
    // Con el botón de canal de Farmers: solo los clientes de ese canal (clientes[18]) y el
    // total de clientes de cada farmer es el de ese canal (dias[].canales_total)
    const okCanal = s => sel == null || (!!porSapCliente[s] && porSapCliente[s][18] === sel);
    const totalDe = (codigo, total) => sel == null || !d.canales_total ? total : (d.canales_total[codigo] || [])[sel] || 0;
    // 5.º elemento: los SAP compartidos que ese día lleva el otro grupo (preventa o farmer)
    let rutas = d.ice.map(([codigo, jefatura, total, saps, cedidos]) => ({ codigo, jefatura, total: totalDe(codigo, total), puntos: saps.filter(okCanal).map(punto),
                                                                         cedidos: (cedidos || []).filter(okCanal) }));
    if (V.cercanos) {
      // Vista Zona y cercanos: todos los farmers del día (aunque no traigan P1–P3), con
      // su zona y sus cercanos [lat, lon, sap, nombre, tipo, metros a la ruta]; con un
      // canal elegido, las zonas y cercanos escogidos solo entre los de ese canal
      const por = Object.fromEntries(rutas.map(r => [r.codigo, r]));
      const zonas = sel != null && d.zonas_canal ? d.zonas_canal[D.canales[sel]] : d.zonas;
      for (const [codigo, jefatura, total, margen, poligono, cerc] of zonas || []) {
        const r = por[codigo] || (por[codigo] = { codigo, jefatura, total: totalDe(codigo, total), puntos: [] });
        Object.assign(r, { margen, poligono, cercanos: cerc.filter(([s]) => okCanal(s)).map(([s, metros]) => punto(s).concat([metros])) });
      }
      rutas = Object.values(por).sort((a, b) => a.codigo < b.codigo ? -1 : a.codigo > b.codigo ? 1 : 0);
      for (const r of rutas) r.cercanos = r.cercanos || [];
    } else if (sel != null) rutas = rutas.filter(r => r.puntos.length);
    return { dia: d.dia, letra: d.letra, fecha, rutas };
  }

  // Clientes cercanos a la ruta que no están en ella (Farmers, vista Zona y cercanos): su
  // propia tabla debajo de la de la ruta, con cortes de hoja como la principal
  function notaCercanos(V, R, h) {
    const canal = canalVista(V) != null ? ` ${nombreCanalCorto(canalVista(V))}` : '';
    const K = D.farmers_zonas_criterio, sem = semanaDe(partes(R.fecha).d);
    return `Para trabajar otra sección el mismo día: clientes${canal} sin ICE en ${D.mes} que el ${R.dia.toLowerCase()} no visitan la preventa, los brigadistas ni otro farmer. ` +
      `Hasta ${num(K.p1)} prioridad 1 y ${num(K.p2)} prioridad 2, los más cercanos a tu recorrido (a no más de ${num(K.margen_max)} m), y los prioridad 3 de la semana ${sem} que caen en tu zona de trabajo (hasta ${num(K.p3)}). ` +
      `No están en tu ruta. A tu ruta: distancia al camino que une a tus clientes en orden.`;
  }
  // png: ancho de la columna en la tabla PNG (js/tablas-png.js), en píxeles a escala 1
  const columnasCercanos = V => [
    { titulo: '#', ancho: 20, png: 40 }, { titulo: 'Tipo', ancho: 28, png: 60 }, { titulo: 'SAP', ancho: 52, png: 108 },
    { titulo: 'Cliente', ancho: 84, png: 196 }, { titulo: 'Canal', ancho: 52, png: 112 }, { titulo: 'Dirección', ancho: 62, png: 160 },
    { titulo: 'A tu ruta', ancho: 42, alinear: 'der', png: 84 }, { titulo: 'Últ. ICE', ancho: 34, alinear: 'der', png: 78 },
    { titulo: 'Más le quitó', ancho: 60, png: 148 }, { titulo: V.colEpica, ancho: 68, png: 168 },
    { titulo: 'NG', ancho: 22, png: 56 }, { titulo: 'FDF', ancho: 24, png: 60 }];
  function filasCercanos(V, cerc) {
    return cerc.map((p, k) => {
      const c = porSapCliente[p[2]], u = c && c[17];
      return [`C${k + 1}`, { tipo: p[4] }, p[2], p[3], canalPdf(p[2]), c ? c[13] : '', `${num(p[5])} m`, c && c[11] != null ? dec1(c[11]) : '',
              u ? { texto: cortoPeor(u), negrita: u[4] != null } : '', ...columnasEpica(V, p[2])];
    });
  }

  function cercanosPdf(ctx, R, h, filas) {
    const { doc, V } = ctx, ancho = doc.W - 2 * PDF_M;
    const nota = PDF.renglones(notaCercanos(V, R, h), ancho, 7);
    const alto = 18 + 24 + (nota.length - 1) * 9 + 6 + 15 + PDF_FILA;
    if (ctx.y + alto > doc.H - 42) hojaRuta(ctx, R, h, true);
    const y = ctx.y + 18;
    doc.rect(PDF_M, y, 4, 13, { relleno: ROJO });
    doc.texto(PDF_M + 10, y + 10.5, 'CLIENTES CERCANOS A TU RUTA (NO ESTÁN EN ELLA)', { tam: 10.5, negrita: true, color: NEGRO });
    nota.forEach((linea, i) => doc.texto(PDF_M, y + 24 + i * 9, linea, { tam: 7, color: GRIS_OSC }));
    ctx.y = y + 24 + (nota.length - 1) * 9 + 6;
    tablaPdf(ctx, columnasCercanos(V), filas, () => hojaRuta(ctx, R, h, true));
  }

  // Canal del cliente en los PDF (clientes[18]: Master Data o su último canal ICE)
  const canalPdf = sap => { const c = porSapCliente[sap]; return c && c[18] != null ? nombreCanalCorto(c[18]) : ''; };
  // Nombre de archivo o carpeta dentro del ZIP (sin acentos ni símbolos)
  const limpioArchivo = s => String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w.-]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '') || 'archivo';

  // ── Excel para Google My Maps (en los ZIP de Preventa, Farmers y Brigadistas) ──
  // Pedido del usuario (2026-12-03): muy sencillo, para que My Maps lo tome directo y se pueda trabajar
  // sobre él: una hoja, el encabezado en la primera fila y un cliente por fila, sin títulos ni
  // formatos; Latitude y Longitude en inglés para que My Maps reconozca solo la ubicación
  const columnasMyMaps = ruta => ['SAP', 'Cliente', 'Prioridad', 'Visitas en meses anteriores', ruta, 'Frecuencia',
    'Latitude', 'Longitude', 'Último ICE', 'Lo que más le afectó'].map((titulo, i) => ({ titulo, ancho: [12, 34, 10, 14, 14, 16, 12, 12, 10, 24][i] }));
  const dec1Num = v => v == null ? null : Math.round(Number(v + 'e1')) / 10;     // mitades arriba, como dec1
  // Fila de un cliente: visitas = sus evaluaciones ICE de antes de este mes (clientes[8] + [9]); último
  // ICE y lo que más le afectó = su última evaluación (`ice`: la calificación a mostrar, si es otra)
  function filaMyMaps(sap, nombre, tipo, lat, lon, ruta, frecuencia, ice) {
    const c = porSapCliente[sap], u = c && c[17];
    return [sap, nombre || (c ? c[1] : '') || '', tipo && PRIO[tipo] ? PRIO[tipo].corto : '', c ? (c[8] || 0) + (c[9] || 0) : null,
            ruta, frecuencia || '', lat, lon, dec1Num(ice !== undefined ? ice : c ? c[11] : null), u ? nombrePeor(u) : ''];
  }
  // Frecuencia del cliente con su preventa (ZPV, clientes[7]) o con su farmer (clientes[20])
  const frecuenciaDe = (V, sap) => { const c = porSapCliente[sap]; return c ? (V.frecuencia === 'ZPV' ? c[7] : c[20]) || '' : ''; };
  const nombreExcelMyMaps = (...partes) => `${limpioArchivo(['Clientes', ...partes].join('_'))}.xlsx`;

  // ── Carpetas Maps y Clientes_ya_evaluados del ZIP de Preventa y Farmers ──
  // Pedido del usuario (2026-12-05). En cada carpeta de jefatura (Farmers: en su carpeta única) y
  // para TODAS las rutas (o farmers) de la semana, no solo las que traen hoja ese día:
  //   Maps/                   un Excel por ruta con todo su universo ICE para Google My Maps
  //   Clientes_ya_evaluados/  un PDF por ruta: cómo les fue a sus clientes ya evaluados en el mes
  // Ruta de un cliente: su ruta de preventa o su clave de farmer (V.iCliente en clientes[],
  // V.iEvaluado en evaluados[]: la de la Master Data). Con el botón de canal, solo ese canal.
  const textoRuta = (V, v) => String(v == null ? '' : v).trim() || (V.frecuencia === 'ZPV' ? 'Sin ruta' : '');
  const rutaDeCliente = (V, c) => textoRuta(V, c[V.iCliente]);
  const rutaDeEvaluado = (V, e) => textoRuta(V, e[V.iEvaluado] != null ? e[V.iEvaluado] : (porSapCliente[e[0]] || [])[V.iCliente]);

  // Todas las rutas (o farmers) de la semana con su jefatura: la del día del ZIP o, si ese día
  // no sale, la que más veces trae en la semana (como la hoja «Mis clientes ICE»)
  function jefaturaRutas(V, R) {
    const cuenta = new Map(), salida = new Map(), S = V.semana() || {};
    for (const d of S.dias || []) {
      // dias[].rutas trae todas las rutas del día (con líneas); dias[].ice, solo las que llevan P1–P3
      const filas = d.rutas && S.rutas ? d.rutas.map(f => [(S.rutas[f[0]] || {}).codigo, f[1]]) : d.ice || [];
      for (const [codigo, jef] of filas) {
        if (!codigo) continue;
        if (!cuenta.has(codigo)) cuenta.set(codigo, {});
        if (jef) cuenta.get(codigo)[jef] = (cuenta.get(codigo)[jef] || 0) + 1;
      }
    }
    for (const r of R.rutas) salida.set(r.codigo, r.jefatura || SIN_JEFATURA);
    for (const [codigo, x] of cuenta) {
      if (!salida.has(codigo)) salida.set(codigo, Object.keys(x).sort((a, b) => x[b] - x[a] || a.localeCompare(b))[0] || SIN_JEFATURA);
    }
    return salida;
  }

  // Excel de Maps: muy sencillo, para que My Maps lo tome directo (una hoja, el encabezado en la
  // primera fila, un cliente por fila; Latitude y Longitude en inglés para que reconozca solo la
  // ubicación). Todo su universo ICE: P1, P2, P3 y no prioritarios, de todos sus días.
  const TIPO_MAPS = { 1: 'P1', 2: 'P2', 3: 'P3', 4: 'No prioritario' };
  const columnasMaps = V => ['SAP', 'Cliente', 'Dirección', 'Código postal', 'Latitude', 'Longitude', 'Prioridad',
    `Frecuencia ${V.frecuencia}`, 'Último ICE', 'Veces evaluado en ICE', `¿Evaluado en ${D.prioridad.mes_anterior}?`,
    `¿Ya evaluado en ${D.mes}?`, 'Lo que más le afectó (último ICE)', `ÉPICA ${V.quienUno} en ${D.mes}`,
    'Calificación ÉPICA', 'Fecha ÉPICA', 'NG', 'FDF']
    .map((titulo, i) => ({ titulo, ancho: [12, 34, 36, 12, 12, 12, 14, 14, 10, 12, 16, 16, 26, 16, 12, 12, 8, 8][i] }));
  const fechaDma = iso => { const { a, m, d } = partes(iso); return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${a}`; };
  // Fila de un cliente (c de D.clientes). Último ICE y lo que más le afectó: su evaluación más
  // reciente (clientes[17], la de este mes si ya se evaluó); veces evaluado: las de meses
  // anteriores (clientes[8] + [9], todo el histórico) más las de este mes; ÉPICA: la del grupo
  // de la vista (preventa o farmers) o la más reciente si se la volvieron a hacer, como en los PDF
  function filaMaps(V, c) {
    const sap = c[0], u = c[17], evs = porSapEval[sap] || [], e = V.epica()[sap];
    return [sap, c[1] || '', c[13] || '', c[24] || '', c[2], c[3], TIPO_MAPS[c[4]] || '', frecuenciaDe(V, sap),
            dec1Num(u ? u[2] : null), (c[8] || 0) + (c[9] || 0) + evs.length, c[9] ? 'Sí' : 'No', evs.length ? 'Sí' : 'No',
            u ? nombrePeor(u) : 'Sin evaluaciones', e ? 'Sí' : 'No', e ? dec1Num(e[1]) : null, e ? fechaDma(e[0]) : '',
            e ? (e[2] ? 'Sí' : 'No') : '', e ? (e[3] ? 'Sí' : 'No') : ''];
  }
  // Por prioridad y nombre; los que no tienen coordenadas, al final (My Maps no los puede ubicar)
  const ordenMaps = lista => lista.slice().sort((a, b) => (a[2] == null || a[3] == null) - (b[2] == null || b[3] == null)
    || (a[4] || 9) - (b[4] || 9) || String(a[1] || '').localeCompare(String(b[1] || ''), 'es'));

  // ── PDF de clientes ya evaluados de una ruta ──
  // Sus evaluaciones ICE del mes (de cualquier día), de la calificación más baja a la más alta,
  // como las listas: tipo, SAP, cliente, canal, fecha, ICE en mapa de calor (como la hoja «Mis
  // clientes ICE»: verde 85+, naranja 70–84.9, rojo < 70), lo que más le quitó y la ÉPICA del
  // grupo de la vista. Abajo, por canal: el promedio ICE de la ruta, una gráfica de barras con el
  // promedio de cada submétrica (en rojo la que más puntos quita) y, de cada submétrica que quitó
  // puntos, qué partes fallaron: promedio de cada parte en las evaluaciones de la ruta que trae el
  // reporte ICE completo (D.desglose_completo, de FullICEHistorico.db, /addfullice).
  function mezclaRgb(a, b, t) {
    t = Math.max(0, Math.min(1, t));
    return `rgb(${[0, 1, 2].map(k => Math.round(a[k] + (b[k] - a[k]) * t)).join(',')})`;
  }
  function calorIce(v) {
    const r = dec1Num(v);
    if (r >= 85) return { fondo: mezclaRgb([40, 140, 60], [8, 84, 32], (r - 85) / 20), tinta: BLANCO };
    if (r >= 70) return { fondo: mezclaRgb([239, 108, 0], [255, 183, 77], (r - 70) / 15), tinta: NEGRO };
    return { fondo: mezclaRgb([244, 0, 0], [122, 0, 0], (70 - r) / 30), tinta: BLANCO };
  }
  // Puntos que quitó cada submétrica en una evaluación de D.evaluados: los oficiales de su
  // formato (checklist ICE) o, si no, los de los pesos estimados (como las fichas); null si no
  // trae dato o no cuenta en su formato
  function perdidosEv(e) {
    const ci = e[4], fecha = e[5], mets = e[7], fmt = e[16] || '';
    const perd = perdidosDe(ci, mets), conPts = IceChecklist.conPuntos(fecha);
    return mets.map((v, i) => {
      if (v == null || (conPts && IceChecklist.noAplica(ci, fmt, i))) return null;
      const inf = IceChecklist.info(ci, fmt, i, v, fecha);
      return inf ? inf.perdidos : perd[i];
    });
  }
  const promedio = vs => { const x = vs.filter(v => v != null); return x.length ? x.reduce((a, v) => a + v, 0) / x.length : null; };
  const peorEv = e => e[8] != null ? CORTO[D.metricas[e[8]].id] || D.metricas[e[8]].nombre
    : e[7].some(v => v != null) ? 'Todo al 100%' : 'Sin desglose';
  // Nombre de una parte del reporte completo sin repetir el de la parte de la que cuelga
  // («Precio CCNS SS Disponibilidad» bajo «Precio CCNS SS» → «Disponibilidad»)
  function nombreParte(nombre, padre) {
    if (!padre || !nombre.startsWith(padre) || nombre.length <= padre.length) return nombre;
    return nombre.slice(padre.length).replace(/^[\s\-–:]+/, '') || nombre;
  }

  // Partes de la submétrica i que fallaron en las evaluaciones `evs` (todas de un canal y con
  // reporte completo): las principales debajo de 100%, de la más baja a la más alta, y debajo de
  // cada una sus partes debajo de 100% (hasta 3, las más bajas). Los conteos (puertas) no van.
  // [{nombre, prom, nivel, peor}] o null si el reporte no trae partes de esa submétrica.
  const MAX_HIJAS = 3;
  function partesFallaron(S, i, evs) {
    const k = S.metricas.findIndex(m => m.i === i);
    if (k < 0 || !S.metricas[k].partes.length) return null;
    const partes = S.metricas[k].partes.map(([nombre, nivel, conteo], j) => {
      const vs = evs.map(e => { const v = S.clientes[e[0]][1][k]; return v ? v[1][j] : null; });
      return { nombre, nivel, conteo, j, prom: promedio(vs) };
    });
    // Padre de cada parte: la anterior más cercana con menos sangría
    partes.forEach((p, j) => { for (let q = j - 1; q >= 0 && p.nivel; q--) if (partes[q].nivel < p.nivel) { p.padre = partes[q]; break; } });
    const falla = p => !p.conteo && p.prom != null && dec1Num(p.prom) < 100;
    const principales = partes.filter(p => falla(p) && (!p.padre || !falla(p.padre))).sort((a, b) => a.prom - b.prom || a.j - b.j);
    const salida = [];
    principales.forEach((p, n) => {
      salida.push({ nombre: p.nombre, prom: p.prom, nivel: 0, peor: n === 0 });
      partes.filter(h => h.padre === p && falla(h)).sort((a, b) => a.prom - b.prom || a.j - b.j).slice(0, MAX_HIJAS)
        .forEach(h => salida.push({ nombre: nombreParte(h.nombre, p.nombre), prom: h.prom, nivel: 1 }));
    });
    return salida;
  }

  function pdfEvaluados(V, codigo, jefatura, evs) {
    const titulo = `Clientes ya evaluados en ${D.mes}`;
    const doc = new PDF.Documento({ titulo: `${titulo} · ${V.Uno} ${codigo} · ${D.unidad}` });
    const ancho = doc.W - 2 * PDF_M, limite = doc.H - 42;
    const ctx = { doc, y: 0, V };
    const corte = D.corte && D.corte.encuestas_hasta ? `evaluaciones hasta el ${fechaLarga(D.corte.encuestas_hasta)}` : '';
    doc.pie((n, total) => {
      doc.linea(PDF_M, doc.H - 30, doc.W - PDF_M, doc.H - 30, { color: GRIS, grosor: 0.5 });
      doc.texto(PDF_M, doc.H - 19, `BRIGADAS VDM · ICE · ${titulo.toUpperCase()} · UNIDAD ${D.unidad.toUpperCase()} · ${V.Uno.toUpperCase()} ${codigo}`, { tam: 6.5, color: GRIS_OSC, max: ancho - 90 });
      doc.texto(doc.W - PDF_M, doc.H - 19, `Página ${n} de ${total}`, { tam: 6.5, color: GRIS_OSC, alinear: 'der' });
    });
    const hoja = sigue => {
      doc.pagina();
      doc.rect(0, 0, doc.W, 8, { relleno: ROJO });
      doc.texto(PDF_M, 25, `REPORTE ICE · UNIDAD ${D.unidad.toUpperCase()} · ${titulo.toUpperCase()}`, { tam: 7.5, negrita: true, color: GRIS_OSC, max: ancho - 200 });
      if (corte) doc.texto(doc.W - PDF_M, 25, corte, { tam: 8, color: NEGRO, alinear: 'der', max: 195 });
      const w = doc.texto(PDF_M, 50, `${V.Uno.toUpperCase()} ${codigo}`, { tam: 20, negrita: true, color: ROJO });
      if (sigue) doc.texto(PDF_M + w + 8, 50, '(continuación)', { tam: 9, color: GRIS_OSC });
      doc.texto(doc.W - PDF_M, 50, nombreJefatura(jefatura).toUpperCase(), { tam: 11, negrita: true, color: NEGRO, alinear: 'der', max: 240 });
      ctx.y = 58;
    };
    const asegurar = alto => { if (ctx.y + alto > limite) hoja(true); };
    const notas = (texto, tam = 7) => {
      for (const linea of PDF.renglones(texto, ancho, tam)) {
        asegurar(tam + 3);
        ctx.y += tam + 2;
        doc.texto(PDF_M, ctx.y, linea, { tam, color: GRIS_OSC });
      }
    };
    // Título de sección con la franja roja (como los de las hojas de ruta)
    const seccion = (texto, alto) => {
      asegurar(30 + alto);
      ctx.y += 16;
      doc.rect(PDF_M, ctx.y, 4, 13, { relleno: ROJO });
      doc.texto(PDF_M + 10, ctx.y + 10.5, texto, { tam: 10.5, negrita: true, color: NEGRO, max: ancho - 10 });
      ctx.y += 14;
    };

    // De la calificación más baja a la más alta
    const lista = evs.slice().sort((a, b) => (a[6] == null) - (b[6] == null) || a[6] - b[6] || String(a[5]).localeCompare(String(b[5])));
    const saps = new Set(lista.map(e => e[0])), t = {};
    for (const s of saps) { const e = lista.find(x => x[0] === s), k = e[11] || 0; t[k] = (t[k] || 0) + 1; }
    const conEpica = [...saps].filter(s => V.epica()[s]).length;
    const prom = promedio(lista.map(e => e[6]));
    hoja(false);
    doc.texto(PDF_M, ctx.y + 7, `${plural(saps.size, 'cliente evaluado', 'clientes evaluados')} en ${D.mes}${lista.length > saps.size ? ` (${num(lista.length)} evaluaciones)` : ''}` +
      ` (P1 ${t[1] || 0} · P2 ${t[2] || 0} · P3 ${t[3] || 0} · NP ${t[4] || 0}${t[0] ? ` · fuera del universo ${t[0]}` : ''}) · promedio ICE ${dec1(prom)}` +
      ` · con ${V.colEpica}: ${num(conEpica)} de ${num(saps.size)}`, { tam: 8.5, color: NEGRO, max: ancho });
    ctx.y += 9;
    notas(`ICE: su calificación de ${D.mes} (verde 85 o más, naranja de 70 a 84.9, rojo menos de 70), de la más baja a la más alta. ` +
      `Más le quitó: la submétrica que más puntos le quitó en esa evaluación. ${V.colEpica}: la ÉPICA de ${D.mes} hecha por ${V.quien}; si después se la volvieron a hacer en el mes (brigadista, preventa o farmer), la más reciente` +
      `${epicaAl() ? ` (datos al ${fechaLarga(epicaAl())})` : ''}, con calificación y fecha (en verde si no tuvo incidencias y en rojo si tuvo alguna), o Sin ÉPICA. ${notaNgFdf()}`);
    ctx.y += 6;
    const columnas = [{ titulo: '#', ancho: 18 }, { titulo: 'Tipo', ancho: 28 }, { titulo: 'SAP', ancho: 52 }, { titulo: 'Cliente', ancho: 118 },
                      { titulo: 'Canal', ancho: 62 }, { titulo: 'Fecha', ancho: 34 }, { titulo: 'ICE', ancho: 34, alinear: 'der' },
                      { titulo: 'Más le quitó', ancho: 82 }, { titulo: V.colEpica, ancho: 72 }, { titulo: 'NG', ancho: 22 }, { titulo: 'FDF', ancho: 26 }];
    const filas = lista.map((e, k) => {
      const ep = V.epica()[e[0]], c = e[6] == null ? null : calorIce(e[6]);
      return [k + 1, { tipo: e[11] || 0 }, e[0], e[1] || (porSapCliente[e[0]] || [])[1] || '', nombreCanalCorto(e[4]), ddmm(e[5]),
              c ? { texto: dec1(e[6]), negrita: true, fondo: c.fondo, color: c.tinta } : '—', peorEv(e),
              ep ? celdaEpica(ep) : { texto: 'Sin ÉPICA', negrita: true, color: GRIS_OSC }, celdaNg(ep), celdaFdf(ep)];
    });
    tablaPdf(ctx, columnas, filas, () => hoja(true));

    // Por canal: promedio de la ruta, promedio de cada submétrica y qué partes fallaron
    D.canales.forEach((_, ci) => {
      const evC = lista.filter(e => e[4] === ci);
      if (!evC.length) return;
      const nombre = nombreCanalCorto(ci), perd = evC.map(perdidosEv);
      const mets = D.metricas.map((m, i) => {
        // Solo las evaluaciones donde cuenta (con reja, SOVI y Métrica local no cuentan: perdidosEv da null)
        const con = evC.map((e, k) => [e[7][i], perd[k][i]]).filter(([v, p]) => v != null && p != null);
        return { m, i, prom: promedio(con.map(([v]) => v)), quita: promedio(con.map(([, p]) => p)), n: con.length };
      }).filter(x => x.n);
      const mayor = mets.reduce((a, x) => (x.quita > 0.05 && (!a || x.quita > a.quita) ? x : a), null);
      seccion(`${nombre.toUpperCase()} · PROMEDIO POR SUBMÉTRICA`, 30 + mets.length * 14);
      const w1 = doc.texto(PDF_M, ctx.y + 16, `Promedio ICE ${V.delUno} en ${nombre}:`, { tam: 9, color: NEGRO });
      const promC = promedio(evC.map(e => e[6]));
      const w2 = doc.texto(PDF_M + w1 + 5, ctx.y + 17, dec1(promC), { tam: 15, negrita: true, color: promC != null && dec1Num(promC) < 70 ? ROJO : NEGRO });
      doc.texto(PDF_M + w1 + w2 + 10, ctx.y + 16, `· ${plural(evC.length, 'evaluación', 'evaluaciones')}`, { tam: 9, color: GRIS_OSC });
      ctx.y += 24;
      // Barras: nombre | barra (100% = completa) | promedio | puntos que quita
      const xb = PDF_M + 130, wb = 270, alto = 14;
      doc.texto(PDF_M, ctx.y + 8, 'SUBMÉTRICA', { tam: 6.5, negrita: true, color: GRIS_OSC });
      doc.texto(xb, ctx.y + 8, 'PROMEDIO (100% = COMPLETA)', { tam: 6.5, negrita: true, color: GRIS_OSC });
      doc.texto(doc.W - PDF_M, ctx.y + 8, 'PUNTOS QUE QUITA', { tam: 6.5, negrita: true, color: GRIS_OSC, alinear: 'der' });
      ctx.y += 11;
      for (const x of mets) {
        const rojo = x === mayor, color = rojo ? ROJO : NEGRO;
        doc.texto(PDF_M, ctx.y + 10, x.m.nombre, { tam: 8, negrita: rojo, color, max: 126 });
        doc.rect(xb, ctx.y + 3, wb, 8, { relleno: '#ECECEC' });
        if (x.prom > 0) doc.rect(xb, ctx.y + 3, wb * Math.min(100, x.prom) / 100, 8, { relleno: rojo ? ROJO : GRIS_OSC });
        doc.texto(xb + wb + 6, ctx.y + 10, `${dec1(x.prom)}%`, { tam: 8, negrita: true, color });
        doc.texto(doc.W - PDF_M, ctx.y + 10, x.quita > 0.05 ? `-${dec1(x.quita)} pts` : '0', { tam: 8, negrita: rojo, color: rojo ? ROJO : GRIS_OSC, alinear: 'der' });
        ctx.y += alto;
      }
      ctx.y += 2;
      notas(`${evC.length === 1 ? `Calificaciones de la única evaluación de ${nombre} ${V.delUno} en ${D.mes}; puntos que quita: los que le quitó` : `Promedio de las ${num(evC.length)} evaluaciones de ${nombre} ${V.delUno} en ${D.mes}; puntos que quita: promedio por evaluación`}, con los puntos oficiales de su formato. ${mayor ? `En rojo, la que más puntos quita: ${mayor.m.nombre}.` : 'Ninguna submétrica quitó puntos.'}`);

      // Qué parte falló de cada submétrica que quitó puntos (reporte ICE completo)
      const quitan = mets.filter(x => x.quita > 0.05).sort((a, b) => b.quita - a.quita);
      if (!quitan.length) return;
      const S = D.desglose_completo && D.desglose_completo[CANAL_FULL[ci]];
      const conFull = S ? evC.filter(e => { const cl = S.clientes[e[0]]; return cl && cl[0] === e[5]; }) : [];
      seccion(`${nombre.toUpperCase()} · QUÉ PARTE FALLÓ EN CADA SUBMÉTRICA`, 40);
      if (!conFull.length) {
        notas(`Sin desglose por partes: el reporte ICE completo de ${nombre} (/addfullice) ${S ? `todavía no trae estas evaluaciones (su último corte es del ${fechaLarga(S.corte)})` : 'todavía no se ha cargado'}.`, 8);
        return;
      }
      const bloques = [], sinPartes = [];
      for (const x of quitan) {
        const lineas = partesFallaron(S, x.i, conFull);
        if (lineas == null) { sinPartes.push(x.m.nombre); continue; }
        bloques.push({ x, lineas });
      }
      notas(`${conFull.length === 1 ? 'Cada parte en' : 'Promedio de cada parte en'} ${conFull.length === evC.length ? (conFull.length === 1 ? 'la única evaluación' : `las ${num(conFull.length)} evaluaciones`) : `${num(conFull.length)} de las ${plural(evC.length, 'evaluación', 'evaluaciones')} (las que trae)`} del reporte ICE completo (corte del ${fechaLarga(S.corte)}); 100% = completa. ` +
        `Solo las partes debajo de 100%, de la más baja a la más alta; con sangría, las de la parte de arriba (hasta ${MAX_HIJAS}). En rojo, la que más falló de cada submétrica.` +
        `${sinPartes.length ? ` El reporte no trae partes de ${sinPartes.join(' ni ')}.` : ''}`);
      ctx.y += 4;
      // Dos columnas de bloques: cada uno va a la que va más arriba
      const LINEA = 10, colW = (ancho - 14) / 2, wn = 150, wbar = colW - wn - 40;
      let ys = [ctx.y, ctx.y];
      for (const { x, lineas } of bloques) {
        const alto = 16 + Math.max(1, lineas.length) * LINEA + 8;
        let c = ys[0] <= ys[1] ? 0 : 1;
        if (ys[c] + alto > limite) {
          hoja(true);
          ctx.y += 6;
          ys = [ctx.y, ctx.y];
          c = 0;
        }
        const x0 = PDF_M + c * (colW + 14);
        let y = ys[c];
        doc.linea(x0, y + 2, x0 + colW, y + 2, { color: NEGRO, grosor: 0.8 });
        doc.texto(x0, y + 12, `${x.m.nombre} · ${dec1(x.prom)}% · quita ${dec1(x.quita)} pts`, { tam: 8, negrita: true, color: NEGRO, max: colW });
        y += 16;
        if (!lineas.length) {
          doc.texto(x0, y + 7, 'Todas sus partes salen completas en el reporte.', { tam: 7, color: GRIS_OSC, max: colW });
          y += LINEA;
        }
        for (const p of lineas) {
          const sangria = p.nivel ? 9 : 0, color = p.peor ? ROJO : NEGRO;
          doc.texto(x0 + sangria, y + 7, p.nombre, { tam: 7, negrita: p.peor, color: p.nivel ? GRIS_OSC : color, max: wn - sangria - 4 });
          doc.rect(x0 + wn, y + 1.5, wbar, 6, { relleno: '#ECECEC' });
          if (p.prom > 0) doc.rect(x0 + wn, y + 1.5, wbar * Math.min(100, p.prom) / 100, 6, { relleno: p.peor ? ROJO : p.nivel ? GRIS : GRIS_OSC });
          doc.texto(x0 + colW, y + 7, `${dec1(p.prom)}%`, { tam: 7, negrita: !p.nivel, color, alinear: 'der' });
          y += LINEA;
        }
        ys[c] = y + 8;
      }
      ctx.y = Math.max(...ys);
    });
    return doc;
  }

  // Carpeta de los PDF por ruta dentro de cada jefatura (antes «PDF»; pedido del usuario
  // 2026-12-05): «PDFs de clientes de hoy» si el ZIP es del día de hoy; si es de otro día (botones
  // de día), ese día: «PDFs de clientes del lunes»
  const carpetaPdfs = R => limpioArchivo(R.fecha === D.hoy ? 'PDFs de clientes de hoy' : `PDFs de clientes del ${R.dia.toLowerCase()}`);

  // Rutas de preventa o de farmers: solo clientes prioridad 1, 2 y 3 que aún no tienen ICE en
  // el mes (los no prioritarios no tienen ICE en los últimos meses y no van). Un ZIP con una
  // carpeta por jefatura, para mandarle a cada jefatura lo suyo (farmers: una sola carpeta
  // V.carpetaUnica, por clave, porque un farmer abarca varias jefaturas), y en cada una:
  //   PDFs_de_clientes_de_hoy/  un PDF por ruta (o farmer): su hoja para llevársela (carpetaPdfs)
  //   Tablas_PNG/  la tabla de cada ruta en imagen (y la de sus cercanos), para mandarla por chat
  //   Todas_las_tablas.pdf  las hojas de todas sus rutas en un solo PDF: las mismas de PDF/ (una
  //                         hoja por ruta, con sus QR y semanas de P3), para imprimirlas de una vez
  //   Clientes_<carpeta>_<día>_<fecha>.xlsx  Excel para Google My Maps con los clientes ICE de esas
  //                         hojas (y sus cercanos), uno por fila (columnasMyMaps)
  //   Maps/        un Excel por ruta con todo su universo ICE, para My Maps (columnasMaps)
  //   Clientes_ya_evaluados/  un PDF por ruta con sus clientes ya evaluados en el mes (pdfEvaluados)
  // Maps y Clientes_ya_evaluados van con todas las rutas de la semana (jefaturaRutas), no solo
  // las que traen hoja ese día.
  // Todo sale de los mismos clientes, así que cambia igual con los botones (día, canal, vista,
  // Incluir no ICE). avisar(texto): avance para la página. Devuelve cuántas rutas, hojas y carpetas salieron.
  async function pdfRutas(V, R, titulo, archivo, todos, avisar = () => {}) {
    const evaluado = p => !!porSapEval[p[2]];
    const nunca = p => p[4] === 4 && !evaluado(p);
    const jefDe = x => x.r.jefatura || SIN_JEFATURA;
    const rutasPdf = R.rutas.map(r => ({ r, puntos: r.puntos.filter(p => !evaluado(p) && !nunca(p)), cerc: (r.cercanos || []).filter(p => !evaluado(p)) }))
      .filter(x => (todos ? x.puntos.length : x.puntos.some(p => p[4])) || x.cerc.length)
      .sort(V.carpetaUnica ? (a, b) => String(a.r.codigo).localeCompare(String(b.r.codigo), 'es', { numeric: true })
        : (a, b) => (jefDe(a) === SIN_JEFATURA) - (jefDe(b) === SIN_JEFATURA) || jefDe(a).localeCompare(jefDe(b), 'es', { numeric: true }));
    const canal = canalVista(V) != null ? ` ${nombreCanalCorto(canalVista(V))}` : '';   // botón de canal de Farmers
    let conQr = 0, conP3 = 0, cercanos = 0, hojas = 0;
    // png: ancho de la columna en la tabla PNG (js/tablas-png.js), en píxeles a escala 1
    const columnas = [{ titulo: '#', ancho: 18, png: 36 }, { titulo: 'Tipo', ancho: 28, png: 60 }, { titulo: 'SAP', ancho: 52, png: 108 },
                      { titulo: 'Cliente', ancho: 100, png: 232 }, { titulo: 'Canal', ancho: 50, png: 112 }, { titulo: 'Dirección', ancho: 82, png: 212 },
                      { titulo: 'Últ. ICE', ancho: 36, alinear: 'der', png: 78 }, { titulo: 'Más le quitó', ancho: 66, png: 148 },
                      { titulo: V.colEpica, ancho: 70, png: 168 }, { titulo: 'NG', ancho: 22, png: 56 }, { titulo: 'FDF', ancho: 24, png: 60 }];
    if (!rutasPdf.length) return { rutas: 0, hojas: 0, carpetas: 0, conQr, conP3, cercanos };
    const raiz = limpioArchivo(archivo), carpetas = new Map();
    for (const x of rutasPdf) {
      const ctx = documentoRutas(V, titulo);
      const { r, puntos: pendientes, cerc } = x, t = cuentaTipos(pendientes), fuera = r.puntos.filter(evaluado).length;
      const ice = pendientes.filter(p => p[4]).sort((a, b) => a[4] - b[4]);
      const puntos = todos ? ice.concat(pendientes.filter(p => !p[4])) : ice;
      // Compartidos que este día lleva el otro grupo (preventa o farmer) y aún no tienen ICE
      const cedidos = (r.cedidos || []).filter(s => !porSapEval[s]).length;
      const filas = puntos.map((p, k) => {
        const c = porSapCliente[p[2]], u = c && c[17];
        return [k + 1, { tipo: p[4] }, p[2], p[3], canalPdf(p[2]), c ? c[13] : '', p[4] && c && c[11] != null ? dec1(c[11]) : '',
                u ? { texto: cortoPeor(u), negrita: u[4] != null } : '', ...(p[4] ? columnasEpica(V, p[2]) : ['', '', ''])];
      });
      const h = { codigo: r.codigo, jefatura: jefDe(x), margen: r.margen,
                  resumen: `Por evaluar: ${plural(ice.length, `cliente ICE${canal}`, `clientes ICE${canal}`)} (P1 ${t[1] || 0} · P2 ${t[2] || 0} · P3 ${t[3] || 0})` +
                           `${todos && t[0] ? ` + ${plural(t[0], `cliente no ICE${canal}`, `clientes no ICE${canal}`)}` : ''}` +
                           ` de ${plural(r.total != null ? r.total : r.puntos.length, `cliente${canal}`, `clientes${canal}`)} ${V.delUno}` +
                           `${fuera ? ` · ${plural(fuera, 'ya evaluado', 'ya evaluados')} en ${D.mes}, no se ${fuera === 1 ? 'imprime' : 'imprimen'}` : ''}` };
      // Si cabe en el renglón: cuántos compartidos van con el otro
      const conCedidos = `${h.resumen} · ${plural(cedidos, 'compartido va', 'compartidos van')} con ${V.otro}`;
      if (cedidos && V.otro && PDF.renglones(conCedidos, ctx.doc.W - 2 * PDF_M, 8.5).length === 1) h.resumen = conCedidos;
      const vacio = `Ningún cliente${canal} prioridad 1, 2 o 3 de tu recorrido está pendiente este día.`;
      const filasC = cerc.length ? filasCercanos(V, cerc) : null;
      hojaRuta(ctx, R, h, false);
      if (filas.length) tablaPdf(ctx, columnas, filas, () => hojaRuta(ctx, R, h, true));
      else {
        ctx.y += 12;
        ctx.doc.texto(PDF_M, ctx.y, vacio, { tam: 9, negrita: true, color: NEGRO });
      }
      if (cerc.length) { cercanosPdf(ctx, R, h, filasC); cercanos += cerc.length; }
      if (ubicacionesPdf(ctx, puntos.concat(cerc))) conQr++;
      else if (cerc.length && ubicacionesPdf(ctx, cerc, true)) conQr++;   // si no caben todos, los de los cercanos
      if (semanasP3Pdf(ctx, puntos.concat(cerc), R)) conP3++;
      const carpeta = limpioArchivo(V.carpetaUnica || nombreJefatura(jefDe(x))), nombre = limpioArchivo(`${V.Uno}_${r.codigo}_${R.dia}_${R.fecha}`);
      if (!carpetas.has(carpeta)) carpetas.set(carpeta, { jefatura: V.carpetaUnica ? null : jefDe(x), pdfs: [], tablas: [], hojas: [], rutaPaginas: [], excel: [] });
      const C = carpetas.get(carpeta);
      // Excel para My Maps: sus clientes ICE (sin los no ICE de «Incluir no ICE») y sus cercanos
      C.excel.push(...ice.map(p => filaMyMaps(p[2], p[3], p[4], p[0], p[1], r.codigo, frecuenciaDe(V, p[2]))),
                   ...cerc.map(p => filaMyMaps(p[2], p[3], p[4], p[0], p[1], r.codigo, 'Cercano')));
      hojas += ctx.doc.paginas.length;
      // Copia de sus hojas (sin pie) para Todas_las_tablas.pdf
      C.hojas.push(...ctx.doc.paginas.map(ops => ops.slice()));
      C.rutaPaginas.push(...ctx.doc.paginas.map((_, i) => ctx.rutaPaginas[i]));
      C.pdfs.push({ nombre: `${raiz}/${carpeta}/${carpetaPdfs(R)}/${nombre}.pdf`, datos: new Uint8Array(await ctx.doc.blob().arrayBuffer()) });
      C.tablas.push({ nombre, h, filas, vacio, cercanos: filasC && { filas: filasC, nota: notaCercanos(V, R, h) },
                      ubicacion: conUbicacion(puntos.concat(cerc)), p3: listaSemanasP3(puntos.concat(cerc)) });
    }
    // Las tablas en PNG: en workers, uno por núcleo (ver js/tablas-png.js)
    const todas = [...carpetas.values()].flatMap(C => C.tablas);
    avisar(`Dibujando las tablas en PNG: 0 de ${num(todas.length)}...`);
    const hecho = await TablasPng.hacer(todas.map(T => modeloTablaPng(V, R, titulo, T, columnas)),
                                        (k, n) => avisar(`Dibujando las tablas en PNG: ${num(k)} de ${num(n)}...`));
    avisar('Armando el ZIP...');
    // Maps y Clientes_ya_evaluados: todas las rutas de la semana con la carpeta de su jefatura
    const jefRuta = jefaturaRutas(V, R), sel = canalVista(V);
    const carpetaRuta = codigo => limpioArchivo(V.carpetaUnica || nombreJefatura(jefRuta.get(codigo)));
    const agrupar = (lista, ruta) => {
      const m = new Map();
      for (const x of lista) {
        const codigo = ruta(x);
        if (!jefRuta.has(codigo)) continue;
        if (!m.has(codigo)) m.set(codigo, []);
        m.get(codigo).push(x);
      }
      return m;
    };
    const universo = agrupar(D.clientes.filter(c => sel == null || c[18] === sel), c => rutaDeCliente(V, c));
    const evaluadosRuta = agrupar(D.evaluados.filter(e => sel == null || e[4] === sel), e => rutaDeEvaluado(V, e));
    const entradas = [];
    let k = 0, hojasTodas = 0, excels = 0, mapas = 0, reportes = 0;
    for (const [carpeta, C] of carpetas) {
      entradas.push(...C.pdfs);
      // Los PNG ya vienen comprimidos: van al ZIP tal cual
      for (const T of C.tablas) entradas.push({ nombre: `${raiz}/${carpeta}/Tablas_PNG/${T.nombre}.png`, datos: hecho.pngs[k++], guardar: true });
      const doc = pdfTodasRutas(V, titulo, C);
      hojasTodas += doc.paginas.length;
      entradas.push({ nombre: `${raiz}/${carpeta}/Todas_las_tablas.pdf`, datos: new Uint8Array(await doc.blob().arrayBuffer()) });
      if (C.excel.length) {
        entradas.push({ nombre: `${raiz}/${carpeta}/${nombreExcelMyMaps(carpeta, R.dia, R.fecha)}`, datos: await Archivos.xlsx('Clientes', columnasMyMaps(V.Uno), C.excel) });
        excels++;
      }
    }
    const codigos = [...jefRuta.keys()].sort((a, b) => String(a).localeCompare(String(b), 'es', { numeric: true }));
    for (const codigo of codigos) {
      const carpeta = carpetaRuta(codigo), nombre = limpioArchivo(`${V.Uno}_${codigo}`);
      const clientesRuta = universo.get(codigo), evs = evaluadosRuta.get(codigo);
      if (clientesRuta) {
        entradas.push({ nombre: `${raiz}/${carpeta}/Maps/${nombre}.xlsx`,
                        datos: await Archivos.xlsx('Clientes', columnasMaps(V), ordenMaps(clientesRuta).map(c => filaMaps(V, c))) });
        mapas++;
      }
      if (evs) {
        const doc = pdfEvaluados(V, codigo, jefRuta.get(codigo), evs);
        entradas.push({ nombre: `${raiz}/${carpeta}/Clientes_ya_evaluados/${limpioArchivo(`${nombre}_evaluados_${D.mes}`)}.pdf`,
                        datos: new Uint8Array(await doc.blob().arrayBuffer()) });
        reportes++;
      }
    }
    Archivos.descargar(await Archivos.zip(entradas), `${raiz}.zip`);
    return { rutas: rutasPdf.length, hojas, carpetas: carpetas.size, conQr, conP3, cercanos, pngs: hecho.pngs.length,
             hojasTodas, excels, mapas, reportes, carpetaPdf: carpetaPdfs(R), trabajadores: hecho.trabajadores, enPagina: hecho.enPagina };
  }

  // Módulos del QR para el worker: una cadena de '0' y '1' por fila
  const modulosQr = q => ({ n: q.tamano, filas: q.modulos.map(f => f.map(b => b ? '1' : '0').join('')) });

  // Insignias de tipo de cliente en la tabla PNG (como insigniaPdf)
  const TIPOS_PNG = Object.fromEntries([0, 1, 2, 3, 4].map(p => [p, { relleno: p ? PRIO[p].relleno : null, borde: p >= 3 ? GRIS_OSC : PRIO[p].relleno, corto: PRIO[p].corto }]));

  // Modelo de la tabla PNG de una ruta (T = {h, filas, vacio, cercanos}) para js/tablas-png.js:
  // mismo encabezado que su PDF, su tabla, la de sus cercanos, la ubicación con QR, las semanas de
  // sus P3 y qué es cada tipo de cliente
  function modeloTablaPng(V, R, titulo, T, columnas) {
    const cols = lista => lista.map(c => ({ titulo: c.titulo, ancho: c.png, alinear: c.alinear }));
    const secciones = [{ titulo: 'Clientes por evaluar', sub: T.h.resumen, columnas: cols(columnas), filas: T.filas, vacio: T.vacio }];
    if (T.cercanos) secciones.push({ titulo: 'Clientes cercanos a tu ruta (no están en ella)', sub: T.cercanos.nota, columnas: cols(columnasCercanos(V)), filas: T.cercanos.filas });
    // Ubicación con QR y semanas de P3, como en su PDF (en la imagen siempre caben)
    if (T.ubicacion.length) {
      secciones.push({ tipo: 'qr', titulo: 'Ubicación de clientes prioritarios', sub: textoUbicacion(T.ubicacion, false),
        tarjetas: T.ubicacion.map(p => ({ tipo: p[4], cercano: esCercano(p), nombre: p[3] || 'Cliente sin nombre', sap: p[2],
          qr: p[0] != null && p[1] != null ? modulosQr(qrDe(p[0], p[1])) : null })) });
    }
    if (T.p3.length) {
      const I = infoSemanas(R);
      secciones.push({ tipo: 'semanas', titulo: 'Semanas de clientes prioridad 3', sub: I.nota,
        filas: T.p3.map(({ p, s }) => ({ sap: p[2], nombre: nombreSemanas(p), semana: s ? `${s} (días ${I.dias[s]})` : 'Sin fecha', negrita: s === I.semHoja, gris: !s })) });
    }
    return {
      marca: `REPORTE ICE · ${titulo.toUpperCase()} · UNIDAD ${D.unidad.toUpperCase()}`,
      titulo: `${V.Uno.toUpperCase()} ${T.h.codigo}`,
      derecha1: nombreJefatura(T.h.jefatura).toUpperCase(),
      derecha2: `${R.dia} ${fechaLarga(R.fecha)} · frecuencia ${V.frecuencia} ${R.letra}`,
      pie: [`BRIGADAS VDM · ICE · ${D.unidad.toUpperCase()}`, 'USO INTERNO'],
      tipos: TIPOS_PNG,
      leyenda: [1, 2, 3].map(p => ({ tipo: p, texto: `${PRIO[p].nombre}: ${textoTipo(D.prioridad.tipos[p])}` })),
      notas: [D.prioridad.formula, notaColumnas(V)],
      secciones,
    };
  }

  // Todas_las_tablas.pdf de una jefatura: las hojas de todas sus rutas, una hoja por ruta con sus
  // QR y semanas de P3, idénticas a las de los PDF de cada ruta (se copian las ya dibujadas); el
  // pie dice de qué ruta es cada hoja y la página dentro de este PDF
  function pdfTodasRutas(V, titulo, C) {
    const ctx = documentoRutas(V, titulo);
    ctx.doc.titulo = V.carpetaUnica ? `${titulo} · Todos los ${V.varios} · ${D.unidad}`
      : `${titulo} · Todas las rutas · ${nombreJefatura(C.jefatura)} · ${D.unidad}`;
    ctx.doc.paginas = C.hojas;
    ctx.rutaPaginas = C.rutaPaginas;
    return ctx.doc;
  }

  // Botón de impresión de una vista: el de hoy (data-pdf) o el de un día de la semana (data-pdf-dia)
  function imprimir(V, boton, estado, todos) {
    boton.disabled = true;
    estado.textContent = 'Generando los PDF y el ZIP...';
    const avisar = texto => { estado.textContent = texto; };
    // Con el botón de canal el título y el archivo dicen el canal
    const sel = canalVista(V), canal = sel == null ? '' : nombreCanalCorto(sel);
    const tit = t => canal ? `${t} · ${canal}` : t, arch = a => canal ? `${a}_${canal.replace(/\s+/g, '')}` : a;
    // Deja que el navegador pinte el aviso antes de armar el documento
    setTimeout(async () => {
      try {
        let hecho;
        if (boton.dataset.pdfDia != null) {
          const R = rutasDeSemana(V, +boton.dataset.pdfDia);
          hecho = await pdfRutas(V, R, tit(V.tituloDia(R.dia.toLowerCase())), `${arch(V.archivoDia)}_${R.dia}_${D.unidad}_${R.fecha}`, false, avisar);
        } else if (V.cercanos) {
          const R = rutasDeSemana(V, V.semana().dias.findIndex(d => d.hoy));
          hecho = await pdfRutas(V, R, tit(V.tituloHoy), `${arch(V.archivoHoy)}_${D.unidad}_${R.fecha}`, false, avisar);
        } else {
          const R = rutasVista(V, 'hoy');
          hecho = await pdfRutas(V, R, tit(V.tituloHoy), `${arch(V.archivoHoy)}_${D.unidad}_${R.fecha}`, todos, avisar);
        }
        estado.textContent = hecho.rutas ? `ZIP listo${canal ? ` (solo ${canal})` : ''}: ` +
          (V.carpetaUnica ? `una carpeta ${V.carpetaUnica} con la carpeta ${hecho.carpetaPdf}, la carpeta Tablas_PNG, Todas_las_tablas.pdf, el Excel para My Maps y las carpetas Maps y Clientes_ya_evaluados. `
            : `${plural(hecho.carpetas, 'carpeta de jefatura', 'carpetas de jefatura')}, cada una con su carpeta ${hecho.carpetaPdf}, su carpeta Tablas_PNG, Todas_las_tablas.pdf, su Excel para My Maps y sus carpetas Maps y Clientes_ya_evaluados. `) +
          `${plural(hecho.rutas, `PDF de ${V.uno}`, `PDF de ${V.varios}`)} (${plural(hecho.hojas, 'hoja')} en total), ${num(hecho.conQr)} con la ubicación de sus clientes prioritarios y ${num(hecho.conP3)} con las semanas de sus clientes prioridad 3${V.cercanos ? `; ${plural(hecho.cercanos, 'cliente cercano agregado', 'clientes cercanos agregados')}` : ''}; ` +
          `${plural(hecho.pngs, 'tabla en PNG', 'tablas en PNG')}; ${V.carpetaUnica ? `Todas_las_tablas.pdf junta esas mismas hojas (${plural(hecho.hojasTodas, 'hoja')})` : `cada Todas_las_tablas.pdf junta esas mismas hojas de su jefatura (${plural(hecho.hojasTodas, 'hoja')} en total)`}. ` +
          `En Maps, ${plural(hecho.mapas, `Excel para My Maps (uno por ${V.uno}, con todo su universo ICE)`, `Excel para My Maps (uno por ${V.uno}, con todo su universo ICE)`)}; ` +
          `en Clientes_ya_evaluados, ${plural(hecho.reportes, `PDF de ${V.uno} con clientes ya evaluados en ${D.mes}`, `PDF de ${V.varios} con clientes ya evaluados en ${D.mes}`)}. Revisa tus descargas.`
          : `Este día no hay ${V.varios} con clientes${canal ? ` ${canal}` : ''} por evaluar: no se descargó nada.`;
      } catch (e) {
        console.error(e);
        estado.textContent = 'No se pudieron generar los PDF.';
      } finally {
        boton.disabled = false;
      }
    }, 30);
  }

  // ── Pestaña Brigadistas (solo Zaragoza) ───────────────────────────────
  // Zonas de Programas/brigadistas_ice.py (payload brigadistas): cada polígono del mapa ICE.kml
  // (Google My Maps) es la zona de una persona (brigadista o impulsor) y su nombre dice quién la
  // visita y qué días («ERICK LUNES -JUEVES»); en la página la zona se llama como la persona. Las
  // zonas están cerradas sobre las calles: crecen hasta tocarse y juntas cubren toda la unidad. Cada
  // zona (B.rutas[i]) lleva sus clientes P1, P2 y P3 del mes en orden de visita (r.clientes): es el
  // mismo listado los días que se visita y los ya evaluados en ICE en el mes no se quitan (✅). En
  // pantalla: botones de día (al abrir, hoy), el mapa con las zonas de ese día resaltadas y su
  // recorrido y, al elegir una, su listado; en el ZIP, un PDF por zona de ese día con la foto del
  // mapa, el listado y sus P3 con la semana del mes en que es más probable que los evalúen.
  // Cliente = [sap, nombre, lat, lon, ruta de preventa, frecuencia ZPV, prioridad del mes (1-3),
  // dirección, 1 si no se le puede hacer ÉPICA, semana del mes en que más lo evalúan, metros fuera].
  // Zonas calculadas (Mixcoac, Programas/brigadistas_calculadas.py; B.calculado): 8 figuras RUTA ICE
  // con los mismos P1, P2 y P3, en 3 partes (una por par de días) y cada día su propio listado en
  // contrafrecuencia con la preventa: r.visitas[día] = [[índice en r.clientes, marca]] (0 su preventa
  // no va ese día, 1 repite para completar el día, 2 su preventa va los dos días); en la vista de un
  // día la zona lleva solo ese listado (zonaDiaBri) y el cliente trae la marca en c[11].
  let mapaB = null, vistaBri = null;
  const metrosTexto = m => m >= 1000 ? `${num(m / 1000, 1)} km` : `${num(m)} m`;
  const losDias = d => `los ${d.toLowerCase()}${/s$/.test(d) ? '' : 's'}`;          // los lunes, los sábados
  // Un color por persona (el mismo en sus zonas de todos los días): paleta de colores bien distintos y
  // sin rojo (el de los P1); con más personas que colores, los de colorRuta
  const PALETA_BRI = ['rgb(31,95,191)', 'rgb(224,123,0)', 'rgb(46,139,61)', 'rgb(123,63,181)', 'rgb(140,86,75)',
                      'rgb(194,51,138)', 'rgb(18,137,140)', 'rgb(107,122,18)', 'rgb(43,58,103)', 'rgb(184,134,11)'];
  const colorBri = r => PALETA_BRI[r.persona] || colorRuta(r.persona);
  const tituloBri = r => `${r.nombre} · ${r.dias_texto}`;      // «Erick · Lunes y jueves»
  const papelBri = r => r.papel || 'Brigadista';
  const jefaturasBri = r => r.jefaturas.length ? `${r.jefaturas.length > 1 ? 'Jefaturas' : 'Jefatura'} ${r.jefaturas.join(', ')}` : 'Sin jefatura';
  const diasCortosBri = r => r.dias.map(d => D.brigadistas.dias[d] ? D.brigadistas.dias[d].slice(0, 3).toLowerCase() : DIAS[(d + 1) % 7].slice(0, 3).toLowerCase()).join(' y ');
  const tipoBri = c => c[6] || (porSapCliente[c[0]] ? porSapCliente[c[0]][4] : 0);   // P1, P2 o P3 del mes
  const direccionBri = c => c[7] || (porSapCliente[c[0]] || [])[13] || '';
  // «(sin ÉPICA)» va antes del nombre para que no se corte en el PDF
  const nombreBri = c => `${c[11] === 1 ? '(R) ' : c[11] === 2 ? '(con preventa) ' : ''}${c[8] ? '(sin ÉPICA) ' : ''}${c[1] || 'Cliente sin nombre'}`;
  const calculadoBri = () => !!(D.brigadistas && D.brigadistas.calculado);
  // Texto de la zona en los PDF y el KMZ: el polígono de My Maps o la zona calculada
  const origenZonaBri = r => calculadoBri() ? `zona calculada «${r.mymaps}»` : `polígono «${r.mymaps}» del mapa ICE`;
  // El otro día del par de la zona (para decir cuándo van los que hoy no)
  const otroDiaBri = (r, d) => { const o = r.dias.find(x => x !== d); return o == null ? '' : (D.brigadistas.dias[o] || DIAS[(o + 1) % 7]).toLowerCase(); };
  const semanaBri = c => c[9] || (porSapCliente[c[0]] || [])[14] || null;
  // ¿Ya se evaluó en ICE en el mes? (sigue en el listado, con ✅)
  const evaluadoBri = c => !!porSapEval[c[0]];
  const mesCortoBri = () => D.mes.slice(0, 3);
  const largoBri = lista => lista.reduce((s, c, i) => i ? s + L.latLng(lista[i - 1][2], lista[i - 1][3]).distanceTo([c[2], c[3]]) : 0, 0);
  // Último ICE: el del mes (en negritas con el mes) si ya se evaluó; si no, el último del universo
  function iceBri(c) {
    const cl = porSapCliente[c[0]], ev = porSapEval[c[0]];
    if (ev) return { texto: `${dec1(ev[ev.length - 1][6])} ${mesCortoBri()}`, negrita: true };
    return cl && cl[11] != null ? { texto: dec1(cl[11]) } : { texto: '—' };
  }
  const peorBri = c => { const cl = porSapCliente[c[0]], u = cl && cl[17]; return u ? { texto: cortoPeor(u), negrita: u[4] != null } : { texto: '' }; };
  // ÉPICA del mes hecha por brigadistas (la de preventa y farmers no cuenta): [fecha, calificación, NoGeo, foto de foto]
  const epicaBri = c => (D.brigadistas.epica || {})[c[0]];
  // Fecha (AAAA-MM-DD) de la próxima vez que toca el día d (0 = lunes), desde hoy (hoy incluido)
  function fechaBri(d) {
    const h = partes(D.hoy), f = new Date(h.a, h.m - 1, h.d);
    for (let k = 0; k < 7 && (f.getDay() + 6) % 7 !== d; k++) f.setDate(f.getDate() + 1);
    return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`;
  }
  const textoFechaBri = d => { const f = partes(fechaBri(d)); return `${f.d} de ${MESES[f.m - 1]}`; };
  // Vista «Todas las zonas» (botón junto a los días): dia = TODAS_BRI y salen todas aunque no les toque
  const TODAS_BRI = -1;
  const activaBri = (r, dia) => dia === TODAS_BRI || r.dias.includes(dia);
  // Día (0 = lunes) y fecha del listado de la zona r: el día elegido si le toca; si no (vista «Todas
  // las zonas»), el más próximo de sus días
  function diaFechaBri(r, dia) {
    const ds = dia >= 0 && r.dias.includes(dia) ? [dia] : r.dias.length ? r.dias : [Math.max(0, dia)];
    return ds.map(d => ({ d, fecha: fechaBri(d) })).sort((a, b) => a.fecha.localeCompare(b.fecha))[0];
  }
  // Listado ordenado por tipo (pedido del usuario): primero los P1, luego los P2 y al final los P3; dentro
  // de cada tipo, en orden de visita. k = su número en el recorrido (el del mapa y de la foto)
  const ordenTipoBri = r => r.clientes.map((c, i) => ({ c, k: i + 1 })).sort((a, b) => (tipoBri(a.c) || 9) - (tipoBri(b.c) || 9) || a.k - b.k);
  // Días de cada semana del mes de esa fecha (como la pestaña Semanas): 1–7, 8–14, 15–21 y del 22 al fin
  const rangosSemanaBri = iso => { const f = partes(iso), fin = new Date(f.a, f.m, 0).getDate(); return { 1: '1–7', 2: '8–14', 3: '15–21', 4: `22–${fin}` }; };
  // Clientes P3 de la zona con su lugar en el listado, ordenados por la semana en que más se evalúan
  const p3Bri = r => r.clientes.map((c, k) => ({ c, k: k + 1, s: semanaBri(c) })).filter(x => tipoBri(x.c) === 3)
    .sort((a, b) => (a.s || 9) - (b.s || 9) || a.k - b.k);
  // Celdas de la ÉPICA de brigadistas en la pantalla: calificación y fecha en verde (sin incidencias) o
  // rojo (con NoGeo o foto de foto, marcados con ⚠️ en NG y FDF); sin ÉPICA, Pendiente
  function celdasEpicaHtml(e) {
    const ep = e ? `<td class="izq bri-epica ${e[2] || e[3] ? 'mal' : 'bien'}">${esc(`${dec1(e[1])} · ${ddmm(e[0])}`)}</td>` : '<td class="izq bri-epica pend">Pendiente</td>';
    return `${ep}<td class="centro" title="${e && e[2] ? 'NoGeo' : ''}">${e && e[2] ? '⚠️' : ''}</td><td class="centro" title="${e && e[3] ? 'Posible foto de foto' : ''}">${e && e[3] ? '⚠️' : ''}</td>`;
  }
  const celdaEvaluadoHtml = c => evaluadoBri(c) ? `<td class="centro" title="Ya evaluado en ICE en ${esc(D.mes)}">✅</td>` : '<td class="centro"></td>';

  // Botón de canal (pedido del usuario 2026-12-03): Todos los canales, On Premise o Home Market, como en
  // Preventa y Farmers, pero al abrir va Home Market. canalBri: null = todos; si no, el índice del canal
  // en D.canales (clientes[18]). Lo respetan el mapa, la lista, las tablas, los PDF y el Excel del ZIP
  // (cada zona queda con sus clientes de ese canal, en el mismo orden de visita y numerados de nuevo);
  // los polígonos de las zonas, el KMZ y el avance siguen con todos sus clientes
  let canalBri = null;
  const hayCanalBri = () => D.clientes.length > 0 && D.clientes[0].length > 18 && D.canales.includes('Traditional');
  const canalTextoBri = () => canalBri != null ? nombreCanalCorto(canalBri) : '';
  function zonaCanalBri(r) {
    if (canalBri == null) return r;
    const clientes = r.clientes.filter(c => canalSap(c[0]) === canalBri);
    return { ...r, clientes, prioridades: [1, 2, 3].map(p => clientes.filter(c => tipoBri(c) === p).length) };
  }
  // Zona calculada en un día: solo su listado de ese día, en su orden de visita, con la marca en c[11]
  function zonaDiaBri(r, dia) {
    if (!r.visitas || dia === TODAS_BRI || !r.visitas[dia]) return r;
    const clientes = r.visitas[dia].map(([k, m]) => { const c = r.clientes[k].slice(); c[11] = m; return c; });
    return { ...r, clientes, prioridades: [1, 2, 3].map(p => clientes.filter(c => tipoBri(c) === p).length) };
  }
  const rutasCanalBri = (dia = TODAS_BRI) => D.brigadistas.rutas.map(r => zonaCanalBri(zonaDiaBri(r, dia)));
  // Último ICE para el Excel: el del mes si ya se evaluó (como iceBri); si no, el último del universo
  const iceNumBri = c => { const ev = porSapEval[c[0]], cl = porSapCliente[c[0]]; return ev ? ev[ev.length - 1][6] : cl ? cl[11] : null; };

  function brigadistasPanel() {
    const panel = $('p-brigadistas');
    if (mapaB) { setTimeout(() => mapaB.invalidateSize(), 50); return; }
    const B = D.brigadistas, M = B.mapa, T = B.ice_total || {}, A = B.acomodados || [0, 0], noEjec = B.no_ejecutables || 0;
    const C = B.calculado;
    const origen = M.origen === 'calculado' ? `calculado el ${esc(M.fecha)}` : M.origen === 'enlace' ? `bajado de Google My Maps el ${esc(M.fecha)}`
      : M.origen === 'copia' ? `copia guardada el ${esc(M.fecha)} (en la última publicación no se pudo bajar de Google My Maps)`
      : `archivo ICE.kml del ${esc(M.fecha)}`;
    // Personas con más de una zona el mismo día (y los días en que no tienen ninguna): casi siempre
    // es un nombre mal escrito en My Maps
    const dobles = {};
    for (const [p, d] of B.dobles || []) (dobles[p] = dobles[p] || []).push(d);
    const textoDobles = Object.entries(dobles).map(([p, ds]) => {
      const tiene = new Set(B.rutas.filter(r => r.nombre === p).flatMap(r => r.dias));
      const sin = B.dias.map((_, d) => d).filter(d => d < 6 && !tiene.has(d));
      return `${esc(p)} tiene dos zonas ${ds.map(d => esc(losDias(B.dias[d]))).join(' y ')}${sin.length ? ` y ninguna ${sin.map(d => esc(losDias(B.dias[d]))).join(' ni ')}` : ''}`;
    });
    const notas = C ? [
      `Zonas ${origen}. Se recalculan solas cuando cambian los tipos de cliente (otro mes, el punto oficial del ICE...): cada figura se mueve un poco y conserva su número y sus días.`,
      `Clientes: los <b>P1 (${num(T[1] || 0)}), P2 (${num(T[2] || 0)}) y P3 (${num(T[3] || 0)})</b> de ${esc(D.unidad)} en ${esc(D.mes)} (clasificación del sitio). Los ya evaluados en ICE en ${esc(D.mes)} <b>siguen en el listado</b>, marcados ✅.`,
      A[0] ? `Para que cada figura lleve los mismos P1, P2 y P3, ${plural(A[0], 'cliente quedó', 'clientes quedaron')} en una parte aunque ${A[0] === 1 ? 'cae' : 'caen'} a unos metros de su polígono (el más lejano a ${metrosTexto(A[1])}): en el mapa y el listado van con su parte.` : '',
    ] : [
      `Mapa${M.nombre ? ` «${esc(M.nombre)}»` : ''}: ${origen}. Lo que se cambie en los polígonos de ese mapa de My Maps (o en sus nombres) sale en la siguiente publicación.`,
      `Clientes: los <b>P1 (${num(T[1] || 0)}), P2 (${num(T[2] || 0)}) y P3 (${num(T[3] || 0)})</b> de ${esc(D.unidad)} en ${esc(D.mes)} (clasificación del sitio; se recalcula sola al cambiar de mes), cada uno en la zona donde cae. Los ya evaluados en ICE en ${esc(D.mes)} <b>siguen en el listado</b>, marcados ✅. Los puntos de clientes del mapa de My Maps no cuentan.`,
      A[0] ? `${plural(A[0], 'cliente no cae', 'clientes no caen')} dentro de ninguna zona: ${A[0] === 1 ? 'va' : 'van'} con la zona más cercana (el más lejano a ${metrosTexto(A[1])}).` : '',
      noEjec ? `${plural(noEjec, 'cliente no es', 'clientes no son')} «Cliente brigadista» en la Master Data (no se les puede hacer ÉPICA), pero ${noEjec === 1 ? 'va' : 'van'} en su zona por ser P1, P2 o P3; en el listado ${noEjec === 1 ? 'sale' : 'salen'} «(sin ÉPICA)».` : '',
      textoDobles.length ? `<b>Revisa en My Maps:</b> ${textoDobles.join('; ')}. Si una de esas zonas es de otros días, basta con corregir su nombre en el mapa.` : '',
      (B.sin_dias || []).length ? `<b>Polígonos sin días en el nombre</b> (no salen en ningún día): ${B.sin_dias.map(n => `«${esc(n)}»`).join(', ')}.` : '',
      B.fuera ? `${plural(B.fuera, 'cliente queda', 'clientes quedan')} a más de ${metrosTexto(B.max_fuera)} de todas las zonas: no ${B.fuera === 1 ? 'va' : 'van'} en ningún listado.` : '',
      B.sin_coordenadas ? `${plural(B.sin_coordenadas, 'cliente no tiene', 'clientes no tienen')} coordenadas: no ${B.sin_coordenadas === 1 ? 'va' : 'van'} en ningún listado.` : '',
    ].filter(Boolean);
    // Día inicial: hoy si es de lunes a sábado; si no, el lunes
    const hoyI = B.dias.indexOf(diaSemana(D.hoy));
    const diasAvance = B.avance ? diasAvanceBri() : [];
    canalBri = hayCanalBri() ? D.canales.indexOf('Traditional') : null;     // al abrir, Home Market
    const opcionesCanal = [[null, 'Todos los canales'], [D.canales.indexOf('On Premise'), 'On Premise'], [D.canales.indexOf('Traditional'), 'Home Market']];
    panel.innerHTML = `
      ${hayCanalBri() ? `<div class="ice-subpestanas farmers-barra"><div class="farmers-canal"><span class="poli-rutas-tit">Canal:</span>
        <div class="segmento" id="briCanal" role="group" aria-label="Canal de los clientes de la pestaña Brigadistas">
          ${opcionesCanal.map(([i, n]) => `<button type="button" data-canal="${i == null ? '' : i}" aria-pressed="${i === canalBri}">${esc(n)}</button>`).join('')}
        </div></div>
        <p class="mapa-ayuda farmers-canal-ayuda">Al abrir va <b>Home Market</b>. Con un canal, el mapa, la lista, las tablas, los PDF y el Excel del ZIP quedan solo con los clientes P1, P2 y P3 de ese canal (en el mismo orden de visita, numerados de nuevo); las zonas son las mismas.</p></div>` : ''}
      <div class="mapa-barra">
        <div class="ice-descargas" style="margin-top:0">
          <button type="button" class="ice-btn rojo" id="btnBrigadistas">${svgIcono('descarga')}Descargar listados PDF</button>
          <span>Un ZIP con <b>un PDF por cada zona que se visita el día elegido</b> abajo (al abrir, hoy; con «Todas las zonas», las ${num(B.rutas.length)}, cada una con la fecha de su próxima visita). Cada PDF lleva la <b>foto del mapa</b> con la zona y su recorrido numerado (y al lado, ${esc(D.unidad)} con todas las zonas), el <b>listado de sus clientes: primero los P1, luego los P2 y al final los P3</b>, con su <b>ÉPICA de brigadistas</b> del mes (calificación y fecha en verde, o en rojo si tuvo NoGeo o foto de foto), las columnas <b>NG</b> y <b>FDF</b> con ⚠️ cuando hubo esa incidencia y <b>✅ si ya se evaluó en ICE</b> en ${esc(D.mes)}, y abajo sus <b>P3 con la semana del mes en que es más probable que los evalúen</b>. Junto a los PDF va un <b>Excel para Google My Maps</b> (Clientes_Brigadistas_….xlsx) con los clientes de esas zonas, uno por fila: SAP, cliente, prioridad, visitas en meses anteriores, zona, frecuencia (sus días), Latitude, Longitude, último ICE y lo que más le afectó. Todo sale con el canal elegido arriba.</span>
          <p class="mapa-ayuda descarga-estado" id="btnBrigadistasEstado" role="status" aria-live="polite"></p>
        </div>
        <div class="ice-descargas" style="margin-top:0">
          <button type="button" class="ice-btn rojo" id="btnAvanceBri"${diasAvance.length ? '' : ' disabled'}>${svgIcono('descarga')}Avance Zip</button>
          ${diasAvance.length ? `<label class="ice-check">Día <select id="briAvanceDia">${diasAvance.map(f => `<option value="${f}">${esc(diaSemana(f))} ${esc(fechaCorta(f))}</option>`).join('')}</select></label>` : ''}
          <span>${diasAvance.length ? `Un ZIP con la tabla del <b>avance del día</b> en <b>PNG y PDF</b>: por brigadista, cuántas ÉPICAs hizo <b>en su zona</b> de ese día (a clientes del listado de su zona; ${C ? 'la zona es la RUTA ICE donde hizo más ÉPICAs ese día' : 'la zona sale de su nombre en el mapa'}) y cuántas <b>fuera</b>, con la <b>calificación promedio</b> de cada grupo.` : `Aún no hay ÉPICAs de brigadistas en ${esc(D.mes)}: el avance sale cuando las haya.`}</span>
          <p class="mapa-ayuda descarga-estado" id="btnAvanceBriEstado" role="status" aria-live="polite"></p>
        </div>
        <div class="ice-descargas" style="margin-top:0">
          <button type="button" class="ice-btn rojo" id="btnRutasIce">${svgIcono('descarga')}RutasICE</button>
          <span>Un <b>KMZ</b> con las <b>${num(B.rutas.length)} zonas</b> de brigadistas e impulsores, <b>las mismas del mapa y de los listados</b>: cada una con el nombre de su persona y sus días, su color y cuántos P1, P2 y P3 lleva (una carpeta por días), para abrirlo en Google Earth, Google My Maps o QGIS.</span>
          <p class="mapa-ayuda descarga-estado" id="btnRutasIceEstado" role="status" aria-live="polite"></p>
        </div>
        <div class="mapa-controles">
          <div class="segmento dias" role="group" aria-label="Día de la semana">
            ${B.dias.map((d, i) => `<button type="button" data-bri-dia="${i}" aria-pressed="${i === Math.max(0, hoyI)}">${esc(d)}${i === hoyI ? ' · hoy' : ''}</button>`).join('')}
            <button type="button" data-bri-dia="${TODAS_BRI}" aria-pressed="false" title="Todas las zonas con su recorrido, les toque o no el día elegido">Todas las zonas</button>
          </div>
          <div class="chips" aria-label="Simbología">
            ${[1, 2, 3].map(p => `<span class="chip" style="cursor:default"><span class="punto-prio p${p}" aria-hidden="true"></span>${PRIO[p].corto}</span>`).join('')}
            <span class="chip" style="cursor:default"><span class="punto-prio p3 bri-eval" aria-hidden="true"></span>✅ Ya evaluado en ICE en ${esc(D.mes)} (borde verde)</span>
            <span class="chip" style="cursor:default"><span class="bri-cuadro" aria-hidden="true"></span>Zona del día y su recorrido</span>
            <span class="chip" style="cursor:default"><span class="bri-cuadro gris" aria-hidden="true"></span>Zona de otros días</span>
          </div>
        </div>
        <p class="mapa-resumen" id="briResumen" role="status"></p>
      </div>
      <div class="rutas-cuerpo">
        <div id="briMapa" class="mapa"></div>
        <aside class="rutas-lista" aria-label="Zonas del día"><ul id="briLista"></ul></aside>
      </div>
      <section class="ruta-detalle" id="briDetalle"></section>
      <div class="ruta-detalle">
        ${C ? seccion(`Zonas calculadas · RUTA ICE ${C.primero} a ${C.primero + C.figuras - 1}`,
          `${esc(D.unidad)} se divide en <b>${num(C.figuras)} figuras</b>, una por persona (RUTA ICE ${C.primero}, ${C.primero + 1}...), con <b>el mismo número de P1, P2 y P3 de Home Market</b> (a lo más uno de diferencia), así que las zonas donde más evalúa el ICE quedan repartidas entre varias figuras. Los On Premise van con la parte donde caen: se juntan en avenidas comerciales y repartirlos parejo mandaba clientes a kilómetros de su zona (por eso con «Todos los canales» las cuentas no son iguales). Cada figura va en <b>3 partes</b>, una por frecuencia (lunes y jueves, martes y viernes, miércoles y sábado); en un mismo día las partes que se visitan quedan separadas por toda la unidad. <b>Contrafrecuencia con la preventa</b>: cada cliente va el día de su par en que su preventa no lo visita (frecuencia ZPV), para cubrir más área entre las dos; si un día queda con menos de la mitad de los clientes de la parte, se completa repitiendo sus P1 y luego P2 de ICE más bajo (marcados «(R)», repite). ${B.zonas_cerradas ? 'Los polígonos están <b>cerrados sobre las calles</b>, como las jefaturas, y juntos cubren toda la unidad.' : ''}`,
          `<div id="briTabla"></div>
          ${notas.map(n => `<p class="ice-nota">${n}</p>`).join('')}`) : seccion('Zonas de brigadistas e impulsores',
          `Cada polígono del mapa ICE de My Maps es la <b>zona de una persona</b> (brigadista o impulsor): su nombre dice quién la visita y qué días (por ejemplo «Erick Lunes - Jueves»), y aquí la zona se llama como la persona. ${B.zonas_cerradas ? `Las zonas están <b>cerradas sobre las calles</b>, como las jefaturas: crecen hasta tocarse (cada cliente de la Master Data toma el polígono donde cae o el más cercano y cada manzana es del polígono con más clientes), no se enciman y juntas cubren todo ${esc(D.unidad)}.` : 'Se usan los polígonos de My Maps tal cual.'} Cada zona lleva sus <b>clientes P1, P2 y P3</b> del mes en orden de visita, el <b>mismo listado los días que se visita</b>.`,
          `<div id="briTabla"></div>
          ${notas.map(n => `<p class="ice-nota">${n}</p>`).join('')}`)}
      </div>`;
    $('btnBrigadistas').addEventListener('click', () => {
      const boton = $('btnBrigadistas'), estado = $('btnBrigadistasEstado');
      boton.disabled = true;
      estado.textContent = 'Generando los mapas, los PDF y el ZIP...';
      setTimeout(async () => {
        try {
          const h = await zipBrigadistas(vistaBri.dia(), t => { estado.textContent = t; });
          estado.textContent = `ZIP listo${h.canal ? ` (solo ${h.canal})` : ''}: ${plural(h.pdfs, 'PDF', 'PDF')}, uno por zona ${h.dia === 'todas las zonas' ? '(todas, cada una con su próxima visita)' : `del ${h.dia}`} (${plural(h.hojas, 'hoja')})${h.fotos < h.pdfs ? `; ${h.fotos ? `${plural(h.pdfs - h.fotos, 'PDF salió', 'PDF salieron')}` : 'salieron'} sin la foto del mapa (no se pudo dibujar)` : ', cada uno con la foto del mapa'}${h.excel ? ', y el Excel para My Maps' : ''}.`;
        } catch (e) {
          console.error(e);
          estado.textContent = 'No se pudieron generar los PDF.';
        } finally {
          boton.disabled = false;
        }
      }, 30);
    });
    if ($('briAvanceDia')) $('btnAvanceBri').addEventListener('click', () => {
      const boton = $('btnAvanceBri'), estado = $('btnAvanceBriEstado');
      boton.disabled = true;
      estado.textContent = 'Armando el avance...';
      setTimeout(async () => {
        try {
          const X = await zipAvanceBri($('briAvanceDia').value);
          estado.textContent = `ZIP listo: avance del ${tituloAvanceBri(X).toLowerCase()} (PNG y PDF): ${num(X.total.en)} ÉPICAs en su zona y ${num(X.total.fuera)} fuera.`;
        } catch (e) {
          console.error(e);
          estado.textContent = 'No se pudo armar el avance.';
        } finally {
          boton.disabled = false;
        }
      }, 30);
    });
    $('btnRutasIce').addEventListener('click', async () => {
      const boton = $('btnRutasIce'), estado = $('btnRutasIceEstado');
      boton.disabled = true;
      estado.textContent = 'Generando el KMZ...';
      try {
        const n = await kmzRutasIce();
        estado.textContent = `KMZ listo: ${plural(n, 'zona')} de RutasICE. Revisa tus descargas.`;
      } catch (e) {
        console.error(e);
        estado.textContent = 'No se pudo generar el KMZ.';
      } finally {
        boton.disabled = false;
      }
    });
    vistaBri = mapaRecorridosBri(Math.max(0, hoyI));
    if ($('briCanal')) $('briCanal').addEventListener('click', e => {
      const b = e.target.closest('[data-canal]');
      if (!b) return;
      canalBri = b.dataset.canal === '' ? null : +b.dataset.canal;
      $('briCanal').querySelectorAll('[data-canal]').forEach(x => x.setAttribute('aria-pressed', x === b));
      $('btnBrigadistasEstado').textContent = '';
      vistaBri.pintar();
    });
  }

  // KMZ de las zonas (botón «RutasICE»): las mismas del mapa y de los listados, una marca por zona con
  // el nombre de su persona y sus días, su color del mapa y cuántos P1, P2 y P3 lleva; una carpeta
  // por días (Lunes y jueves, Martes y viernes...). Devuelve cuántas zonas lleva
  async function kmzRutasIce() {
    const B = D.brigadistas;
    const hex = c => '#' + c.match(/\d+/g).slice(0, 3).map(n => (+n).toString(16).padStart(2, '0')).join('');
    const grupos = new Map();
    for (const r of B.rutas) {
      if (!(r.poligono || []).length) continue;
      if (!grupos.has(r.dias_texto)) grupos.set(r.dias_texto, { d: r.dias.length ? r.dias[0] : 9, marcas: [] });
      grupos.get(r.dias_texto).marcas.push({
        nombre: tituloBri(r), color: hex(colorBri(r)), relleno: 0.25, ancho: 3, poligonos: r.poligono,
        descripcion: `${papelBri(r)} · ${r.dias_texto} · P1 ${r.prioridades[0]} · P2 ${r.prioridades[1]} · P3 ${r.prioridades[2]} · ${plural(r.clientes.length, 'cliente')}${r.area_km2 != null ? ` · ${num(r.area_km2, 2)} km²` : ''} · ${origenZonaBri(r)}`,
        datos: { persona: r.nombre, papel: papelBri(r), dias: r.dias_texto, p1: r.prioridades[0], p2: r.prioridades[1], p3: r.prioridades[2],
                 clientes: r.clientes.length, jefaturas: r.jefaturas.join(', '), area_km2: r.area_km2 != null ? r.area_km2 : '', poligono_my_maps: r.mymaps },
      });
    }
    const carpetas = [...grupos].sort((a, b) => a[1].d - b[1].d).map(([nombre, g]) => ({ nombre, marcas: g.marcas }));
    const n = carpetas.reduce((s, c) => s + c.marcas.length, 0);
    if (!n) throw new Error('Sin zonas');
    const fuente = B.zonas_cerradas ? ' Límites trazados sobre las calles de OpenStreetMap (© colaboradores de OpenStreetMap).' : '';
    Archivos.descargar(await Archivos.kmzCarpetas(`RutasICE · ${D.unidad}`,
      calculadoBri() ? `Zonas calculadas de brigadistas ICE de la unidad ${D.unidad} (RUTA ICE ${B.calculado.primero}…): ${B.calculado.figuras} figuras con el mismo número de P1, P2 y P3 de Home Market, cada una en 3 partes (lunes y jueves, martes y viernes, miércoles y sábado), las mismas del mapa de la pestaña Brigadistas y de sus listados.${fuente} Publicado ${D.generado}.`
      : `Zonas de brigadistas e impulsores ICE de la unidad ${D.unidad}: las mismas del mapa de la pestaña Brigadistas y de sus listados${B.zonas_cerradas ? ', cerradas sobre las calles a partir de los polígonos del mapa ICE de My Maps' : ' (polígonos del mapa ICE de My Maps)'}. Cada una con el nombre de la persona que la visita y sus días.${fuente} Publicado ${D.generado}.`,
      carpetas), `RutasICE_${D.unidad}_${D.hoy}.kmz`);
    return n;
  }

  // Tabla de todas las zonas: persona, días, cuántos P1, P2 y P3 lleva y cuántos ya se evaluaron en
  // ICE en el mes; resaltadas las del día elegido
  function tablaBri(dia) {
    const B = D.brigadistas, R = rutasCanalBri();
    const ev = r => r.clientes.filter(evaluadoBri).length;
    const suma = f => R.reduce((s, r) => s + f(r), 0);
    const delDia = rutasCanalBri(dia).filter(r => activaBri(r, dia));
    $('briTabla').innerHTML = `<div class="tabla-scroll"><table class="ice-tabla tabla-bri">
        <thead><tr><th>Zona (persona)</th><th>Días</th>${[1, 2, 3].map(p => `<th>${PRIO[p].corto}</th>`).join('')}<th>Total</th><th title="Ya evaluados en ICE en ${esc(D.mes)}">✅ ICE ${esc(mesCortoBri())}</th></tr></thead>
        <tbody>${R.map(r => `<tr${dia !== TODAS_BRI && r.dias.includes(dia) ? ' class="bri-hoy"' : ''}><th scope="row" class="bri-izq"><span class="ruta-sw" style="background:${colorBri(r)}" aria-hidden="true"></span>${esc(r.nombre)}${r.papel ? ` <span class="muted">(${esc(r.papel.toLowerCase())})</span>` : ''}</th><td class="bri-izq">${esc(r.dias_texto)}</td>${r.prioridades.map(n => `<td>${num(n)}</td>`).join('')}<td class="mix-total">${num(r.clientes.length)}</td><td>${num(ev(r))}</td></tr>`).join('')}</tbody>
        <tfoot><tr><th scope="row">Total</th><td></td>${[0, 1, 2].map(i => `<td>${num(suma(r => r.prioridades[i]))}</td>`).join('')}<td>${num(suma(r => r.clientes.length))}</td><td>${num(suma(ev))}</td></tr></tfoot>
      </table></div>
      ${canalBri != null ? `<p class="ice-nota">Solo clientes ${esc(canalTextoBri())} (botón de canal).</p>` : ''}
      ${dia === TODAS_BRI ? '' : `<p class="ice-nota">Resaltadas: las zonas que se visitan ${esc(losDias(B.dias[dia]))} (${plural(delDia.length, 'zona')}, ${plural(delDia.reduce((s, r) => s + r.clientes.length, 0), 'cliente')}${calculadoBri() ? ' en sus listados de ese día' : ''}).</p>`}
      ${calculadoBri() ? '<p class="ice-nota">Cada zona con todos sus clientes de la semana; cada día lleva solo su listado (contrafrecuencia).</p>' : ''}`;
  }

  // Mapa: todas las zonas; las del día elegido resaltadas (color de su persona, con su nombre) con su
  // recorrido en orden de visita y sus clientes (punto de su prioridad, borde verde si ya se evaluó en
  // ICE en el mes); las demás en gris. Al elegir una zona de la lista se acerca, numera sus clientes y
  // abajo sale su listado
  function mapaRecorridosBri(diaInicial) {
    // R = las zonas con los clientes del canal elegido (se rehace en cada pintar); los polígonos son de todas
    const B = D.brigadistas;
    let R = rutasCanalBri(diaInicial);
    let dia = diaInicial, sel = null;
    mapaB = L.map('briMapa', { preferCanvas: true });
    capaBase(mapaB);
    botonUbicacion(mapaB);
    const capaPol = L.layerGroup().addTo(mapaB), capaEtq = L.layerGroup().addTo(mapaB), capaDia = L.layerGroup().addTo(mapaB), capaNum = L.layerGroup().addTo(mapaB);
    const rend = L.canvas({ padding: 0.4, tolerance: TACTIL ? 8 : 4 });
    // r.poligono = [[exterior, huecos...]] por polígono (la forma MultiPolygon de Leaflet)
    const formas = B.rutas.map(r => L.polygon(r.poligono, { interactive: false }).addTo(capaPol));
    const centroBri = r => {
      if (r.centro) return r.centro;
      const ext = (r.poligono[0] || [])[0] || [];
      return ext.length ? ext.reduce((a, p) => [a[0] + p[0] / ext.length, a[1] + p[1] / ext.length], [0, 0]) : null;
    };
    const todo = L.featureGroup(formas).getBounds();
    if (todo.isValid()) mapaB.fitBounds(todo.pad(0.04)); else mapaB.setView([19.38, -99.06], 12);

    function popupBri(c, r, k) {
      const cl = porSapCliente[c[0]], t = tipoBri(c);
      const marca = c[11] === 1 ? ' · repite: su preventa también va este día' : c[11] === 2 ? ' · su preventa va los dos días de la zona' : c[11] === 0 ? ' · contrafrecuencia: su preventa no va este día' : '';
      const nota = `<p class="pc-nota"><b>${esc(r.nombre)}</b> · zona de ${esc(r.dias_texto.toLowerCase())}: #${k} de su recorrido · ${PRIO[t] ? PRIO[t].corto : '—'}${evaluadoBri(c) ? ` · ✅ ya evaluado en ICE en ${esc(D.mes)}` : ''}${c[8] ? ' · sin ÉPICA (no es «Cliente brigadista»)' : ''} · preventa ${esc(c[4] || '—')} (${esc(c[5] || 'sin frecuencia')})${marca}</p>`;
      if (cl) return popupCliente(cl, nota);
      return `<div class="pc"><div class="pc-cab p3"><b>${esc(c[1] || 'Cliente sin nombre')}</b><span class="pc-sap">SAP <strong>${esc(c[0])}</strong></span></div>${enlacesMapa(c[2], c[3])}${nota}</div>`;
    }

    function estilo() {
      R.forEach((r, i) => {
        const activa = activaBri(r, dia), c = colorBri(r);
        formas[i].setStyle(activa
          ? { color: c, weight: sel === i ? 4 : 2.5, opacity: 0.95, fillColor: c, fillOpacity: sel === i ? 0.24 : 0.15, dashArray: null }
          : { color: '#8A8A8A', weight: 1.2, opacity: 0.75, fillColor: '#8A8A8A', fillOpacity: 0.04, dashArray: '4 4' });
      });
      R.forEach((r, i) => { if (activaBri(r, dia)) formas[i].bringToFront(); });
      capaEtq.clearLayers();
      R.forEach(r => {
        const c = centroBri(r);
        if (!activaBri(r, dia) || !c) return;
        // Con todas las zonas, también sus días (cada persona tiene varias)
        const texto = dia === TODAS_BRI ? `${r.nombre} · ${diasCortosBri(r)}` : r.nombre;
        L.marker(c, { interactive: false, keyboard: false, zIndexOffset: -1000,
          icon: L.divIcon({ className: 'ruta-etiqueta bri-etiqueta', html: `<span style="background:${colorBri(r)};color:${Graficas.tintaSobre(colorBri(r))}">${esc(texto)}</span>`, iconSize: null }) })
          .addTo(capaEtq);
      });
    }

    function pintar() {
      R = rutasCanalBri(dia);
      capaDia.clearLayers();
      capaNum.clearLayers();
      estilo();
      const activas = R.map((r, i) => ({ r, i })).filter(x => activaBri(x.r, dia));
      const marcadores = [], puntos = [];
      activas.forEach(({ r, i }) => {
        const lista = r.clientes;
        if (lista.length > 1) {
          L.polyline(lista.map(c => [c[2], c[3]]), { renderer: rend, color: colorBri(r), weight: sel === i ? 5 : 3, opacity: sel == null || sel === i ? 0.85 : 0.35 })
            .bindTooltip(`${esc(tituloBri(r))} · ${plural(lista.length, 'cliente')} · ${metrosTexto(largoBri(lista))}`, { sticky: true }).addTo(capaDia);
        }
        lista.forEach((c, k) => puntos.push({ c, r, k }));
      });
      // La prioridad 1 hasta arriba
      puntos.sort((a, b) => tipoBri(b.c) - tipoBri(a.c)).forEach(({ c, r, k }) => {
        const s = PRIO[tipoBri(c)] || PRIO[3], ev = evaluadoBri(c);
        const m = L.circleMarker([c[2], c[3]], { renderer: rend, radius: s.radio, color: ev ? VERDE_EPICA : s.borde, weight: ev ? 3 : s.grosor, fillColor: s.relleno, fillOpacity: 1 })
          .bindPopup(() => popupBri(c, r, k + 1), { maxWidth: 320 });
        etiqueta(m, c[1], c[0]);
        m.addTo(capaDia);
        marcadores.push(m);
      });
      // Orden de visita de la zona elegida
      if (sel != null) R[sel].clientes.forEach((c, k) => L.marker([c[2], c[3]], { interactive: false, keyboard: false,
        icon: L.divIcon({ className: 'bri-num', html: `<span>${k + 1}</span>`, iconSize: null }) }).addTo(capaNum));
      mapaB.off('click');
      toqueCercano(mapaB, marcadores);
      const n = activas.reduce((s, x) => s + x.r.clientes.length, 0);
      const nev = activas.reduce((s, x) => s + x.r.clientes.filter(evaluadoBri).length, 0);
      const evaluados = `${canalBri != null ? `${esc(canalTextoBri())} ` : ''}(${num(nev)} ✅ ya ${nev === 1 ? 'evaluado' : 'evaluados'} en ICE en ${esc(D.mes)})`;
      $('briResumen').innerHTML = dia === TODAS_BRI
        ? `<b>Todas las zonas</b>: ${plural(activas.length, 'zona')} con su recorrido, les toque o no el mismo día, ${plural(n, 'cliente')} P1, P2 y P3 ${evaluados}. Cada etiqueta dice la persona y sus días. Elige una zona de la lista para ver su orden de visita y su listado.`
        : `<b>${esc(B.dias[dia])} ${esc(textoFechaBri(dia))}</b>: ${plural(activas.length, 'zona')} en recorrido, ${plural(n, 'cliente')} P1, P2 y P3 ${evaluados}. Las zonas de los demás días van en gris. Elige una zona de la lista para ver su orden de visita y su listado.`;
      $('briLista').innerHTML = activas.length ? activas.map(({ r, i }) => {
        const lista = r.clientes, ev = lista.filter(evaluadoBri).length;
        return `<li><button type="button" class="ruta-item" data-i="${i}" aria-current="${sel === i}">
          <span class="ruta-sw" style="background:${colorBri(r)}" aria-hidden="true"></span>
          <span class="ruta-cod">${esc(r.nombre)}</span>
          <span class="ruta-conteo">${num(lista.length)}</span>
          <span class="ruta-info">${esc(r.dias_texto)}${r.papel ? ` · ${esc(r.papel.toLowerCase())}` : ''} · P1 ${num(r.prioridades[0])} · P2 ${num(r.prioridades[1])} · P3 ${num(r.prioridades[2])} · ✅ ${num(ev)}${lista.length > 1 ? ` · ${metrosTexto(largoBri(lista))}` : ''}</span></button></li>`;
      }).join('') : `<li class="muted">Ninguna zona se visita ${dia === TODAS_BRI ? 'ningún día' : esc(losDias(B.dias[dia]))}.</li>`;
      document.querySelectorAll('#briLista .ruta-item').forEach(b => b.addEventListener('click', () => elegir(+b.dataset.i)));
      detalle();
      tablaBri(dia);
      // El botón de descarga dice de qué día son los listados
      $('btnBrigadistas').innerHTML = dia === TODAS_BRI ? `${svgIcono('descarga')}Descargar listados PDF de todas las zonas`
        : `${svgIcono('descarga')}Descargar listados PDF del ${esc(B.dias[dia].toLowerCase())} ${esc(fechaCorta(fechaBri(dia)))}`;
      $('btnBrigadistas').disabled = !activas.length;
    }

    function elegir(i) {
      sel = sel === i ? null : i;
      if (sel != null && formas[sel]) mapaB.fitBounds(L.featureGroup([formas[sel], ...R[sel].clientes.map(c => L.marker([c[2], c[3]]))]).getBounds().pad(0.08));
      pintar();
    }

    // Listado de la zona elegida (lo mismo que su PDF): sus clientes (primero P1, luego P2 y al final P3)
    // y sus P3 con su semana
    function detalle() {
      const cont = $('briDetalle');
      if (sel == null) { cont.innerHTML = '<p class="muted">Elige una zona de la lista para ver su recorrido en orden de visita y su listado.</p>'; return; }
      const r = R[sel], lista = ordenTipoBri(r), p3 = p3Bri(r), { d, fecha } = diaFechaBri(r, dia);
      const f = partes(fecha), sHoy = semanaDe(f.d), rangos = rangosSemanaBri(fecha);
      const celdaT = t => `<td class="izq${t.negrita ? ' negrita' : ''}">${esc(t.texto)}</td>`;
      const thIce = `<th title="Ya evaluado en ICE en ${esc(D.mes)}">ICE ${esc(mesCortoBri())}</th>`;
      cont.innerHTML = `<div class="ruta-detalle-cab"><div>
          <h3>${esc(r.nombre)} · ${esc(B.dias[d])} ${esc(textoFechaBri(d))}</h3>
          <p>${esc(papelBri(r))} · zona de ${esc(r.dias_texto.toLowerCase())} · ${esc(jefaturasBri(r))} · ${plural(lista.length, 'cliente')}${lista.length > 1 ? ` · recorrido de unos ${metrosTexto(largoBri(r.clientes))} en línea recta de uno a otro` : ''}</p></div></div>
        <h4 class="bri-sub">Clientes P1, P2 y P3 · ${num(lista.length)}</h4>
        <p class="ice-nota">Primero los P1, luego los P2 y al final los P3. # = su número en el recorrido (el de los puntos del mapa y de la foto del PDF).${r.visitas && dia !== TODAS_BRI ? ` Contrafrecuencia: este día van los de la zona a los que su preventa no visita hoy; los demás van el ${esc(otroDiaBri(r, d))}. «(R)» = repite: P1 o P2 que se repiten para completar el día (su preventa también va hoy).` : r.visitas ? ' Con «Todas las zonas» salen todos los clientes de la zona; cada día lleva solo su listado (elige el día arriba).' : ''}</p>
        <div class="tabla-scroll"><table class="ice-tabla">
          <thead><tr><th class="izq">#</th><th class="izq">Tipo</th><th class="izq">SAP</th><th class="izq">Cliente</th><th class="izq">Dirección</th><th class="izq">Último ICE</th><th class="izq">Más le quitó</th><th class="izq">ÉPICA</th><th>NG</th><th>FDF</th>${thIce}</tr></thead>
          <tbody>${lista.length ? lista.map(({ c, k }) => { const t = tipoBri(c); return `<tr><td class="izq">${k}</td><td class="izq">${PRIO[t] && t ? `<span class="prio ${PRIO[t].clase}">${PRIO[t].corto}</span>` : '—'}</td><td class="izq">${esc(c[0])}</td><td class="izq">${esc(nombreBri(c))}</td><td class="izq">${esc(direccionBri(c))}</td>${celdaT(iceBri(c))}${celdaT(peorBri(c))}${celdasEpicaHtml(epicaBri(c))}${celdaEvaluadoHtml(c)}</tr>`; }).join('')
            : '<tr><td class="izq muted" colspan="11">Ningún cliente P1, P2 ni P3 en esta zona.</td></tr>'}</tbody>
        </table></div>
        <h4 class="bri-sub">Clientes P3: semana en que es más probable que los evalúen · ${num(p3.length)}</h4>
        <p class="ice-nota">Semana del mes en que más veces lo ha evaluado el auditor (si hay empate, la de su visita más reciente). El ${esc(B.dias[d].toLowerCase())} ${f.d} de ${esc(MESES[f.m - 1])} es semana ${sHoy}: esos van en negritas. # = su número en el recorrido.</p>
        <div class="tabla-scroll"><table class="ice-tabla">
          <thead><tr><th class="izq">#</th><th class="izq">SAP</th><th class="izq">Cliente</th><th class="izq">Semana más evaluada</th>${thIce}</tr></thead>
          <tbody>${p3.length ? p3.map(({ c, k, s }) => `<tr${s === sHoy ? ' class="negrita"' : ''}><td class="izq">${k}</td><td class="izq">${esc(c[0])}</td><td class="izq">${esc(nombreBri(c))}</td><td class="izq">${s ? `${s} (días ${rangos[s]})` : 'Sin fecha'}</td>${celdaEvaluadoHtml(c)}</tr>`).join('')
            : '<tr><td class="izq muted" colspan="5">Esta zona no tiene clientes P3.</td></tr>'}</tbody>
        </table></div>`;
    }

    document.querySelectorAll('#p-brigadistas [data-bri-dia]').forEach(b => b.addEventListener('click', () => {
      document.querySelectorAll('#p-brigadistas [data-bri-dia]').forEach(x => x.setAttribute('aria-pressed', x === b));
      dia = +b.dataset.briDia;
      if (sel != null && !activaBri(R[sel], dia)) sel = null;
      $('btnBrigadistasEstado').textContent = '';
      pintar();
    }));
    pintar();
    return { pintar, dia: () => dia };
  }

  // ── Avance del día de los brigadistas (botón «Avance Zip») ───────────
  // D.brigadistas.avance = {usuarios: [[clave, nombre, índice de su persona en el mapa o -1]], epicas:
  // [[clave, 'AAAA-MM-DD HH:MM', sap, calificación, índice de la zona de su cliente o -1]]} (ÉPICAs del
  // mes hechas por brigadistas de la unidad). La zona de cada brigadista ese día es la de su persona en
  // el mapa que se visita ese día de la semana; si no tiene (su nombre no está en el mapa o ese día no
  // le toca zona), la zona donde hizo más ÉPICAs ese día (marcada con *). «En su zona» = a clientes del
  // listado de esa zona y «fuera» = las demás.
  const diasAvanceBri = () => [...new Set(((D.brigadistas.avance || {}).epicas || []).map(e => e[1].slice(0, 10)))].sort().reverse();
  const promedioBri = xs => { const v = xs.map(e => e[3]).filter(x => x != null && x > 0); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };

  function avanceBri(fecha) {
    const B = D.brigadistas, A = B.avance, f = partes(fecha);
    const d = (new Date(f.a, f.m - 1, f.d).getDay() + 6) % 7;
    const delMes = f.m === D.mes_num && f.a === D.anio;          // los listados son de la clasificación del mes
    const delDia = A.epicas.filter(e => e[1].slice(0, 10) === fecha);
    const filas = A.usuarios.map(([clave, nombre, persona]) => {
      const ses = delDia.filter(e => e[0] === clave);
      let zonas = persona != null && persona >= 0 ? B.rutas.map((r, i) => (r.persona === persona && r.dias.includes(d) ? i : -1)).filter(i => i >= 0) : [];
      const porNombre = zonas.length > 0;
      if (!porNombre) {
        const cuenta = {};
        for (const e of ses) if (e[4] != null && e[4] >= 0) cuenta[e[4]] = (cuenta[e[4]] || 0) + 1;
        const top = Object.keys(cuenta).sort((a, b) => cuenta[b] - cuenta[a] || a - b)[0];
        zonas = top != null ? [+top] : [];
      }
      const lis = new Set(delMes ? zonas.flatMap(i => zonaDiaBri(B.rutas[i], d).clientes.map(c => c[0])) : []);
      const en = ses.filter(e => lis.has(e[2])), fuera = ses.filter(e => !lis.has(e[2]));
      const zona = zonas.map(i => `${B.rutas[i].nombre} · ${diasCortosBri(B.rutas[i])}`).join(' + ');
      return { clave, nombre, zona: zona ? `${zona}${porNombre ? '' : ' *'}` : null, listado: lis.size, en: en.length, promEn: promedioBri(en),
               fuera: fuera.length, promFuera: promedioBri(fuera), eEn: en, eFuera: fuera };
    });
    const total = { en: filas.reduce((a, x) => a + x.en, 0), fuera: filas.reduce((a, x) => a + x.fuera, 0),
                    listado: filas.reduce((a, x) => a + x.listado, 0),
                    promEn: promedioBri(filas.flatMap(x => x.eEn)), promFuera: promedioBri(filas.flatMap(x => x.eFuera)) };
    return { fecha, dia: diaSemana(fecha), conPlan: delMes, filas, total };
  }

  const tituloAvanceBri = X => `${X.dia} ${partes(X.fecha).d} de ${MESES[partes(X.fecha).m - 1]} de ${partes(X.fecha).a}`;
  const notasAvanceBri = X => [
    calculadoBri() ? `Zona: la zona calculada (RUTA ICE) donde hizo más ÉPICAs ese día (${X.dia.toLowerCase()}), marcada con *: las zonas calculadas todavía no tienen brigadista asignado. En su zona: ÉPICAs a clientes del listado de ese día de esa zona (sus P1, P2 y P3${X.conPlan ? '' : '; ese día no hay listado'}), de cuántos trae el listado; Fuera: ÉPICAs a clientes que no están en ese listado.` :
    `Zona: la de su nombre en el mapa ICE que se visita ese día (${X.dia.toLowerCase()}); con *, su nombre no está en el mapa o ese día no le toca zona y se toma la zona donde hizo más ÉPICAs. En su zona: ÉPICAs a clientes del listado de esa zona (sus P1, P2 y P3${X.conPlan ? '' : '; ese día no hay listado'}), de cuántos trae el listado; Fuera: ÉPICAs a clientes que no están en ese listado.`,
    'Promedios: calificación promedio de esas ÉPICAs (las de 0 no cuentan). Solo cuentan las ÉPICAs hechas por brigadistas.'];

  async function pngAvanceBri(X) {
    const P = IcePreventa.png;
    await P.fuentes();
    const columnas = [{ titulo: 'Brigadista', ancho: 280, alinear: 'left' }, { titulo: 'Zona', ancho: 210 },
                      { titulo: 'ÉPICAs en\nsu zona', ancho: 150 }, { titulo: 'Promedio en\nsu zona', ancho: 150 },
                      { titulo: 'ÉPICAs\nfuera', ancho: 130 }, { titulo: 'Promedio\nfuera', ancho: 130 }];
    const fila = (x, total) => ({ total: !!total, celdas: [
      total ? { t: 'Total', peso: 800 } : { t: x.clave, sub: x.nombre },
      { t: total ? '' : x.zona || '—', color: x.zona || total ? NEGRO : GRIS_OSC },
      { t: num(x.en), sub: x.listado ? `de ${num(x.listado)} del listado` : null },
      { t: dec1(x.promEn) }, { t: num(x.fuera) }, { t: dec1(x.promFuera) }] });
    const filas = X.filas.map(x => fila(x)).concat([fila(X.total, true)]);
    const ancho = columnas.reduce((a, c) => a + c.ancho, 0) + 2 * P.MARGEN;
    const renglones = notasAvanceBri(X).flatMap(n => P.renglonesImg(n, ancho - 2 * P.MARGEN, 11.5));
    const alto = P.CAB + 40 + 66 + 50 + filas.length * P.FILA + 30 + renglones.length * 18 + P.PIE + 10;
    const L = P.lienzo(ancho, alto);
    P.marco(L, 'Avance brigadistas', `ÉPICAs del ${tituloAvanceBri(X).toLowerCase()}`, `Unidad ${D.unidad} · ${calculadoBri() ? "zonas calculadas RUTA ICE" : "zonas de brigadistas del mapa ICE"}`);
    let y = P.seccionImg(L, P.CAB + 40, `ÉPICAs del ${tituloAvanceBri(X).toLowerCase()}`,
      `${plural(X.filas.length, 'brigadista')} · ${num(X.total.en)} en su zona y ${num(X.total.fuera)} fuera`);
    y = P.tablaImg(L, P.MARGEN, y, columnas, filas);
    renglones.forEach((n, k) => P.texto(L.g, P.MARGEN, y + 30 + k * 18, n, { tam: 11.5, color: GRIS_OSC }));
    return P.aPng(L.c);
  }

  function pdfAvanceBri(X) {
    const doc = new PDF.Documento({ titulo: `Avance brigadistas · ${D.unidad} · ${X.fecha}` }), ancho = doc.W - 2 * PDF_M;
    const ctx = { doc, y: 0 };
    const hoja = () => {
      doc.pagina();
      doc.rect(0, 0, doc.W, 8, { relleno: ROJO });
      doc.texto(PDF_M, 25, `REPORTE ICE · UNIDAD ${D.unidad.toUpperCase()} · BRIGADISTAS · AVANCE DEL DÍA`, { tam: 7.5, negrita: true, color: GRIS_OSC, max: ancho - 200 });
      doc.texto(doc.W - PDF_M, 25, `Generado ${D.generado}`, { tam: 8, color: NEGRO, alinear: 'der' });
      doc.texto(PDF_M, 50, 'AVANCE BRIGADISTAS', { tam: 20, negrita: true, color: ROJO });
      doc.texto(doc.W - PDF_M, 50, tituloAvanceBri(X).toUpperCase(), { tam: 11, negrita: true, color: NEGRO, alinear: 'der' });
      ctx.y = 62;
    };
    doc.pie((n, total) => {
      doc.linea(PDF_M, doc.H - 30, doc.W - PDF_M, doc.H - 30, { color: GRIS, grosor: 0.5 });
      doc.texto(PDF_M, doc.H - 19, `BRIGADAS VDM · BRIGADISTAS · UNIDAD ${D.unidad.toUpperCase()} · AVANCE DEL ${X.fecha}`, { tam: 6.5, color: GRIS_OSC });
      doc.texto(doc.W - PDF_M, doc.H - 19, `Página ${n} de ${total}`, { tam: 6.5, color: GRIS_OSC, alinear: 'der' });
    });
    hoja();
    for (const linea of PDF.renglones(`${plural(X.filas.length, 'brigadista')} · ${num(X.total.en)} ÉPICAs en su zona y ${num(X.total.fuera)} fuera.`, ancho, 9)) {
      ctx.y += 12; doc.texto(PDF_M, ctx.y, linea, { tam: 9, color: NEGRO });
    }
    ctx.y += 10;
    // Los anchos suman el ancho útil de la hoja (612 - 2 · PDF_M)
    const columnas = [{ titulo: 'Brigadista', ancho: 160 }, { titulo: 'Zona', ancho: 92 }, { titulo: 'En su zona', ancho: 62, alinear: 'der' },
                      { titulo: 'Del listado', ancho: 56, alinear: 'der' }, { titulo: 'Prom. en zona', ancho: 58, alinear: 'der' },
                      { titulo: 'Fuera', ancho: 52, alinear: 'der' }, { titulo: 'Prom. fuera', ancho: 68, alinear: 'der' }];
    const filas = X.filas.map(x => [`${x.clave} · ${x.nombre}`, x.zona || '—', num(x.en), x.listado ? num(x.listado) : '—', dec1(x.promEn), num(x.fuera), dec1(x.promFuera)])
      .concat([[{ texto: 'Total', negrita: true }, '', { texto: num(X.total.en), negrita: true }, { texto: num(X.total.listado), negrita: true },
                { texto: dec1(X.total.promEn), negrita: true }, { texto: num(X.total.fuera), negrita: true }, { texto: dec1(X.total.promFuera), negrita: true }]]);
    tablaPdf(ctx, columnas, filas, hoja);
    ctx.y += 8;
    for (const n of notasAvanceBri(X)) for (const linea of PDF.renglones(n, ancho, 7)) { ctx.y += 9; doc.texto(PDF_M, ctx.y, linea, { tam: 7, color: GRIS_OSC }); }
    return doc;
  }

  // ZIP con la tabla del avance del día en PNG y en PDF
  async function zipAvanceBri(fecha) {
    const X = avanceBri(fecha), raiz = limpioArchivo(`Avance_Brigadistas_${D.unidad}_${fecha}`);
    const entradas = [{ nombre: `${raiz}/${raiz}.png`, datos: await pngAvanceBri(X), guardar: true },
                      { nombre: `${raiz}/${raiz}.pdf`, datos: new Uint8Array(await pdfAvanceBri(X).blob().arrayBuffer()) }];
    Archivos.descargar(await Archivos.zip(entradas), `${raiz}.zip`);
    return X;
  }

  // ── Foto del mapa para los PDF de brigadistas ─────────────────────────
  // Dos imágenes JPEG dibujadas en un lienzo con los mosaicos de OpenStreetMap (los mismos del mapa
  // de la página; permiten dibujarse en un lienzo): el recorrido numerado (el # del listado) sobre la
  // zona, encuadrado en sus clientes, y al lado toda la unidad con todas las zonas y esa resaltada. Si un mosaico no llega,
  // queda el fondo gris; si el lienzo no se puede leer, se dibuja sin mosaicos.
  const FOTO_ANCHO = 400, FOTO_ALTO = 300, FOTO_RECUADRO = 140, FOTO_SEP = 8, FOTO_PX = 2;   // puntos de la hoja y píxeles por punto
  const RECORRIDO_FOTO = '#262626';      // la línea del recorrido (el borde de la zona va del color de su persona)
  const MOSAICO = 256, TIEMPO_MOSAICO = 12000;
  const mosaicos = new Map();
  function mosaico(z, x, y) {
    const n = 2 ** z;
    if (y < 0 || y >= n) return Promise.resolve(null);
    const url = `https://tile.openstreetmap.org/${z}/${((x % n) + n) % n}/${y}.png`;
    if (!mosaicos.has(url)) mosaicos.set(url, new Promise(listo => {
      const img = new Image();
      const t = setTimeout(() => listo(null), TIEMPO_MOSAICO);
      img.crossOrigin = 'anonymous';
      img.onload = () => { clearTimeout(t); listo(img); };
      img.onerror = () => { clearTimeout(t); mosaicos.delete(url); listo(null); };
      img.src = url;
    }));
    return mosaicos.get(url);
  }
  // Mercator web a zoom 0 (unidades de un mosaico de 256)
  const mercatorBri = (lat, lon) => {
    const s = Math.sin(Math.max(-85, Math.min(85, lat)) * Math.PI / 180);
    return [(lon + 180) / 360 * MOSAICO, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * MOSAICO];
  };
  // Vista de la caja {s, w, n, e} en un lienzo W × H con un margen: zoom (fraccionario) y de lat/lon a píxel
  function vistaFotoBri(caja, W, H, margen, zMax) {
    const a = mercatorBri(caja.n, caja.w), b = mercatorBri(caja.s, caja.e);
    const bw = Math.max(1e-7, b[0] - a[0]), bh = Math.max(1e-7, b[1] - a[1]);
    const zf = Math.max(1, Math.min(zMax, Math.log2(Math.min((W - 2 * margen) / bw, (H - 2 * margen) / bh))));
    const e = 2 ** zf, ox = (a[0] + b[0]) / 2 * e - W / 2, oy = (a[1] + b[1]) / 2 * e - H / 2;
    return { zf, z: Math.floor(zf), e, ox, oy, px: (lat, lon) => { const p = mercatorBri(lat, lon); return [p[0] * e - ox, p[1] * e - oy]; } };
  }
  async function mosaicosBri(g, V, W, H) {
    const t = MOSAICO * 2 ** (V.zf - V.z), tareas = [];
    for (let x = Math.floor(V.ox / t); x <= Math.floor((V.ox + W) / t); x++) {
      for (let y = Math.floor(V.oy / t); y <= Math.floor((V.oy + H) / t); y++) {
        tareas.push(mosaico(V.z, x, y).then(img => { if (img) g.drawImage(img, x * t - V.ox, y * t - V.oy, t + 0.6, t + 0.6); }));
      }
    }
    await Promise.all(tareas);
  }
  const conAlfaBri = (rgb, a) => rgb.replace(/^rgb\(([^)]+)\)$/, `rgba($1,${a})`);
  // Color mezclado con blanco (para el PDF, que no tiene transparencia)
  const aclararBri = (rgb, k) => { const v = rgb.match(/\d+/g).slice(0, 3).map(n => Math.round(+n + (255 - n) * k)); return `rgb(${v.join(',')})`; };
  function zonaFotoBri(g, V, poligono, { borde, ancho, relleno = null, guiones = null }) {
    g.beginPath();
    for (const pol of poligono) for (const anillo of pol) anillo.forEach(([la, lo], i) => { const [x, y] = V.px(la, lo); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
    if (relleno) { g.fillStyle = relleno; g.fill('evenodd'); }
    g.setLineDash(guiones || []);
    g.lineJoin = 'round';
    g.strokeStyle = borde; g.lineWidth = ancho; g.stroke();
    g.setLineDash([]);
  }
  const cajaBri = coords => coords.reduce((c, [la, lo]) => ({ s: Math.min(c.s, la), n: Math.max(c.n, la), w: Math.min(c.w, lo), e: Math.max(c.e, lo) }),
                                          { s: Infinity, n: -Infinity, w: Infinity, e: -Infinity });
  const exterioresBri = r => (r.poligono || []).flatMap(p => p[0] || []);
  async function jpegBri(lienzo) {
    const blob = await new Promise((listo, falla) => { try { lienzo.toBlob(listo, 'image/jpeg', 0.86); } catch (e) { falla(e); } });
    if (!blob) throw new Error('Lienzo vacío');
    return { bytes: new Uint8Array(await blob.arrayBuffer()), pw: lienzo.width, ph: lienzo.height };
  }
  async function fotoBri(r, conMosaicos = true) {
    const B = D.brigadistas, color = colorBri(r), clientes = r.clientes.map(c => [c[2], c[3]]);
    // Encuadre: el recorrido (los clientes); sin clientes, la zona. La zona completa se ve en el recuadro
    const coords = clientes.length >= 2 ? clientes : [...exterioresBri(r), ...clientes];
    if (!coords.length) return null;
    // La zona con su recorrido
    const W = FOTO_ANCHO * FOTO_PX, H = FOTO_ALTO * FOTO_PX;
    const c1 = document.createElement('canvas');
    c1.width = W; c1.height = H;
    const g = c1.getContext('2d'), V = vistaFotoBri(cajaBri(coords), W, H, 34, 17);
    g.fillStyle = '#ECEEF0'; g.fillRect(0, 0, W, H);
    if (conMosaicos) await mosaicosBri(g, V, W, H);
    g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(0, 0, W, H);
    B.rutas.forEach(o => { if (o.poligono !== r.poligono) zonaFotoBri(g, V, o.poligono, { borde: 'rgba(80,80,80,0.7)', ancho: 1.6, guiones: [7, 5] }); });
    zonaFotoBri(g, V, r.poligono, { borde: color, ancho: 4.5, relleno: conAlfaBri(color, 0.12) });
    const pts = r.clientes.map(c => V.px(c[2], c[3]));
    if (pts.length > 1) {
      for (const [w, c] of [[7.5, 'rgba(255,255,255,0.92)'], [3.4, RECORRIDO_FOTO]]) {
        g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
        g.lineJoin = 'round'; g.lineCap = 'round'; g.strokeStyle = c; g.lineWidth = w; g.stroke();
      }
    }
    // Clientes numerados (# del listado), la prioridad 1 hasta arriba
    const orden = r.clientes.map((c, k) => k).sort((a, b) => tipoBri(r.clientes[b]) - tipoBri(r.clientes[a]) || b - a);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const k of orden) {
      const c = r.clientes[k], [x, y] = pts[k], t = tipoBri(c), s = PRIO[t] || PRIO[3], ev = evaluadoBri(c);
      const rad = t === 1 ? 10.5 : 9.5;
      g.beginPath(); g.arc(x, y, rad + (ev ? 3.5 : 1.5), 0, 2 * Math.PI); g.fillStyle = ev ? VERDE_EPICA : BLANCO; g.fill();
      g.beginPath(); g.arc(x, y, rad, 0, 2 * Math.PI); g.fillStyle = s.relleno; g.fill();
      if (t >= 3) { g.strokeStyle = GRIS_OSC; g.lineWidth = 2; g.stroke(); }
      g.fillStyle = t >= 3 ? NEGRO : BLANCO;
      g.font = `800 ${k + 1 >= 100 ? 9 : 11}px Montserrat, Arial, sans-serif`;
      g.fillText(String(k + 1), x, y + 0.5);
    }
    g.textAlign = 'right'; g.textBaseline = 'bottom'; g.font = '600 15px Montserrat, Arial, sans-serif';
    const marca = '© OpenStreetMap', wm = g.measureText(marca).width;
    g.fillStyle = 'rgba(255,255,255,0.85)'; g.fillRect(W - wm - 14, H - 24, wm + 14, 24);
    g.fillStyle = GRIS_OSC; g.fillText(marca, W - 7, H - 4);
    // Toda la unidad con todas las zonas y esta resaltada
    const R2 = FOTO_RECUADRO * FOTO_PX;
    const c2 = document.createElement('canvas');
    c2.width = c2.height = R2;
    const g2 = c2.getContext('2d'), V2 = vistaFotoBri(cajaBri(B.rutas.flatMap(exterioresBri)), R2, R2, 8, 15);
    g2.fillStyle = '#ECEEF0'; g2.fillRect(0, 0, R2, R2);
    if (conMosaicos) await mosaicosBri(g2, V2, R2, R2);
    g2.fillStyle = 'rgba(255,255,255,0.35)'; g2.fillRect(0, 0, R2, R2);
    B.rutas.forEach(o => { if (o.poligono !== r.poligono) zonaFotoBri(g2, V2, o.poligono, { borde: 'rgba(80,80,80,0.75)', ancho: 1, relleno: 'rgba(120,120,120,0.10)' }); });
    zonaFotoBri(g2, V2, r.poligono, { borde: color, ancho: 2.5, relleno: conAlfaBri(color, 0.6) });
    return { principal: await jpegBri(c1), recuadro: await jpegBri(c2) };
  }

  // La foto en el PDF: el mapa de la zona a la izquierda y, a la derecha, la unidad y la simbología
  function fotoPdfBri(ctx, r, foto) {
    const { doc } = ctx, y = ctx.y + 8, x2 = PDF_M + FOTO_ANCHO + FOTO_SEP, color = colorBri(r);
    doc.imagen(PDF_M, y, FOTO_ANCHO, FOTO_ALTO, foto.principal.bytes, foto.principal.pw, foto.principal.ph);
    doc.rect(PDF_M, y, FOTO_ANCHO, FOTO_ALTO, { borde: GRIS, grosor: 0.6 });
    doc.texto(x2, y + 7, `TU ZONA EN ${D.unidad.toUpperCase()}`, { tam: 6.5, negrita: true, color: GRIS_OSC, max: FOTO_RECUADRO });
    doc.imagen(x2, y + 11, FOTO_RECUADRO, FOTO_RECUADRO, foto.recuadro.bytes, foto.recuadro.pw, foto.recuadro.ph);
    doc.rect(x2, y + 11, FOTO_RECUADRO, FOTO_RECUADRO, { borde: GRIS, grosor: 0.6 });
    let yy = y + 11 + FOTO_RECUADRO + 16;
    doc.texto(x2, yy, 'SIMBOLOGÍA', { tam: 6.5, negrita: true, color: GRIS_OSC });
    yy += 13;
    const item = (dibujar, texto) => { dibujar(x2 + 6, yy - 2.8); doc.texto(x2 + 16, yy, texto, { tam: 7, color: NEGRO, max: FOTO_RECUADRO - 16 }); yy += 12.5; };
    item((x, z) => doc.circulo(x, z, 4, { relleno: ROJO, borde: BLANCO, grosor: 0.8 }), 'P1 (el número es su # del listado)');
    item((x, z) => doc.circulo(x, z, 4, { relleno: NEGRO, borde: BLANCO, grosor: 0.8 }), 'P2');
    item((x, z) => doc.circulo(x, z, 3.6, { relleno: BLANCO, borde: GRIS_OSC, grosor: 1.1 }), 'P3');
    item((x, z) => doc.circulo(x, z, 3.6, { relleno: BLANCO, borde: VERDE_EPICA, grosor: 1.8 }), `Ya evaluado en ICE en ${D.mes}`);
    item((x, z) => doc.linea(x - 5, z, x + 5, z, { color: RECORRIDO_FOTO, grosor: 1.8 }), 'Recorrido sugerido');
    item((x, z) => doc.rect(x - 5, z - 4, 10, 8, { relleno: aclararBri(color, 0.82), borde: color, grosor: 1.2 }), 'Tu zona');
    item((x, z) => doc.rect(x - 5, z - 4, 10, 8, { borde: GRIS, grosor: 0.8 }), 'Zonas de los demás');
    doc.texto(PDF_M, y + FOTO_ALTO + 9, 'Recorrido sugerido en orden de visita: cada número es el # del cliente en el listado. Mapa: © colaboradores de OpenStreetMap.', { tam: 6.5, color: GRIS_OSC, max: doc.W - 2 * PDF_M });
    ctx.y = y + FOTO_ALTO + 12;
  }

  // ── PDF de cada zona ──────────────────────────────────────────────────
  // Encabezado de una hoja de la zona r el día d (ctx.fecha): franja, persona y jefaturas, el día y
  // qué son estos clientes. Deja ctx.y abajo
  function hojaBrigadista(ctx, r, d, sigue) {
    const { doc } = ctx, B = D.brigadistas, ancho = doc.W - 2 * PDF_M, f = partes(ctx.fecha);
    doc.pagina();
    doc.rect(0, 0, doc.W, 8, { relleno: ROJO });
    doc.texto(PDF_M, 25, `REPORTE ICE · UNIDAD ${D.unidad.toUpperCase()} · ${papelBri(r).toUpperCase()} · ZONA DE ${r.dias_texto.toUpperCase()}`, { tam: 7.5, negrita: true, color: GRIS_OSC, max: ancho - 210 });
    doc.texto(doc.W - PDF_M, 25, D.corte ? `Corte ICE al ${D.corte.texto}` : `Sin evaluaciones ICE de ${D.mes} todavía`, { tam: 8, color: NEGRO, alinear: 'der', max: 205 });
    const w = doc.texto(PDF_M, 50, r.nombre.toUpperCase(), { tam: 20, negrita: true, color: ROJO, max: ancho - 200 });
    if (sigue) doc.texto(PDF_M + w + 8, 50, '(continuación)', { tam: 9, color: GRIS_OSC });
    doc.texto(doc.W - PDF_M, 50, jefaturasBri(r).toUpperCase(), { tam: 11, negrita: true, color: NEGRO, alinear: 'der', max: 190 });
    doc.texto(PDF_M, 72, `${B.dias[d].toUpperCase()} ${f.d} DE ${MESES[f.m - 1].toUpperCase()} DE ${f.a} · ${plural(r.clientes.length, 'cliente').toUpperCase()}${canalBri != null ? ` ${canalTextoBri().toUpperCase()}` : ''}`, { tam: 13, negrita: true, color: NEGRO, max: ancho });
    if (sigue) { ctx.y = 80; return; }
    const ev = r.clientes.filter(evaluadoBri).length, [p1, p2, p3] = r.prioridades;
    const texto = r.clientes.length
      ? `Tus clientes P1, P2 y P3${canalBri != null ? ` ${canalTextoBri()}` : ''} de ${D.mes} en tu zona (${origenZonaBri(r)}): P1 ${num(p1)} · P2 ${num(p2)} · P3 ${num(p3)}. ${r.visitas
          ? `Contrafrecuencia: hoy van los de tu zona a los que su preventa no visita este día; los demás van el ${otroDiaBri(r, d)}. «(R)» = repite: P1 o P2 que se repiten para completar el día (su preventa también va hoy).`
          : `Es el mismo listado ${r.dias.map(x => losDias(B.dias[x] || DIAS[(x + 1) % 7])).join(' y ')}.`} Van primero los P1, luego los P2 y al final los P3; # = su número en el recorrido del mapa (orden de visita). ` +
        (ev ? `${plural(ev, 'cliente ya está evaluado', 'clientes ya están evaluados')} en ICE en ${D.mes} (palomita verde en la columna ICE ${mesCortoBri().toUpperCase()}): ${ev === 1 ? 'sigue' : 'siguen'} en el listado.` : `Ninguno se ha evaluado en ICE en ${D.mes} todavía.`)
      : `Sin clientes P1, P2 ni P3${canalBri != null ? ` ${canalTextoBri()}` : ''} de ${D.mes} en tu zona.`;
    let y = 88;
    for (const linea of PDF.renglones(texto, ancho, 8.5)) { doc.texto(PDF_M, y, linea, { tam: 8.5, color: NEGRO }); y += 11; }
    const nota = `Más le quitó: la submétrica que más puntos le quitó en su última evaluación ICE. ÉPICA: la de ${D.mes} hecha por brigadistas${epicaAl() ? ` (datos al ${fechaLarga(epicaAl())})` : ''} (la de preventa y farmers no cuenta): calificación y fecha en verde si no tuvo incidencias y en rojo si tuvo alguna, o Pendiente. ${notaNgFdf()}`;
    for (const linea of PDF.renglones(nota, ancho, 7)) { doc.texto(PDF_M, y, linea, { tam: 7, color: GRIS_OSC }); y += 9; }
    ctx.y = y;
  }

  // Título de una sección de la hoja (si ya no cabe con un renglón, sigue en otra hoja)
  function seccionBrigadista(ctx, titulo, nueva, extra = 0) {
    if (ctx.y + 18 + 15 + PDF_FILA + extra > ctx.doc.H - 42) nueva();
    const y = ctx.y + 12;
    ctx.doc.rect(PDF_M, y, 4, 13, { relleno: ROJO });
    ctx.doc.texto(PDF_M + 10, y + 10.5, titulo, { tam: 10.5, negrita: true, color: NEGRO });
    ctx.y = y + 18;
  }

  // Clientes P3 con la semana del mes en que es más probable que los evalúen (como en los PDF de
  // Preventa: dos bloques lado a lado), en negritas los de la semana de la fecha del PDF. Si no caben,
  // siguen en otra hoja
  function semanasP3Bri(ctx, r, nueva) {
    const lista = p3Bri(r);
    if (!lista.length) return;
    const { doc } = ctx, ancho = doc.W - 2 * PDF_M, f = partes(ctx.fecha), sHoy = semanaDe(f.d), rangos = rangosSemanaBri(ctx.fecha);
    const nota = PDF.renglones(`Semana del mes en que más veces lo ha evaluado el auditor (si hay empate, la de su visita más reciente). El ${DIAS[new Date(f.a, f.m - 1, f.d).getDay()].toLowerCase()} ${f.d} de ${MESES[f.m - 1]} es semana ${sHoy}: esos van en negritas. # = su número en el recorrido.`, ancho, 7);
    seccionBrigadista(ctx, `CLIENTES P3: SEMANA EN QUE ES MÁS PROBABLE QUE LOS EVALÚEN · ${lista.length}`, nueva, nota.length * 9 + 6);
    nota.forEach((linea, i) => doc.texto(PDF_M, ctx.y + 6 + i * 9, linea, { tam: 7, color: GRIS_OSC }));
    let ty = ctx.y + 6 + (nota.length - 1) * 9 + 6;
    const w = (ancho - P3_SEP) / 2;
    const columnas = [['#', 16], ['SAP', P3_ANCHO_SAP], ['Cliente', w - 16 - P3_ANCHO_SAP - 74 - 34], ['Semana probable', 74], [`ICE ${mesCortoBri()}`, 34]];
    let resto = lista;
    while (resto.length) {
      const cabe = Math.max(1, Math.floor((doc.H - 42 - ty - 15) / P3_FILA));
      const trozo = resto.slice(0, 2 * cabe), filas = Math.ceil(trozo.length / 2);
      resto = resto.slice(trozo.length);
      [trozo.slice(0, filas), trozo.slice(filas)].filter(b => b.length).forEach((bloque, b) => {
        const x0 = PDF_M + b * (w + P3_SEP);
        let x = x0;
        for (const [titulo, a] of columnas) {
          doc.texto(x + 4, ty + 10, titulo.toUpperCase(), { tam: 6.5, negrita: true, color: GRIS_OSC, max: a - 6 });
          x += a;
        }
        doc.linea(x0, ty + 14, x0 + w, ty + 14, { color: NEGRO, grosor: 0.8 });
        let yy = ty + 15;
        bloque.forEach(({ c, k, s }, j) => {
          if (j % 2) doc.rect(x0, yy, w, P3_FILA, { relleno: '#F4F4F4' });
          const negrita = s === sHoy, valores = [k, c[0], nombreBri(c), s ? `${s} (días ${rangos[s]})` : 'Sin fecha'];
          let xc = x0;
          columnas.forEach(([, a], i) => {
            if (i === 4) { if (evaluadoBri(c)) doc.palomita(xc + a / 2, yy + P3_FILA - 2.5, 8.5); }
            else doc.texto(xc + 4, yy + 9.3, String(valores[i]), { tam: 8, negrita, color: s || i < 3 ? NEGRO : GRIS_OSC, max: a - 7 });
            xc += a;
          });
          yy += P3_FILA;
        });
        doc.linea(x0, yy, x0 + w, yy, { color: GRIS, grosor: 0.5 });
      });
      ctx.y = ty + 15 + filas * P3_FILA;
      if (resto.length) { nueva(); ty = ctx.y + 4; }
    }
  }

  // PDF de una zona con sus clientes el día d (ctx.fecha = la próxima fecha de ese día): la foto del
  // mapa, el listado de sus clientes, primero P1, luego P2 y al final P3 (con su ÉPICA de brigadistas, NG, FDF y ✅
  // si ya se evaluó en ICE en el mes) y abajo sus P3 con la semana en que es más probable que los evalúen
  function pdfBrigadista(r, d, fecha, foto) {
    const B = D.brigadistas, f = partes(fecha);
    const doc = new PDF.Documento({ titulo: `Brigadistas · ${r.nombre} · ${B.dias[d]} ${f.d} de ${MESES[f.m - 1]} · ${D.unidad}` });
    const ctx = { doc, y: 0, fecha };
    doc.pie((n, total) => {
      doc.linea(PDF_M, doc.H - 30, doc.W - PDF_M, doc.H - 30, { color: GRIS, grosor: 0.5 });
      doc.texto(PDF_M, doc.H - 19, `BRIGADAS VDM · BRIGADISTAS · UNIDAD ${D.unidad.toUpperCase()} · ${r.nombre.toUpperCase()} · ${B.dias[d].toUpperCase()} ${f.d} DE ${MESES[f.m - 1].toUpperCase()}`, { tam: 6.5, color: GRIS_OSC, max: doc.W - 2 * PDF_M - 90 });
      doc.texto(doc.W - PDF_M, doc.H - 19, `Página ${n} de ${total}`, { tam: 6.5, color: GRIS_OSC, alinear: 'der' });
    });
    // Los anchos suman el ancho útil de la hoja (612 - 2 · PDF_M)
    const columnas = [{ titulo: '#', ancho: 16 }, { titulo: 'Tipo', ancho: 28 }, { titulo: 'SAP', ancho: 50 }, { titulo: 'Cliente', ancho: 98 },
                      { titulo: 'Dirección', ancho: 92 }, { titulo: 'Últ. ICE', ancho: 46, alinear: 'der' }, { titulo: 'Más le quitó', ancho: 70 },
                      { titulo: 'ÉPICA', ancho: 70 }, { titulo: 'NG', ancho: 20 }, { titulo: 'FDF', ancho: 24 }, { titulo: `ICE ${mesCortoBri()}`, ancho: 34 }];
    const epica3 = c => { const e = epicaBri(c); return [celdaEpica(e), celdaNg(e), celdaFdf(e)]; };
    const nueva = () => hojaBrigadista(ctx, r, d, true);
    hojaBrigadista(ctx, r, d, false);
    if (foto) fotoPdfBri(ctx, r, foto);
    if (!r.clientes.length) return doc;
    seccionBrigadista(ctx, `CLIENTES P1, P2 Y P3 · ${r.clientes.length}`, nueva);
    tablaPdf(ctx, columnas, ordenTipoBri(r).map(({ c, k }) => [k, { tipo: tipoBri(c) }, c[0], c[8] ? { texto: nombreBri(c), negrita: true } : nombreBri(c),
      direccionBri(c), iceBri(c), peorBri(c), ...epica3(c), evaluadoBri(c) ? { palomita: true } : '']), nueva);
    semanasP3Bri(ctx, r, nueva);
    return doc;
  }

  // ZIP con un PDF por zona que se visita el día d (0 = lunes), con la próxima fecha de ese día; con
  // d = TODAS_BRI, todas las zonas, cada una con la fecha de su próxima visita
  async function zipBrigadistas(d, avance) {
    const B = D.brigadistas, todas = d === TODAS_BRI, f = partes(todas ? D.hoy : fechaBri(d));
    // Cada zona con el listado del día de su PDF (en «Todas las zonas», el de su próxima visita)
    const zonas = D.brigadistas.rutas.filter(r => activaBri(r, d)).map(r0 => zonaCanalBri(zonaDiaBri(r0, diaFechaBri(r0, d).d)));
    const canal = canalTextoBri().replace(/\s+/g, '');
    const raiz = limpioArchivo((todas ? `Brigadistas_${D.unidad}_todas_las_zonas_${f.d}_${MESES[f.m - 1]}_${f.a}`
      : `Brigadistas_${D.unidad}_${B.dias[d]}_${f.d}_${MESES[f.m - 1]}_${f.a}`) + (canal ? `_${canal}` : '')), entradas = [], usados = new Map();
    const excel = [];
    let hojas = 0, fotos = 0;
    for (const [j, r] of zonas.entries()) {
      if (avance) avance(`Generando ${j + 1} de ${zonas.length}: ${r.nombre} (mapa y PDF)...`);
      let foto = null;
      try { foto = await fotoBri(r); } catch (e) {
        console.error(e);
        try { foto = await fotoBri(r, false); } catch (e2) { console.error(e2); }
      }
      if (foto) fotos++;
      const z = diaFechaBri(r, d), doc = pdfBrigadista(r, z.d, z.fecha, foto);
      hojas += doc.paginas.length;
      let nombre = limpioArchivo(`${r.nombre}_${r.dias_texto}`);
      const k = (usados.get(nombre) || 0) + 1;
      usados.set(nombre, k);
      if (k > 1) nombre += `_${k}`;
      entradas.push({ nombre: `${raiz}/${nombre}.pdf`, datos: new Uint8Array(await doc.blob().arrayBuffer()) });
      // Excel para My Maps: los clientes de la zona en el orden de su listado (P1, P2 y P3)
      excel.push(...ordenTipoBri(r).map(({ c }) => filaMyMaps(c[0], c[1], tipoBri(c), c[2], c[3], r.nombre, r.dias_texto, iceNumBri(c))));
    }
    const pdfs = entradas.length;
    if (excel.length) entradas.push({ nombre: `${raiz}/${nombreExcelMyMaps('Brigadistas', todas ? 'todas_las_zonas' : B.dias[d], `${f.a}-${String(f.m).padStart(2, '0')}-${String(f.d).padStart(2, '0')}`, canal)}`,
                                      datos: await Archivos.xlsx('Clientes', columnasMyMaps('Zona'), excel) });
    Archivos.descargar(await Archivos.zip(entradas), `${raiz}.zip`);
    return { pdfs, hojas, fotos, excel: excel.length, canal: canalTextoBri(), dia: todas ? 'todas las zonas' : `${B.dias[d].toLowerCase()} ${f.d} de ${MESES[f.m - 1]}` };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
  // Lo que comparte con el administrador (js/ice-admin.js)
  return { util: { capaBase, limitesRobustos, svgIcono, calorRanking, COLOR_METRICA, pintarTamanos } };
})();
