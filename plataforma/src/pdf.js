// Genera el PDF de la ficha con pdfmake, tipografía Manrope y la marca Global Funding.
import pdfMake from 'pdfmake/build/pdfmake.js';
import { SECCIONES, visible, calcularPerfil, nombreCompleto } from './schema.js';
import { etiqueta } from './catalogos.js';
import logoNegativo from './assets/logo-negativo.svg?raw';
import fRegular from './assets/fonts/Manrope-Regular.ttf?url';
import fSemi from './assets/fonts/Manrope-SemiBold.ttf?url';
import fBold from './assets/fonts/Manrope-Bold.ttf?url';

const C = {
  azul: '#0F2D48', azul2: '#34658E', gris: '#4D4B4B', grisMedio: '#7A8594',
  grisClaro: '#C5CDD6', fondo: '#F4F6F8', fondo2: '#EEF2F6', linea: '#DDE3EA',
};

let fuentesListas;
async function cargarFuentes() {
  if (fuentesListas) return fuentesListas;
  fuentesListas = (async () => {
    const b64 = async (url) => {
      const buf = new Uint8Array(await (await fetch(url)).arrayBuffer());
      let s = '';
      for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
      return btoa(s);
    };
    const [r, s, b] = await Promise.all([b64(fRegular), b64(fSemi), b64(fBold)]);
    pdfMake.vfs = { 'Manrope-Regular.ttf': r, 'Manrope-SemiBold.ttf': s, 'Manrope-Bold.ttf': b };
    pdfMake.fonts = {
      Manrope: { normal: 'Manrope-Regular.ttf', bold: 'Manrope-Bold.ttf', italics: 'Manrope-Regular.ttf', bolditalics: 'Manrope-Bold.ttf' },
      ManropeSemi: { normal: 'Manrope-SemiBold.ttf', bold: 'Manrope-Bold.ttf', italics: 'Manrope-SemiBold.ttf', bolditalics: 'Manrope-Bold.ttf' },
    };
  })();
  return fuentesListas;
}

const fmtFecha = (v) => {
  if (!v) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(v);
};
const fmtNum = (v) => (v === '' || v == null ? '' : Number(v).toLocaleString('es-PE', { maximumFractionDigits: 2 }));

function valorTexto(c, v, d) {
  if (c.type === 'computed') { const p = calcularPerfil(d); return p ? p.texto : ''; }
  if (v == null || v === '') return '';
  switch (c.type) {
    case 'select': case 'radio': return etiqueta(c.options, v);
    case 'checks': return (v || []).map((x) => etiqueta(c.options, x)).join(', ');
    case 'date': return fmtFecha(v);
    case 'number': return fmtNum(v);
    default: return String(v);
  }
}

function celda(c, v, d) {
  const texto = valorTexto(c, v, d);
  return {
    table: {
      widths: ['*'],
      body: [[{
        stack: [
          { text: c.label.toUpperCase(), fontSize: 6, color: C.grisMedio, characterSpacing: 0.4, margin: [0, 0, 0, 1.5] },
          { text: texto || '—', fontSize: 8.5, color: texto ? '#1B2430' : C.grisClaro, font: 'ManropeSemi' },
        ],
        fillColor: C.fondo, margin: [5, 3.5, 5, 3.5],
      }]],
    },
    layout: 'noBorders',
  };
}

function filas(campos, d, obj, fila) {
  const out = [];
  let actual = [], suma = 0;
  const cerrar = () => {
    if (!actual.length) return;
    out.push({
      columns: actual.map(({ c, w }) => ({ width: `${(w / 12) * 100}%`, ...c })),
      columnGap: 5, margin: [0, 0, 0, 5],
    });
    actual = []; suma = 0;
  };
  for (const c of campos) {
    if (!visible(c, d, fila)) continue;
    if (c.type === 'note') continue;
    if (c.type === 'repeater') { cerrar(); out.push(tabla(c, obj[c.id] || [], d)); continue; }
    if (c.type === 'checkbox') { cerrar(); out.push(declaracion(c, obj[c.id])); continue; }
    const w = c.w || 12;
    if (suma + w > 12) cerrar();
    actual.push({ c: celda(c, obj[c.id], d), w });
    suma += w;
  }
  cerrar();
  return out;
}

