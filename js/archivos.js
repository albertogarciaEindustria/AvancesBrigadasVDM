/* Archivos que se arman y descargan en el navegador, sin bibliotecas externas
 * (los usan el sitio de brigadistas y el sitio ICE):
 *   - ZIP con uno o varios archivos (deflate con CompressionStream si el
 *     navegador puede; si no, guardados tal cual)
 *   - Excel .xlsx de una hoja, listo para importar en Google My Maps, y Excel de
 *     varias hojas con formato (libro: pesos, porcentajes, título y notas; lo usa
 *     el cálculo de pagos del líder)
 *   - PowerPoint .pptx con portada y tablas (ranking ICE de las pestañas On Premise y
 *     Home Market)
 *   - KML de los polígonos de concentración (Programas/poligonos_ice.py), que
 *     se descarga como KMZ (un ZIP con doc.kml), y KMZ por carpetas para los
 *     polígonos del sitio ICE (jefaturas, concentración y zonas que restan) */
const Archivos = (function () {
  'use strict';
  const { esc, num } = Util;

  // Niveles de los polígonos: % de la probabilidad que reúne cada uno. KML
  // usa colores aabbggrr: relleno rojo con transparencia y su línea
  const NIVELES = {
    50: { nombre: 'Núcleo', kml: ['6b0000f4', 'ff0000c4', 2] },
    75: { nombre: 'Zona alta', kml: ['3d0000f4', 'ff0000f4', 1.5] },
    90: { nombre: 'Zona amplia', kml: ['1f0000f4', 'ff0000f4', 1] },
  };

  // ── ZIP ───────────────────────────────────────────────────────────────
  const TABLA_CRC = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  function crc32(bytes) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) c = TABLA_CRC[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  const bytesDe = d => typeof d === 'string' ? new TextEncoder().encode(d) : d;

  async function comprimir(datos) {
    if (window.CompressionStream) {
      try {
        const flujo = new Blob([datos]).stream().pipeThrough(new CompressionStream('deflate-raw'));
        return [new Uint8Array(await new Response(flujo).arrayBuffer()), 8];
      } catch (e) { /* sin deflate-raw: se guarda tal cual */ }
    }
    return [datos, 0];
  }

  // Escribe [[desplazamiento, valor, bytes]] en little endian
  function campos(largo, lista) {
    const v = new DataView(new ArrayBuffer(largo));
    for (const [o, x, t] of lista) { if (t === 4) v.setUint32(o, x, true); else v.setUint16(o, x, true); }
    return v;
  }

  /** ZIP de [{nombre, datos: Uint8Array o texto, guardar}] (nombres en UTF-8). guardar: va
   *  tal cual, sin comprimir (PNG y otros que ya vienen comprimidos: no se ganaría nada). */
  async function zip(entradas, tipo = 'application/zip') {
    const f = new Date();
    const hora = (f.getHours() << 11) | (f.getMinutes() << 5) | (f.getSeconds() >> 1);
    const dia = ((f.getFullYear() - 1980) << 9) | ((f.getMonth() + 1) << 5) | f.getDate();
    const partes = [], central = [];
    let desplazamiento = 0, tamCentral = 0;
    for (const e of entradas) {
      const datos = bytesDe(e.datos), n = new TextEncoder().encode(e.nombre), crc = crc32(datos);
      const [cuerpo, metodo] = e.guardar ? [datos, 0] : await comprimir(datos);
      const local = campos(30, [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [8, metodo, 2], [10, hora, 2], [12, dia, 2],
        [14, crc, 4], [18, cuerpo.length, 4], [22, datos.length, 4], [26, n.length, 2], [28, 0, 2]]);
      const cab = campos(46, [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [10, metodo, 2], [12, hora, 2],
        [14, dia, 2], [16, crc, 4], [20, cuerpo.length, 4], [24, datos.length, 4], [28, n.length, 2], [30, 0, 2],
        [32, 0, 2], [34, 0, 2], [36, 0, 2], [38, 0, 4], [42, desplazamiento, 4]]);
      partes.push(local, n, cuerpo);
      central.push(cab, n);
      desplazamiento += 30 + n.length + cuerpo.length;
      tamCentral += 46 + n.length;
    }
    const fin = campos(22, [[0, 0x06054b50, 4], [4, 0, 2], [6, 0, 2], [8, entradas.length, 2], [10, entradas.length, 2],
      [12, tamCentral, 4], [16, desplazamiento, 4], [20, 0, 2]]);
    return new Blob([...partes, ...central, fin], { type: tipo });
  }

  // ── Excel (.xlsx de una hoja) ─────────────────────────────────────────
  // Texto en cada celda (inlineStr: nunca se toma como fórmula), números como
  // número, encabezado en negritas, fijo y con filtro
  const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const NS = 'http://schemas.openxmlformats.org';
  const limpio = s => String(s).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F￾￿]/g, '');
  function letra(i) { let s = ''; for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; }

  /** Uint8Array del .xlsx. columnas = [{titulo, ancho}]; filas = [[valor]]
   *  (número, texto o null). */
  async function xlsx(hoja, columnas, filas) {
    const celda = (v, ref, estilo = '') => {
      if (v == null || v === '') return '';
      if (typeof v === 'number' && Number.isFinite(v)) return `<c r="${ref}"${estilo}><v>${v}</v></c>`;
      return `<c r="${ref}"${estilo} t="inlineStr"><is><t xml:space="preserve">${esc(limpio(v))}</t></is></c>`;
    };
    const renglones = [`<row r="1">${columnas.map((c, j) => celda(c.titulo, `${letra(j)}1`, ' s="1"')).join('')}</row>`];
    filas.forEach((f, i) => renglones.push(`<row r="${i + 2}">${f.map((v, j) => celda(v, `${letra(j)}${i + 2}`)).join('')}</row>`));
    const ultima = `${letra(columnas.length - 1)}${filas.length + 1}`;
    const archivos = [
      ['[Content_Types].xml', `${XML}<Types xmlns="${NS}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`],
      ['_rels/.rels', `${XML}<Relationships xmlns="${NS}/package/2006/relationships"><Relationship Id="rId1" Type="${NS}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ['xl/workbook.xml', `${XML}<workbook xmlns="${NS}/spreadsheetml/2006/main" xmlns:r="${NS}/officeDocument/2006/relationships"><sheets><sheet name="${esc(limpio(hoja).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31))}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
      ['xl/_rels/workbook.xml.rels', `${XML}<Relationships xmlns="${NS}/package/2006/relationships"><Relationship Id="rId1" Type="${NS}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${NS}/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
      ['xl/styles.xml', `${XML}<styleSheet xmlns="${NS}/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
      ['xl/worksheets/sheet1.xml', `${XML}<worksheet xmlns="${NS}/spreadsheetml/2006/main"><dimension ref="A1:${ultima}"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${columnas.map((c, j) => `<col min="${j + 1}" max="${j + 1}" width="${c.ancho || 14}" customWidth="1"/>`).join('')}</cols><sheetData>${renglones.join('')}</sheetData><autoFilter ref="A1:${ultima}"/></worksheet>`],
    ];
    const blob = await zip(archivos.map(([nombre, datos]) => ({ nombre, datos })));
    return new Uint8Array(await blob.arrayBuffer());
  }

  // ── Excel de varias hojas con formato ─────────────────────────────────
  // Cada hoja: {nombre, titulo?, subtitulo?, columnas: [{titulo, ancho, formato}], filas,
  // notas?: [texto], filtro?: true}. Arriba van el título (rojo) y el subtítulo, luego la
  // tabla con encabezado blanco sobre rojo (fijo al bajar) y abajo las notas. Una fila
  // puede ser {total: true, celdas: [...]} (en negritas). Formatos de columna: 'entero',
  // 'dec1', 'dec2', 'pct1' y 'pct0' (fracción: 0.853 se ve 85.3 %) y 'dinero' ($1,234.56).
  const FORMATOS = { entero: 1, dec1: 2, dec2: 3, pct1: 4, pct0: 5, dinero: 6 };
  const ESTILOS_LIBRO = `${XML}<styleSheet xmlns="${NS}/spreadsheetml/2006/main">
<numFmts count="3"><numFmt numFmtId="164" formatCode="0.0"/><numFmt numFmtId="165" formatCode="0.0%"/><numFmt numFmtId="166" formatCode="&quot;$&quot;#,##0.00"/></numFmts>
<fonts count="5"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="15"/><color rgb="FFF40000"/><name val="Calibri"/></font><font><sz val="10"/><color rgb="FF4D4D4D"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF40000"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top style="thin"><color rgb="FF000000"/></top><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="17">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="9" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="166" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="0" fontId="2" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment wrapText="1" vertical="center"/></xf>
<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>
<xf numFmtId="0" fontId="1" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1"/>
<xf numFmtId="3" fontId="1" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyNumberFormat="1"/>
<xf numFmtId="164" fontId="1" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyNumberFormat="1"/>
<xf numFmtId="4" fontId="1" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyNumberFormat="1"/>
<xf numFmtId="165" fontId="1" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyNumberFormat="1"/>
<xf numFmtId="9" fontId="1" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyNumberFormat="1"/>
<xf numFmtId="166" fontId="1" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyNumberFormat="1"/>
</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

  /** Uint8Array del .xlsx con las hojas dadas (ver arriba). */
  async function libro(hojas) {
    const celda = (v, ref, s) => {
      if (v == null || v === '') return s ? `<c r="${ref}" s="${s}"/>` : '';
      if (typeof v === 'number' && Number.isFinite(v)) return `<c r="${ref}"${s ? ` s="${s}"` : ''}><v>${v}</v></c>`;
      return `<c r="${ref}"${s ? ` s="${s}"` : ''} t="inlineStr"><is><t xml:space="preserve">${esc(limpio(v))}</t></is></c>`;
    };
    const nombres = new Set();
    const nombreHoja = h => {
      let n = limpio(h.nombre).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Hoja';
      for (let i = 2; nombres.has(n.toLowerCase()); i++) n = `${n.slice(0, 28)} ${i}`;
      nombres.add(n.toLowerCase());
      return n;
    };
    const hojaXml = h => {
      const nc = h.columnas.length, ult = letra(nc - 1), filas = [], unir = [];
      let r = 1;
      if (h.titulo) { filas.push(`<row r="${r}" ht="24" customHeight="1">${celda(h.titulo, `A${r}`, 8)}</row>`); unir.push(`A${r}:${ult}${r}`); r++; }
      if (h.subtitulo) { filas.push(`<row r="${r}" ht="${Math.min(90, 15 * Math.ceil(String(h.subtitulo).length / 150))}" customHeight="1">${celda(h.subtitulo, `A${r}`, 9)}</row>`); unir.push(`A${r}:${ult}${r}`); r++; }
      if (r > 1) r++;
      const cab = r;
      filas.push(`<row r="${r}" ht="42" customHeight="1">${h.columnas.map((c, j) => celda(c.titulo, `${letra(j)}${r}`, 7)).join('')}</row>`);
      r++;
      for (const f of h.filas) {
        const total = !Array.isArray(f) && f.total, valores = Array.isArray(f) ? f : f.celdas;
        filas.push(`<row r="${r}">${valores.map((v, j) => celda(v, `${letra(j)}${r}`, (FORMATOS[h.columnas[j].formato] || 0) + (total ? 10 : 0))).join('')}</row>`);
        r++;
      }
      const finTabla = r - 1;
      if (h.notas && h.notas.length) {
        r++;
        for (const n of h.notas) {
          filas.push(`<row r="${r}" ht="${Math.min(120, 15 * Math.ceil(String(n).length / 150))}" customHeight="1">${celda(n, `A${r}`, 9)}</row>`);
          unir.push(`A${r}:${ult}${r}`);
          r++;
        }
      }
      return `${XML}<worksheet xmlns="${NS}/spreadsheetml/2006/main"><dimension ref="A1:${ult}${Math.max(r - 1, 1)}"/>`
        + `<sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="${cab}" topLeftCell="A${cab + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
        + `<cols>${h.columnas.map((c, j) => `<col min="${j + 1}" max="${j + 1}" width="${c.ancho || 14}" customWidth="1"/>`).join('')}</cols>`
        + `<sheetData>${filas.join('')}</sheetData>`
        + (h.filtro !== false && h.filas.length ? `<autoFilter ref="A${cab}:${ult}${finTabla}"/>` : '')
        + (unir.length ? `<mergeCells count="${unir.length}">${unir.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : '')
        + '</worksheet>';
    };
    const nombresHojas = hojas.map(nombreHoja);
    const archivos = [
      ['[Content_Types].xml', `${XML}<Types xmlns="${NS}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${hojas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`],
      ['_rels/.rels', `${XML}<Relationships xmlns="${NS}/package/2006/relationships"><Relationship Id="rId1" Type="${NS}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ['xl/workbook.xml', `${XML}<workbook xmlns="${NS}/spreadsheetml/2006/main" xmlns:r="${NS}/officeDocument/2006/relationships"><sheets>${nombresHojas.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
      ['xl/_rels/workbook.xml.rels', `${XML}<Relationships xmlns="${NS}/package/2006/relationships">${hojas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${NS}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${hojas.length + 1}" Type="${NS}/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
      ['xl/styles.xml', ESTILOS_LIBRO],
      ...hojas.map((h, i) => [`xl/worksheets/sheet${i + 1}.xml`, hojaXml(h)]),
    ];
    const blob = await zip(archivos.map(([nombre, datos]) => ({ nombre, datos })));
    return new Uint8Array(await blob.arrayBuffer());
  }

  // ── KML de los polígonos ──────────────────────────────────────────────
  /** KML de un resultado de poligonos_ice.calcular (solo polígonos). `peso` =
   *  cómo se llama lo que pesa cada cliente ('evaluaciones', 'días con ÉPICA'). */
  function kmlPoligonos(R, { titulo, descripcion, peso }) {
    const anillo = a => [...a, a[0]].map(([lat, lon]) => `${lon},${lat},0`).join(' ');
    const dato = (k, v) => `<Data name="${k}"><value>${esc(v)}</value></Data>`;
    const pct = n => R.evaluaciones ? `${num(n / R.evaluaciones * 100, 0)} %` : '—';
    return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
<Document>
<name>${esc(titulo)}</name>
<description>${esc(descripcion)}</description>
${[90, 75, 50].map(p => { const [relleno, linea, ancho] = NIVELES[p].kml; return `<Style id="n${p}"><LineStyle><color>${linea}</color><width>${ancho}</width></LineStyle><PolyStyle><color>${relleno}</color></PolyStyle></Style>`; }).join('\n')}
${[...R.niveles].sort((a, b) => b.p - a.p).map(n => `<Folder>
<name>${esc(`${NIVELES[n.p].nombre} (${n.p} %): ${pct(n.evaluaciones)} de ${peso}, ${num(n.area_km2, 1)} km²`)}</name>
${n.poligonos.map((q, k) => `<Placemark>
<name>${esc(`${NIVELES[n.p].nombre} ${k + 1}`)}</name>
<description>${esc(`${num(q.evaluaciones)} ${peso} (${pct(q.evaluaciones)} del total) de ${num(q.clientes)} clientes · ${num(q.area_km2, 2)} km²`)}</description>
<styleUrl>#n${n.p}</styleUrl>
<ExtendedData>${dato('nivel_pct', n.p)}${dato('zona', `${NIVELES[n.p].nombre} ${k + 1}`)}${dato(peso.replace(/\W+/g, '_'), q.evaluaciones)}${dato('clientes', q.clientes)}${dato('area_km2', q.area_km2)}</ExtendedData>
<Polygon><tessellate>1</tessellate><outerBoundaryIs><LinearRing><coordinates>${anillo(q.anillos[0])}</coordinates></LinearRing></outerBoundaryIs>${q.anillos.slice(1).map(h => `<innerBoundaryIs><LinearRing><coordinates>${anillo(h)}</coordinates></LinearRing></innerBoundaryIs>`).join('')}</Polygon>
</Placemark>`).join('\n')}
</Folder>`).join('\n')}
</Document>
</kml>
`;
  }

  /** KMZ (Blob) de un resultado de poligonos_ice.calcular. */
  function kmz(R, opciones) {
    return zip([{ nombre: 'doc.kml', datos: kmlPoligonos(R, opciones) }], 'application/vnd.google-earth.kmz');
  }

  // ── KMZ por carpetas (jefaturas, concentración y zonas que restan) ────
  /** Color KML (aabbggrr) de un '#RRGGBB' y su opacidad 0–1. */
  function colorKml(hex, alfa = 1) {
    const h = hex.replace('#', '');
    return Math.round(alfa * 255).toString(16).padStart(2, '0') + h.slice(4, 6) + h.slice(2, 4) + h.slice(0, 2);
  }

  /** KMZ (Blob) con una carpeta por grupo. carpetas = [{nombre, marcas:
   *  [{nombre, descripcion, color '#RRGGBB', relleno 0–1, ancho, datos: {k: v},
   *    poligonos: [[exterior, huecos...]] con vértices [lat, lon]}]}] */
  function kmzCarpetas(titulo, descripcion, carpetas) {
    const anillo = a => [...a, a[0]].map(([lat, lon]) => `${lon},${lat},0`).join(' ');
    const poligono = q => `<Polygon><tessellate>1</tessellate><outerBoundaryIs><LinearRing><coordinates>${anillo(q[0])}</coordinates></LinearRing></outerBoundaryIs>${q.slice(1).map(h => `<innerBoundaryIs><LinearRing><coordinates>${anillo(h)}</coordinates></LinearRing></innerBoundaryIs>`).join('')}</Polygon>`;
    const estilos = new Map();
    const estilo = m => {
      const clave = `${colorKml(m.color, 1)}|${colorKml(m.color, m.relleno)}|${m.ancho || 2}`;
      if (!estilos.has(clave)) estilos.set(clave, `e${estilos.size}`);
      return estilos.get(clave);
    };
    // Una carpeta trae sus marcas y, si las tiene, sus subcarpetas (`carpetas`)
    const carpeta = c => `<Folder>
<name>${esc(c.nombre)}</name>
${(c.marcas || []).map(m => `<Placemark>
<name>${esc(m.nombre)}</name>
<description>${esc(m.descripcion || '')}</description>
<styleUrl>#${estilo(m)}</styleUrl>
<ExtendedData>${Object.entries(m.datos || {}).map(([k, v]) => `<Data name="${esc(k)}"><value>${esc(v)}</value></Data>`).join('')}</ExtendedData>
${m.poligonos.length === 1 ? poligono(m.poligonos[0]) : `<MultiGeometry>${m.poligonos.map(poligono).join('')}</MultiGeometry>`}
</Placemark>`).join('\n')}
${(c.carpetas || []).map(carpeta).join('\n')}
</Folder>`;
    const cuerpo = carpetas.map(carpeta).join('\n');
    const kml = `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
<Document>
<name>${esc(titulo)}</name>
<description>${esc(descripcion)}</description>
${[...estilos].map(([clave, id]) => { const [linea, relleno, ancho] = clave.split('|'); return `<Style id="${id}"><LineStyle><color>${linea}</color><width>${ancho}</width></LineStyle><PolyStyle><color>${relleno}</color></PolyStyle></Style>`; }).join('\n')}
${cuerpo}
</Document>
</kml>
`;
    return zip([{ nombre: 'doc.kml', datos: kml }], 'application/vnd.google-earth.kmz');
  }

  // ── PowerPoint (.pptx) con tablas ─────────────────────────────────────
  // Presentación 16:9 armada a mano (sin bibliotecas): una portada y diapositivas con
  // título, subtítulo y una tabla; si la tabla no cabe, sigue en otra diapositiva con el
  // mismo encabezado («continuación»). Letra Arial (viene en todas las computadoras con
  // Office), colores de la marca: rojo #F40000, negro y blanco.
  //   diapositivas: [{ portada: true, titulo, subtitulo, lineas: [texto] }
  //                | { titulo, subtitulo, tabla: { columnas: [{ titulo, ancho (relativo), alinear: 'der' }],
  //                                                filas: [[celda]] }, vacio: texto si no hay filas }]
  //   celda: texto o número, o { texto, negrita, fondo: '#RRGGBB' o 'rgb(r,g,b)', color }
  //   opciones: { titulo (del archivo), pie (texto abajo a la izquierda de cada diapositiva) }
  const EMU = 914400, SLIDE_W = 12192000, SLIDE_H = 6858000;
  const P_NS = `xmlns:a="${NS}/drawingml/2006/main" xmlns:r="${NS}/officeDocument/2006/relationships" xmlns:p="${NS}/presentationml/2006/main"`;
  const hexPpt = c => {
    const m = /^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/.exec(String(c || ''));
    if (m) return m.slice(1).map(v => (+v).toString(16).padStart(2, '0')).join('').toUpperCase();
    return String(c || '000000').replace('#', '').toUpperCase();
  };
  const pulg = v => Math.round(v * EMU);
  const GRUPO_VACIO = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
  function corrida(texto, { tam = 12, negrita = false, color = '000000' } = {}) {
    return `<a:r><a:rPr lang="es-MX" sz="${Math.round(tam * 100)}"${negrita ? ' b="1"' : ''} dirty="0"><a:solidFill><a:srgbClr val="${hexPpt(color)}"/></a:solidFill><a:latin typeface="Arial"/><a:cs typeface="Arial"/></a:rPr><a:t>${esc(limpio(texto))}</a:t></a:r>`;
  }
  // Cuadro de texto: líneas = [texto] (un párrafo cada una)
  function cuadroPpt(id, nombre, x, y, w, h, lineas, estilo = {}, { relleno = null, alinear = 'l', ancla = 't' } = {}) {
    const parrafos = lineas.map(t => `<a:p><a:pPr algn="${alinear}"/>${t === '' ? '' : corrida(t, estilo)}<a:endParaRPr lang="es-MX" sz="${Math.round((estilo.tam || 12) * 100)}" dirty="0"/></a:p>`).join('');
    return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${esc(nombre)}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>`
      + `<p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>`
      + (relleno ? `<a:solidFill><a:srgbClr val="${hexPpt(relleno)}"/></a:solidFill>` : '<a:noFill/>') + '</p:spPr>'
      + `<p:txBody><a:bodyPr wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" anchor="${ancla}"><a:noAutofit/></a:bodyPr><a:lstStyle/>${parrafos}</p:txBody></p:sp>`;
  }
  function rectPpt(id, x, y, w, h, color) {
    return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Fondo ${id}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm>`
      + `<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="${hexPpt(color)}"/></a:solidFill><a:ln><a:noFill/></a:ln></p:spPr>`
      + '<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="es-MX" dirty="0"/></a:p></p:txBody></p:sp>';
  }
  const LINEA_NO = '<a:noFill/>';
  function celdaPpt(v, col, cabecera, tam) {
    const t = v != null && typeof v === 'object' ? v : { texto: v };
    const texto = t.texto == null ? '' : String(t.texto);
    const alinear = col.alinear === 'der' ? 'r' : col.alinear === 'centro' ? 'ctr' : 'l';
    const color = cabecera ? 'FFFFFF' : t.color || '000000';
    const p = `<a:p><a:pPr algn="${alinear}"/>${texto ? corrida(texto, { tam, negrita: cabecera || !!t.negrita, color }) : ''}<a:endParaRPr lang="es-MX" sz="${tam * 100}" dirty="0"/></a:p>`;
    const borde = `<a:lnL w="0">${LINEA_NO}</a:lnL><a:lnR w="0">${LINEA_NO}</a:lnR><a:lnT w="0">${LINEA_NO}</a:lnT>`
      + `<a:lnB w="9525" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:srgbClr val="${cabecera ? '000000' : 'D9D9D9'}"/></a:solidFill><a:prstDash val="solid"/></a:lnB>`;
    const fondo = cabecera ? '<a:solidFill><a:srgbClr val="000000"/></a:solidFill>'
      : t.fondo ? `<a:solidFill><a:srgbClr val="${hexPpt(t.fondo)}"/></a:solidFill>` : '<a:noFill/>';
    return `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/>${p}</a:txBody><a:tcPr marL="68580" marR="68580" marT="27432" marB="27432" anchor="ctr">${borde}${fondo}</a:tcPr></a:tc>`;
  }
  function tablaPpt(id, x, y, w, columnas, filas, altoCab, altoFila, tam) {
    const total = columnas.reduce((s, c) => s + (c.ancho || 1), 0);
    const anchos = columnas.map(c => Math.round(w * (c.ancho || 1) / total));
    anchos[anchos.length - 1] += w - anchos.reduce((s, v) => s + v, 0);
    const cab = `<a:tr h="${altoCab}">${columnas.map(c => celdaPpt(c.titulo, c, true, Math.max(9, tam - 1))).join('')}</a:tr>`;
    const cuerpo = filas.map(f => `<a:tr h="${altoFila}">${columnas.map((c, j) => celdaPpt(f[j], c, false, tam)).join('')}</a:tr>`).join('');
    const alto = altoCab + altoFila * filas.length;
    return `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${id}" name="Tabla ${id}"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>`
      + `<p:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${alto}"/></p:xfrm><a:graphic><a:graphicData uri="${NS}/drawingml/2006/table">`
      + `<a:tbl><a:tblPr firstRow="1"/><a:tblGrid>${anchos.map(a => `<a:gridCol w="${a}"/>`).join('')}</a:tblGrid>${cab}${cuerpo}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`;
  }
  const THEME_PPT = `${XML}<a:theme xmlns:a="${NS}/drawingml/2006/main" name="Brigadas VDM"><a:themeElements>`
    + '<a:clrScheme name="Brigadas VDM"><a:dk1><a:srgbClr val="000000"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="4D4D4D"/></a:dk2><a:lt2><a:srgbClr val="F4F4F4"/></a:lt2>'
    + '<a:accent1><a:srgbClr val="F40000"/></a:accent1><a:accent2><a:srgbClr val="000000"/></a:accent2><a:accent3><a:srgbClr val="8C8C8C"/></a:accent3><a:accent4><a:srgbClr val="B00000"/></a:accent4><a:accent5><a:srgbClr val="12A150"/></a:accent5><a:accent6><a:srgbClr val="FFD54A"/></a:accent6>'
    + '<a:hlink><a:srgbClr val="F40000"/></a:hlink><a:folHlink><a:srgbClr val="B00000"/></a:folHlink></a:clrScheme>'
    + '<a:fontScheme name="Brigadas VDM"><a:majorFont><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme>'
    + '<a:fmtScheme name="Brigadas VDM"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst>'
    + '<a:lnStyleLst><a:ln w="6350"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="12700"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst>'
    + '<a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst>'
    + '<a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme>'
    + '</a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>';

  /** Blob del .pptx (ver arriba el formato de las diapositivas). */
  async function pptx(diapositivas, { titulo = '', pie = '' } = {}) {
    const M = pulg(0.5), anchoUtil = SLIDE_W - 2 * M;
    const Y_TABLA = pulg(1.65), Y_PIE = pulg(7.08), ALTO_CAB = pulg(0.5), ALTO_FILA = pulg(0.37);
    const porHoja = Math.max(1, Math.floor((Y_PIE - pulg(0.12) - Y_TABLA - ALTO_CAB) / ALTO_FILA));
    // Las tablas largas se parten en varias diapositivas
    const hojas = [];
    for (const d of diapositivas) {
      if (d.portada || !d.tabla || d.tabla.filas.length <= porHoja) { hojas.push(d); continue; }
      for (let i = 0; i < d.tabla.filas.length; i += porHoja)
        hojas.push({ ...d, sigue: i > 0, tabla: { ...d.tabla, filas: d.tabla.filas.slice(i, i + porHoja) } });
    }
    const xmlHoja = (d, n) => {
      let id = 2, formas = '';
      if (d.portada) {
        formas += rectPpt(id++, 0, 0, SLIDE_W, SLIDE_H, '#F40000');
        formas += cuadroPpt(id++, 'Título', M, pulg(2.2), anchoUtil, pulg(1.5), [d.titulo], { tam: 40, negrita: true, color: 'FFFFFF' }, { ancla: 'b' });
        formas += cuadroPpt(id++, 'Subtítulo', M, pulg(3.85), anchoUtil, pulg(0.6), [d.subtitulo || ''], { tam: 20, negrita: true, color: 'FFFFFF' });
        formas += cuadroPpt(id++, 'Detalle', M, pulg(4.6), anchoUtil, pulg(2.2), d.lineas || [], { tam: 14, color: 'FFFFFF' });
      } else {
        formas += cuadroPpt(id++, 'Título', M, pulg(0.35), anchoUtil, pulg(0.6), [d.titulo + (d.sigue ? ' (continuación)' : '')], { tam: 26, negrita: true, color: 'F40000' }, { ancla: 'b' });
        formas += cuadroPpt(id++, 'Subtítulo', M, pulg(1.0), anchoUtil, pulg(0.55), [d.subtitulo || ''], { tam: 12, color: '4D4D4D' });
        if (d.tabla && d.tabla.filas.length) {
          const tam = d.tabla.columnas.length > 10 ? 10 : d.tabla.columnas.length > 7 ? 11 : 12;
          formas += tablaPpt(id++, M, Y_TABLA, anchoUtil, d.tabla.columnas, d.tabla.filas, ALTO_CAB, ALTO_FILA, tam);
        } else formas += cuadroPpt(id++, 'Sin datos', M, Y_TABLA, anchoUtil, pulg(0.6), [d.vacio || 'Sin datos.'], { tam: 16, negrita: true });
        formas += cuadroPpt(id++, 'Pie', M, Y_PIE, anchoUtil - pulg(1.2), pulg(0.25), [pie], { tam: 9, color: '8C8C8C' });
        formas += cuadroPpt(id++, 'Número', SLIDE_W - M - pulg(1.1), Y_PIE, pulg(1.1), pulg(0.25), [`${n} / ${hojas.length}`], { tam: 9, color: '8C8C8C' }, { alinear: 'r' });
      }
      return `${XML}<p:sld ${P_NS}><p:cSld><p:spTree>${GRUPO_VACIO}${formas}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
    };
    const REL = `${NS}/officeDocument/2006/relationships`;
    const rels = lista => `${XML}<Relationships xmlns="${NS}/package/2006/relationships">${lista.map(([id, tipo, destino]) => `<Relationship Id="${id}" Type="${tipo.startsWith('http') ? tipo : `${REL}/${tipo}`}" Target="${destino}"/>`).join('')}</Relationships>`;
    const ahora = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    const tipos = 'application/vnd.openxmlformats-officedocument.presentationml';
    const archivos = [
      ['[Content_Types].xml', `${XML}<Types xmlns="${NS}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>`
        + `<Override PartName="/ppt/presentation.xml" ContentType="${tipos}.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="${tipos}.slideMaster+xml"/>`
        + `<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="${tipos}.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>`
        + `<Override PartName="/ppt/presProps.xml" ContentType="${tipos}.presProps+xml"/><Override PartName="/ppt/viewProps.xml" ContentType="${tipos}.viewProps+xml"/><Override PartName="/ppt/tableStyles.xml" ContentType="${tipos}.tableStyles+xml"/>`
        + hojas.map((_, i) => `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="${tipos}.slide+xml"/>`).join('')
        + '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>'],
      ['_rels/.rels', rels([['rId1', 'officeDocument', 'ppt/presentation.xml'], ['rId2', `${NS}/package/2006/relationships/metadata/core-properties`, 'docProps/core.xml'], ['rId3', 'extended-properties', 'docProps/app.xml']])],
      ['docProps/core.xml', `${XML}<cp:coreProperties xmlns:cp="${NS}/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">`
        + `<dc:title>${esc(limpio(titulo))}</dc:title><dc:creator>Brigadas VDM</dc:creator><cp:lastModifiedBy>Brigadas VDM</cp:lastModifiedBy><dcterms:created xsi:type="dcterms:W3CDTF">${ahora}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${ahora}</dcterms:modified></cp:coreProperties>`],
      ['docProps/app.xml', `${XML}<Properties xmlns="${NS}/officeDocument/2006/extended-properties" xmlns:vt="${NS}/officeDocument/2006/docPropsVTypes"><Application>Brigadas VDM</Application><Slides>${hojas.length}</Slides></Properties>`],
      ['ppt/presentation.xml', `${XML}<p:presentation ${P_NS} saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>`
        + `<p:sldIdLst>${hojas.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 2}"/>`).join('')}</p:sldIdLst><p:sldSz cx="${SLIDE_W}" cy="${SLIDE_H}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`],
      ['ppt/_rels/presentation.xml.rels', rels([['rId1', 'slideMaster', 'slideMasters/slideMaster1.xml'],
        ...hojas.map((_, i) => [`rId${i + 2}`, 'slide', `slides/slide${i + 1}.xml`]),
        [`rId${hojas.length + 2}`, 'presProps', 'presProps.xml'], [`rId${hojas.length + 3}`, 'viewProps', 'viewProps.xml'],
        [`rId${hojas.length + 4}`, 'theme', 'theme/theme1.xml'], [`rId${hojas.length + 5}`, 'tableStyles', 'tableStyles.xml']])],
      ['ppt/presProps.xml', `${XML}<p:presentationPr ${P_NS}/>`],
      ['ppt/viewProps.xml', `${XML}<p:viewPr ${P_NS}><p:normalViewPr><p:restoredLeft sz="15620"/><p:restoredTop sz="94660"/></p:normalViewPr><p:gridSpacing cx="76200" cy="76200"/></p:viewPr>`],
      ['ppt/tableStyles.xml', `${XML}<a:tblStyleLst xmlns:a="${NS}/drawingml/2006/main" def="{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}"/>`],
      ['ppt/theme/theme1.xml', THEME_PPT],
      ['ppt/slideMasters/slideMaster1.xml', `${XML}<p:sldMaster ${P_NS}><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree>${GRUPO_VACIO}</p:spTree></p:cSld>`
        + '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>'
        + '<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>'
        + '<p:txStyles><p:titleStyle><a:lvl1pPr><a:defRPr sz="2800"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mj-lt"/></a:defRPr></a:lvl1pPr></p:titleStyle>'
        + '<p:bodyStyle><a:lvl1pPr><a:defRPr sz="1400"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mn-lt"/></a:defRPr></a:lvl1pPr></p:bodyStyle>'
        + '<p:otherStyle><a:lvl1pPr><a:defRPr sz="1200"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mn-lt"/></a:defRPr></a:lvl1pPr></p:otherStyle></p:txStyles></p:sldMaster>'],
      ['ppt/slideMasters/_rels/slideMaster1.xml.rels', rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId2', 'theme', '../theme/theme1.xml']])],
      ['ppt/slideLayouts/slideLayout1.xml', `${XML}<p:sldLayout ${P_NS} type="blank" preserve="1"><p:cSld name="En blanco"><p:spTree>${GRUPO_VACIO}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`],
      ['ppt/slideLayouts/_rels/slideLayout1.xml.rels', rels([['rId1', 'slideMaster', '../slideMasters/slideMaster1.xml']])],
      ...hojas.flatMap((d, i) => [[`ppt/slides/slide${i + 1}.xml`, xmlHoja(d, i + 1)],
                                  [`ppt/slides/_rels/slide${i + 1}.xml.rels`, rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml']])]]),
    ];
    return zip(archivos.map(([nombre, datos]) => ({ nombre, datos })), `${tipos}.presentation`);
  }

  // ── Descarga ──────────────────────────────────────────────────────────
  /** Descarga el blob con un nombre sin acentos ni caracteres raros. */
  function descargar(blob, nombre) {
    const nombreLimpio = String(nombre).normalize('NFKD').replace(/[̀-ͯ]/g, '')
      .replace(/[^\w.-]+/g, '_').replace(/_+/g, '_').slice(0, 140) || 'archivo';
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nombreLimpio;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  return { NIVELES, zip, xlsx, libro, pptx, kmlPoligonos, kmz, kmzCarpetas, descargar };
})();