function tabla(c, filasDatos, d) {
  const cols = c.campos.filter((sc) => sc.type !== 'note');
  const cab = cols.map((sc) => ({ text: sc.label, fontSize: 6.5, bold: true, color: '#FFFFFF', fillColor: C.azul, margin: [3, 3, 3, 3] }));
  const cuerpo = filasDatos.length
    ? filasDatos.map((f, i) => cols.map((sc) => ({
      text: visible(sc, d, f) ? valorTexto(sc, f[sc.id], d) || '—' : '—', fontSize: 8, margin: [3, 3, 3, 3],
      fillColor: i % 2 ? C.fondo2 : C.fondo,
    })))
    : [[{ text: 'Sin registros', colSpan: cols.length, fontSize: 8, color: C.grisMedio, margin: [3, 3, 3, 3], fillColor: C.fondo }, ...cols.slice(1).map(() => ({}))]];
  return {
    stack: [
      { text: c.label.toUpperCase(), fontSize: 6, color: C.grisMedio, characterSpacing: 0.4, margin: [0, 2, 0, 2] },
      { table: { headerRows: 1, widths: cols.map((sc) => `${((sc.w || 3) / cols.reduce((a, x) => a + (x.w || 3), 0)) * 100}%`), body: [cab, ...cuerpo] }, layout: 'noBorders' },
    ],
    margin: [0, 0, 0, 6],
  };
}

function declaracion(c, marcado) {
  return {
    columns: [
      {
        width: 12,
        canvas: [
          { type: 'rect', x: 0, y: 1, w: 8, h: 8, r: 1, lineWidth: 0.8, lineColor: C.azul, color: marcado ? C.azul : '#FFFFFF' },
          ...(marcado ? [{ type: 'polyline', lineWidth: 1.2, lineColor: '#FFFFFF', points: [{ x: 1.8, y: 5 }, { x: 3.6, y: 7 }, { x: 6.4, y: 3 }] }] : []),
        ],
      },
      { width: '*', text: c.label, fontSize: 7.5, color: C.gris, lineHeight: 1.15 },
    ],
    columnGap: 4, margin: [0, 0, 0, 5],
  };
}

function encabezadoSeccion(n, titulo) {
  return {
    stack: [
      {
        columns: [
          ...(n == null ? [] : [{ width: 18, text: String(n).padStart(2, '0'), fontSize: 8, bold: true, color: C.azul2, margin: [0, 1.5, 0, 0] }]),
          { width: '*', text: titulo.toUpperCase(), fontSize: 9, bold: true, color: C.azul, characterSpacing: 0.8 },
        ],
      },
      { canvas: [{ type: 'line', x1: 0, y1: 3, x2: 523, y2: 3, lineWidth: 0.8, lineColor: C.azul2 }], margin: [0, 0, 0, 6] },
    ],
    margin: [0, 8, 0, 0],
  };
}

function firmas(d) {
  const linea = (titulo, nombre) => ({
    stack: [
      { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 150, y2: 0, lineWidth: 0.7, lineColor: C.gris }], margin: [0, 42, 0, 3] },
      { text: titulo, fontSize: 7.5, bold: true, color: C.azul },
      { text: nombre || ' ', fontSize: 7, color: C.gris },
    ],
  });
  const cols = [linea('Firma del titular', nombreCompleto(d))];
  if (d.tipo_titularidad === 'apoderado') cols.push(linea('Firma del apoderado', d.apoderado_nombre));
  cols.push(linea('Ejecutivo Global Funding', d.ejecutivo));
  return {
    unbreakable: true,
    stack: [
      encabezadoSeccion(null, 'Firmas'),
      { columns: cols, columnGap: 20 },
      {
        text: `Firmado en ${d.lugar_firma || '__________'}, el ${fmtFecha(d.fecha_firma) || '___/___/______'}.`,
        fontSize: 7.5, color: C.gris, margin: [0, 12, 0, 0],
      },
    ],
  };
}

export async function construirDefinicion(d, { id, interno = false, estado } = {}) {
  await cargarFuentes();
  const contenido = [];
  let n = 0;
  for (const s of SECCIONES) {
    if (s.interno && !interno) continue;
    if (!visible(s, d)) continue;
    n++;
    contenido.push(encabezadoSeccion(n, s.titulo));
    if (s.intro) contenido.push({ text: s.intro, fontSize: 7, color: C.grisMedio, margin: [0, -2, 0, 5], lineHeight: 1.15 });
    contenido.push(...filas(s.campos, d, d, null));
  }
  contenido.push(firmas(d));
  contenido.push({
    text: 'Documentos a adjuntar: copia del documento de identidad vigente del titular (y del apoderado y cónyuge, de corresponder); vigencia de poder con antigüedad no mayor a 3 meses si actúa mediante apoderado; formulario IRS W-9 o W-8BEN si corresponde; constancia de las cuentas bancarias declaradas.',
    fontSize: 6.5, color: C.grisMedio, margin: [0, 14, 0, 0], lineHeight: 1.15,
  });

  const folio = id ? String(id).slice(0, 8).toUpperCase() : 'BORRADOR';
  const generado = new Date().toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' });

  return {
    pageSize: 'A4',
    pageMargins: [36, 92, 36, 46],
    defaultStyle: { font: 'Manrope', fontSize: 8.5, color: '#1B2430' },
    info: { title: `Ficha de registro – ${nombreCompleto(d) || 'cliente'}`, author: 'Global Funding', subject: 'Ficha de registro de cliente – Persona natural' },
    background: () => ({
      canvas: [{ type: 'rect', x: 0, y: 0, w: 595.28, h: 70, linearGradient: [C.azul, C.azul2] }],
    }),
    header: () => ({
      margin: [36, 18, 36, 0],
      columns: [
        { width: 112, svg: logoNegativo, fit: [112, 34] },
        {
          width: '*', alignment: 'right',
          stack: [
            { text: 'FICHA DE REGISTRO DE CLIENTE', fontSize: 11, bold: true, color: '#FFFFFF', characterSpacing: 1 },
            { text: 'PERSONA NATURAL', fontSize: 7.5, color: C.grisClaro, characterSpacing: 1.5, margin: [0, 2, 0, 0] },
            { text: `Folio ${folio}${d.codigo_cliente ? `  ·  Cliente ${d.codigo_cliente}` : ''}${estado ? `  ·  ${estado}` : ''}`, fontSize: 7, color: C.grisClaro, margin: [0, 3, 0, 0] },
          ],
        },
      ],
    }),
    footer: (pag, total) => ({
      margin: [36, 14, 36, 0],
      columns: [
        { text: `Global Funding · Lima, Perú · Generado el ${generado}`, fontSize: 6.5, color: C.grisMedio },
        { text: `Página ${pag} de ${total}`, alignment: 'right', fontSize: 6.5, color: C.grisMedio },
      ],
    }),
    content: [
      {
        columns: [
          { width: '*', stack: [
            { text: 'TITULAR', fontSize: 6.5, color: C.azul2, bold: true, characterSpacing: 1 },
            { text: nombreCompleto(d) || '—', fontSize: 14, bold: true, color: C.azul, margin: [0, 1, 0, 0] },
          ] },
          { width: 'auto', alignment: 'right', stack: [
            { text: 'DOCUMENTO', fontSize: 6.5, color: C.azul2, bold: true, characterSpacing: 1 },
            { text: [d.tipo_documento, d.numero_documento].filter(Boolean).join(' ') || '—', fontSize: 11, bold: true, color: C.gris, margin: [0, 2, 0, 0] },
          ] },
        ],
        margin: [0, 0, 0, 4],
      },
      ...contenido,
    ],
  };
}

function nombreArchivo(d) {
  const base = (nombreCompleto(d) || 'cliente').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '_');
  return `GF_Ficha_Registro_${base}.pdf`;
}

export async function descargarPDF(d, opts) {
  const def = await construirDefinicion(d, opts);
  pdfMake.createPdf(def).download(nombreArchivo(d));
}

export async function pdfBlob(d, opts) {
  const def = await construirDefinicion(d, opts);
  return new Promise((res) => pdfMake.createPdf(def).getBlob(res));
}
