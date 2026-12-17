// Genera el PDF de la ficha con pdfmake, tipografía Manrope y la marca Global Funding.
import pdfMake from 'pdfmake/build/pdfmake.js';
import { seccionesDe, visible, nombreCompleto, PEP_CATEGORIAS, tieneOtraResidencia } from './schema.js';
import { etiqueta, PAISES, TIPOS_DOC, gentilicio } from './catalogos.js';
import { PRODUCTOS, PLAZOS, SIMBOLOS, TIPOS_INVERSIONISTA, irTxt, AVISO_SIMULACION } from './simulador.js';
import logoNegativo from './assets/logo-negativo.svg?raw';
import fRegular from './assets/fonts/Manrope-Regular.ttf?url';
import fSemi from './assets/fonts/Manrope-SemiBold.ttf?url';
import fBold from './assets/fonts/Manrope-Bold.ttf?url';

// Cómo aceptó un titular: con código por correo o, mientras el código está apagado, con el botón
// "Confirmar" desde su usuario en la plataforma (constancia.metodo = 'confirmacion_plataforma').
function comoAcepto(constancia, email, fecha) {
  const cuando = fmtFechaHora(fecha);
  if (constancia?.metodo === 'confirmacion_plataforma') return `Confirmó desde su usuario en la plataforma (${email || 'su correo'}) el ${cuando}`;
  return `Aceptó con código enviado a ${email || 'su correo'} el ${cuando}`;
}
const NOTA_ACEPTACION = 'Cada aceptación se registró cuando el titular la confirmó desde su usuario en la plataforma (o con el código de verificación enviado a su correo electrónico registrado, cuando se indica), como manifestación de voluntad expresa por medio electrónico. No requiere firma manuscrita ni nueva firma de la ficha.';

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
  if (c.type === 'computed') return (c.calc && c.calc(d)) || '';
  if ((v == null || v === '') && c.porDefecto) v = c.porDefecto(d);
  if (v == null || v === '') return '';
  switch (c.type) {
    case 'select': case 'radio': return etiqueta(typeof c.options === 'function' ? c.options(d) : c.options, v) || String(v);
    case 'checks': return (v || []).map((x) => etiqueta(c.options, x)).join(', ');
    case 'date': return fmtFecha(v);
    case 'number': return fmtNum(v);
    case 'file': return v && v.nombre ? `Adjunto: ${v.nombre}` : '';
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
    if (c.type === 'note' || c.type === 'info') continue;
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

export async function construirDefinicion(d, { id, folio: folioFicha, interno = false, estado } = {}) {
  await cargarFuentes();
  const contenido = [];
  let n = 0;
  for (const s of seccionesDe('cliente')) {
    if (s.interno && !interno) continue;
    if (!visible(s, d)) continue;
    n++;
    contenido.push(encabezadoSeccion(n, s.titulo));
    if (s.intro) contenido.push({ text: typeof s.intro === 'function' ? s.intro(d) : s.intro, fontSize: 7, color: C.grisMedio, margin: [0, -2, 0, 5], lineHeight: 1.15 });
    contenido.push(...filas(s.campos, d, d, null));
  }
  contenido.push(firmas(d));
  contenido.push({
    text: 'Documentos a adjuntar: copia del documento de identidad vigente del titular (y del apoderado y cónyuge, de corresponder); vigencia de poder con antigüedad no mayor a 3 meses si actúa mediante apoderado; formulario IRS W-9 o W-8BEN si corresponde; constancia de las cuentas bancarias declaradas.',
    fontSize: 6.5, color: C.grisMedio, margin: [0, 14, 0, 0], lineHeight: 1.15,
  });
  contenido.push(...anexos(d));

  const folio = folioFicha || (id ? 'POR ASIGNAR' : 'BORRADOR');
  return marcoDoc({
    titulo: 'FICHA DE REGISTRO DE CLIENTE', sub: 'PERSONA NATURAL',
    linea: `Folio ${folio}${d.codigo_cliente ? `  ·  Cliente ${d.codigo_cliente}` : ''}${estado ? `  ·  ${estado}` : ''}`,
    nombre: nombreCompleto(d), doc: [d.tipo_documento, d.numero_documento].filter(Boolean).join(' '),
    info: { title: `Ficha de registro – ${nombreCompleto(d) || 'cliente'}`, subject: 'Ficha de registro de cliente – Persona natural' },
    contenido,
  });
}

// Página con la marca: banda azul con logo, título a la derecha, titular arriba y pie con páginas.
function marcoDoc({ titulo, sub, linea, nombre, doc, info, contenido, etiquetaNombre = 'TITULAR', etiquetaDoc = 'DOCUMENTO', sinDoc = false, sinNombre = false }) {
  const generado = new Date().toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' });
  return {
    pageSize: 'A4',
    pageMargins: [36, 92, 36, 46],
    defaultStyle: { font: 'Manrope', fontSize: 8.5, color: '#1B2430' },
    info: { author: 'Global Funding', ...info },
    background: () => ({
      canvas: [{ type: 'rect', x: 0, y: 0, w: 595.28, h: 70, linearGradient: [C.azul, C.azul2] }],
    }),
    header: () => ({
      margin: [36, 18, 36, 0],
      columns: [
        { width: 112, svg: logoNegativo, fit: [112, 34] },
        {
          width: '*', alignment: 'right',
          // Solo con título (sin subtítulo ni línea), se centra verticalmente con el logo.
          stack: sub || linea ? [
            { text: titulo, fontSize: 11, bold: true, color: '#FFFFFF', characterSpacing: 1 },
            { text: sub, fontSize: 7.5, color: C.grisClaro, characterSpacing: 1.5, margin: [0, 2, 0, 0] },
            { text: linea, fontSize: 7, color: C.grisClaro, margin: [0, 3, 0, 0] },
          ] : [{ text: titulo, fontSize: 11, bold: true, color: '#FFFFFF', characterSpacing: 1, margin: [0, 9.5, 0, 0] }],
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
      ...(sinNombre ? [] : [
      {
        columns: [
          { width: '*', stack: [
            { text: etiquetaNombre, fontSize: 6.5, color: C.azul2, bold: true, characterSpacing: 1 },
            { text: nombre || '—', fontSize: 14, bold: true, color: C.azul, margin: [0, 1, 0, 0] },
          ] },
          ...(sinDoc ? [] : [{ width: 'auto', alignment: 'right', stack: [
            { text: etiquetaDoc, fontSize: 6.5, color: C.azul2, bold: true, characterSpacing: 1 },
            { text: doc || '—', fontSize: 11, bold: true, color: C.gris, margin: [0, 2, 0, 0] },
          ] }]),
        ],
        margin: [0, 0, 0, 4],
      },
      ]),
      ...contenido,
    ],
  };
}

// ---------------- Anexo de apertura de cuenta ----------------
// La cuenta se agrega como anexo a la ficha de cada titular; se acepta con un código al correo, sin nueva firma.
const fmtFechaHora = (v) => (v ? new Date(v).toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'medium' }) : '');
export async function construirAnexoCuenta(c, { interno = false } = {}) {
  await cargarFuentes();
  const d = c.datos || {};
  const num = c.codigo || 'CÓDIGO PENDIENTE';
  const titular = c.titulares.find((t) => t.rol === 'titular') || c.titulares[0] || {};
  const contenido = [{
    text: c.inicial
      ? 'Inversión individual registrada con la ficha de registro de cliente del titular. Sus datos forman parte de dicha ficha y se aceptan con la firma de la ficha.'
      : 'Anexo a la ficha de registro de cliente de cada titular. Se incorpora conforme a la autorización otorgada en dicha ficha y se acepta mediante la confirmación electrónica de cada titular desde su usuario en la plataforma.',
    fontSize: 7.5, color: C.grisMedio, margin: [0, 2, 0, 8], lineHeight: 1.2,
  }];
  let n = 0;
  for (const s of seccionesDe('cuenta')) {
    if (s.id === 'aceptacion' || !visible(s, d)) continue;
    const campos = s.campos.filter((x) => visible(x, d));
    if (!campos.some((x) => x.type !== 'note' && x.type !== 'info')) continue;
    n++;
    contenido.push(encabezadoSeccion(n, s.titulo));
    contenido.push(...filas(s.campos, d, d, null));
  }
  n++;
  contenido.push(encabezadoSeccion(n, 'Titulares y aceptación'));
  contenido.push(tablaSimple(
    ['Titular', 'Documento', 'Rol', '%', 'Aceptación'],
    c.titulares.map((t) => [
      t.nombre, `${t.tipo_documento} ${t.numero_documento}`, t.rol === 'titular' ? 'Titular' : 'Cotitular',
      c.tipo === 'mancomunada' ? (t.porcentaje != null ? `${t.porcentaje} %` : '') : '100 %',
      t.constancia?.metodo === 'ficha_cliente' ? 'Registrada con su ficha de registro de cliente (firma de la ficha)' : t.aceptado_at ? comoAcepto(t.constancia, t.constancia?.email || t.email, t.aceptado_at) : 'Pendiente',
    ]),
  ));
  if (!c.inicial) contenido.push({
    text: NOTA_ACEPTACION,
    fontSize: 7, color: C.grisMedio, margin: [0, 2, 0, 0], lineHeight: 1.2,
  });
  const estados = { pendiente_cotitulares: 'Pendiente de cotitulares', por_revisar: 'En revisión', activa: 'Activa', observada: 'Observada', anulada: 'Anulada' };
  return marcoDoc({
    titulo: `ANEXO · INVERSIÓN ${num}`, sub: c.tipo === 'mancomunada' ? `INVERSIÓN MANCOMUNADA ${c.forma ? `(${c.forma})` : ''}` : 'INVERSIÓN INDIVIDUAL',
    linea: `Abierta el ${fmtFechaHora(c.created_at)}${interno ? `  ·  ${estados[c.estado] || c.estado}` : ''}`,
    nombre: c.titulares.map((t) => t.nombre).filter(Boolean).join(' · '), etiquetaNombre: c.titulares.length > 1 ? 'TITULARES' : 'TITULAR',
    doc: `${titular.tipo_documento || ''} ${titular.numero_documento || ''}`.trim(),
    info: { title: `Anexo inversión ${num}`, subject: 'Anexo de registro de inversión' },
    contenido,
  });
}

export async function descargarAnexoCuenta(c, opts) {
  const def = await construirAnexoCuenta(c, opts);
  pdfMake.createPdf(def).download(`GF_Anexo_Inversion_${c.codigo || 'pendiente'}.pdf`);
}

// ---------------- Anexo de actualización de datos ----------------
export async function construirAnexoActualizacion(a, { interno = false } = {}) {
  await cargarFuentes();
  const f = a.ficha || {};
  const d = a.datos_nuevos || {};
  const contenido = [
    {
      text: 'Anexo a la ficha de registro de cliente. El cliente actualizó los datos indicados desde la plataforma del inversionista, conforme a la autorización otorgada en dicha ficha, y confirmó la actualización desde su usuario en la plataforma. Los demás datos de la ficha se mantienen sin cambios.',
      fontSize: 7.5, color: C.grisMedio, margin: [0, 2, 0, 8], lineHeight: 1.2,
    },
    encabezadoSeccion(1, 'Datos actualizados'),
    {
      table: {
        headerRows: 1, widths: ['28%', '36%', '36%'],
        body: [
          ['Dato', 'Antes', 'Ahora'].map((t) => ({ text: t, fontSize: 6.5, bold: true, color: '#FFFFFF', fillColor: C.azul, margin: [3, 3, 3, 3] })),
          ...(a.cambios || []).map((c, i) => [c.label, c.antes || '—', c.despues || '—'].map((v, j) => ({
            text: v, fontSize: j ? 8 : 7.5, bold: j === 0, color: j === 1 ? C.grisMedio : '#1B2430', margin: [3, 3, 3, 3], fillColor: i % 2 ? C.fondo2 : C.fondo,
          }))),
        ],
      },
      layout: 'noBorders', margin: [0, 0, 0, 8],
    },
    encabezadoSeccion(2, 'Confirmación'),
    {
      text: `${comoAcepto(a.constancia, a.constancia?.email || f.email, a.constancia?.aceptado_at || a.created_at).replace('Aceptó', 'Confirmado').replace('Confirmó', 'Confirmado')}, como manifestación de voluntad expresa por medio electrónico. No requiere firma manuscrita ni nueva firma de la ficha.`,
      fontSize: 8, color: C.gris, lineHeight: 1.25,
    },
  ];
  const estados = { por_revisar: 'Por revisar', revisada: 'Revisada', observada: 'Observada' };
  return marcoDoc({
    titulo: 'ANEXO · ACTUALIZACIÓN DE DATOS', sub: 'FICHA DE REGISTRO DE CLIENTE',
    linea: `Actualizado el ${fmtFechaHora(a.created_at)}${interno && a.estado ? `  ·  ${estados[a.estado] || a.estado}` : ''}`,
    nombre: f.nombre_completo || nombreCompleto(d), doc: `${f.tipo_documento || d.tipo_documento || ''} ${f.numero_documento || d.numero_documento || ''}`.trim(),
    info: { title: 'Anexo de actualización de datos', subject: 'Actualización de datos del cliente' },
    contenido,
  });
}

// Anexo de un cambio en los datos de una mancomunada: antes / después y la aceptación de cada titular.
export async function construirAnexoCambioCuenta(cb, { interno = false } = {}) {
  await cargarFuentes();
  const c = cb.cuenta || { titulares: [] };
  const estados = { pendiente: 'Pendiente de aceptación', aplicado: 'Aplicado', rechazado: 'Sin efecto' };
  const contenido = [
    {
      text: 'Anexo a la ficha de registro de cliente de cada titular. Los titulares modificaron los datos indicados de esta inversión mancomunada desde la plataforma del inversionista, conforme a la autorización otorgada en dichas fichas. El cambio se aplica cuando todos los titulares lo aceptan desde su usuario en la plataforma. Los demás datos de la inversión se mantienen sin cambios.',
      fontSize: 7.5, color: C.grisMedio, margin: [0, 2, 0, 8], lineHeight: 1.2,
    },
    encabezadoSeccion(1, 'Datos modificados'),
    {
      table: {
        headerRows: 1, widths: ['28%', '36%', '36%'],
        body: [
          ['Dato', 'Antes', 'Ahora'].map((t) => ({ text: t, fontSize: 6.5, bold: true, color: '#FFFFFF', fillColor: C.azul, margin: [3, 3, 3, 3] })),
          ...(cb.cambios || []).map((x, i) => [x.label, x.antes || '—', x.despues || '—'].map((v, j) => ({
            text: v, fontSize: j ? 8 : 7.5, bold: j === 0, color: j === 1 ? C.grisMedio : '#1B2430', margin: [3, 3, 3, 3], fillColor: i % 2 ? C.fondo2 : C.fondo,
          }))),
        ],
      },
      layout: 'noBorders', margin: [0, 0, 0, 8],
    },
    encabezadoSeccion(2, 'Aceptación de los titulares'),
    tablaSimple(['Titular', 'Documento', 'Aceptación'], c.titulares.map((t) => {
      const a = (cb.aceptaciones || []).find((x) => x.user_id && x.user_id === t.user_id);
      return [t.nombre, `${t.tipo_documento} ${t.numero_documento}`,
        a ? comoAcepto(a, a.email || t.email, a.aceptado_at) : cb.estado === 'rechazado' ? '—' : 'Pendiente'];
    })),
    {
      text: cb.estado === 'rechazado'
        ? `El cambio quedó sin efecto el ${fmtFechaHora(cb.rechazado_at)}${cb.rechazado_por_nombre ? `, a pedido de ${cb.rechazado_por_nombre}` : ''}. La inversión mantiene sus datos anteriores.`
        : NOTA_ACEPTACION,
      fontSize: 7, color: C.grisMedio, margin: [0, 2, 0, 0], lineHeight: 1.2,
    },
  ];
  const titular = c.titulares.find((t) => t.rol === 'titular') || c.titulares[0] || {};
  return marcoDoc({
    titulo: `ANEXO · CAMBIO EN INVERSIÓN ${c.codigo || ''}`.trim(), sub: `INVERSIÓN MANCOMUNADA ${c.forma ? `(${c.forma})` : ''}`,
    linea: `Propuesto el ${fmtFechaHora(cb.created_at)}  ·  ${estados[cb.estado] || cb.estado}${cb.aplicado_at ? `  ·  Aplicado el ${fmtFechaHora(cb.aplicado_at)}` : ''}`,
    nombre: c.titulares.map((t) => t.nombre).filter(Boolean).join(' · '), etiquetaNombre: c.titulares.length > 1 ? 'TITULARES' : 'TITULAR',
    doc: `${titular.tipo_documento || ''} ${titular.numero_documento || ''}`.trim(),
    info: { title: `Anexo cambio inversión ${c.codigo || ''}`, subject: 'Cambio de datos de inversión mancomunada' },
    contenido,
  });
}

export async function descargarAnexoCambioCuenta(cb, opts) {
  const def = await construirAnexoCambioCuenta(cb, opts);
  pdfMake.createPdf(def).download(`GF_Anexo_Cambio_${cb.cuenta?.codigo || 'inversion'}_${String(cb.created_at || '').slice(0, 10)}.pdf`);
}

export async function descargarAnexoActualizacion(a, opts) {
  const def = await construirAnexoActualizacion(a, opts);
  pdfMake.createPdf(def).download(`GF_Anexo_Actualizacion_${String(a.created_at || '').slice(0, 10)}.pdf`);
}

function nombreArchivo(d) {
  const base = (nombreCompleto(d) || 'cliente').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '_');
  return `GF_Ficha_Registro_${base}.pdf`;
}

export async function descargarPDF(d, opts) {
  const def = await construirDefinicion(d, opts);
  pdfMake.createPdf(def).download(opts?.sufijo ? nombreArchivo(d).replace(/\.pdf$/, `_${opts.sufijo}.pdf`) : nombreArchivo(d));
}

export async function pdfBlob(d, opts) {
  const def = await construirDefinicion(d, opts);
  return new Promise((res) => pdfMake.createPdf(def).getBlob(res));
}

// ---------------- Anexos ----------------
const P = (text, extra = {}) => ({ text, fontSize: 8, color: '#1B2430', lineHeight: 1.3, alignment: 'justify', margin: [0, 0, 0, 7], ...extra });
const pais = (c) => etiqueta(PAISES, c) || '—';
const docTxt = (t, n, otro) => `${t === 'OTRO' ? otro || 'Otro' : etiqueta(TIPOS_DOC, t) || '—'} N° ${n || '—'}`;
const siNo = (v) => (v === 'si' ? 'Sí' : v === 'no' ? 'No' : '—');
const dato = (label, valor, w = 6) => ({ label, valor, w });

function cuadro(items) {
  const filasOut = [];
  let fila = [], suma = 0;
  const cerrar = () => { if (fila.length) filasOut.push({ columns: fila.map(({ el, w }) => ({ width: `${(w / 12) * 100}%`, ...el })), columnGap: 5, margin: [0, 0, 0, 5] }); fila = []; suma = 0; };
  for (const it of items) {
    if (suma + it.w > 12) cerrar();
    fila.push({ el: celda({ label: it.label, type: 'text' }, it.valor, {}), w: it.w });
    suma += it.w;
  }
  cerrar();
  return filasOut;
}

function tablaSimple(cab, filasDatos, vacio = 'Sin registros') {
  const head = cab.map((t) => ({ text: t, fontSize: 6.5, bold: true, color: '#FFFFFF', fillColor: C.azul, margin: [3, 3, 3, 3] }));
  const body = filasDatos.length
    ? filasDatos.map((f, i) => f.map((v) => ({ text: v || '—', fontSize: 8, margin: [3, 3, 3, 3], fillColor: i % 2 ? C.fondo2 : C.fondo })))
    : [[{ text: vacio, colSpan: cab.length, fontSize: 8, color: C.grisMedio, margin: [3, 3, 3, 3], fillColor: C.fondo }, ...cab.slice(1).map(() => ({}))]];
  return { table: { headerRows: 1, widths: cab.map(() => '*'), body: [head, ...body] }, layout: 'noBorders', margin: [0, 0, 0, 8] };
}

function tituloAnexo(num, titulo, sub) {
  return {
    pageBreak: 'before',
    stack: [
      { text: `ANEXO ${num}`, fontSize: 7.5, bold: true, color: C.azul2, characterSpacing: 1.5 },
      { text: titulo, fontSize: 13, bold: true, color: C.azul, margin: [0, 2, 0, 0] },
      sub ? { text: sub, fontSize: 7.5, color: C.grisMedio, margin: [0, 2, 0, 0] } : null,
      { canvas: [{ type: 'line', x1: 0, y1: 6, x2: 523, y2: 6, lineWidth: 0.8, lineColor: C.azul2 }], margin: [0, 0, 0, 12] },
    ].filter(Boolean),
  };
}

function firmaAnexo(d) {
  const linea = (titulo, nombre) => ({
    stack: [
      { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 170, y2: 0, lineWidth: 0.7, lineColor: C.gris }], margin: [0, 40, 0, 3] },
      { text: titulo, fontSize: 7.5, bold: true, color: C.azul },
      { text: nombre || ' ', fontSize: 7, color: C.gris },
    ],
  });
  const cols = [linea('Firma del titular', nombreCompleto(d))];
  if (d.tipo_titularidad === 'apoderado') cols.push(linea('Firma del apoderado', d.apoderado_nombre));
  return {
    unbreakable: true,
    stack: [
      { text: `${d.lugar_firma || 'Lima'}, ${fmtFecha(d.fecha_firma) || '___/___/______'}`, fontSize: 8, color: C.gris, margin: [0, 10, 0, 0] },
      { columns: cols, columnGap: 30 },
    ],
  };
}

function domicilio(d) {
  return d.pais_residencia === 'PE'
    ? [d.direccion, d.distrito, d.provincia, d.departamento].filter(Boolean).join(', ')
    : [d.direccion_extranjero || d.direccion, d.ciudad_extranjero, d.region_extranjero, pais(d.pais_residencia)].filter(Boolean).join(', ');
}

function anexos(d) {
  const nombre = nombreCompleto(d) || '______________________';
  const out = [];

  // Anexo 1: origen y destino lícito de fondos
  const fuentes = (d.fuentes_fondos || []).map((f) => (f === 'Otros' && d.fuentes_fondos_otros ? `Otros (${d.fuentes_fondos_otros})` : f)).join(', ');
  out.push(
    tituloAnexo(1, 'Declaración jurada de origen y destino lícito de fondos'),
    P(`Yo, ${nombre}, de nacionalidad ${gentilicio(d.nacionalidad, { fem: true }).toLowerCase() || '—'}, identificado(a) con ${docTxt(d.tipo_documento, d.numero_documento, d.tipo_documento_otro)}, con domicilio en ${domicilio(d) || '—'}, declaro bajo juramento lo siguiente:`),
    P(`1. Los fondos, valores y demás recursos que destino a mis inversiones con Global Funding provienen de actividades lícitas, principalmente de: ${fuentes || '—'}.`),
    P('2. Dichos recursos no provienen ni serán destinados a actividades vinculadas con el lavado de activos, el financiamiento del terrorismo, el tráfico ilícito de drogas, la corrupción, la minería ilegal, la evasión tributaria ni ningún otro delito previsto en la legislación peruana.'),
    P('3. No permitiré que terceros utilicen mi nombre o mis cuentas para canalizar recursos de origen ilícito, y las ganancias que obtenga no serán destinadas a financiar actividades ilícitas.'),
    P('4. Conozco la Ley N° 27693, que crea la Unidad de Inteligencia Financiera del Perú, su Reglamento (D.S. N° 020-2017-JUS), el D. Leg. N° 1106 y demás normas sobre prevención del lavado de activos y del financiamiento del terrorismo, y autorizo a Global Funding a verificar la información declarada y a solicitarme documentación que sustente el origen de mis fondos.'),
    P('5. La información que he proporcionado sobre mí, mis actividades y el origen de mis fondos es exacta y verdadera. Me comprometo a comunicar cualquier cambio dentro de los quince (15) días hábiles siguientes mediante una nueva declaración jurada.'),
    firmaAnexo(d),
  );

  // Anexo 2: PEP
  const esPep = d.es_pep === 'si';
  out.push(
    tituloAnexo(2, 'Persona expuesta políticamente (PEP)', 'Declaración del cliente y, de corresponder, datos del PEP y de sus vínculos.'),
    ...cuadro([
      dato('¿Es usted PEP?', siNo(d.es_pep), 4),
      dato('¿Su cónyuge o conviviente es PEP?', siNo(d.conyuge_es_pep), 4),
      dato('¿Algún pariente hasta 2° grado es PEP?', siNo(d.familiar_es_pep), 4),
    ]),
  );
  if (esPep) {
    out.push(
      { text: '1. DATOS DEL PEP', fontSize: 7.5, bold: true, color: C.azul, margin: [0, 6, 0, 5] },
      ...cuadro([
        dato('Nombre y apellidos', nombreCompleto(d), 8),
        dato('Documento', docTxt(d.tipo_documento, d.numero_documento, d.tipo_documento_otro), 4),
        dato('Cargo público', d.pep_cargo, 6),
        dato('Entidad', d.pep_entidad, 6),
        dato('País donde ejerce la función', pais(d.pep_pais), 4),
        dato('Fecha de inicio', fmtFecha(d.pep_fecha_inicio), 4),
        dato('Fecha de cese', fmtFecha(d.pep_fecha_cese), 4),
        dato('¿Administra recursos públicos?', siNo(d.pep_administra_recursos), 12),
      ]),
      { text: '2. FAMILIARES DEL PEP (1er Y 2do GRADO, INCLUYE LOS DEL CÓNYUGE)', fontSize: 7.5, bold: true, color: C.azul, margin: [0, 6, 0, 5] },
      tablaSimple(['Parentesco', 'Nombre completo'], (d.pep_familiares || []).map((f) => [f.parentesco, f.nombre])),
      { text: '3. PERSONAS O ENTES JURÍDICOS CON PARTICIPACIÓN IGUAL O MAYOR AL 25 %', fontSize: 7.5, bold: true, color: C.azul, margin: [0, 6, 0, 5] },
      tablaSimple(['Razón social', 'RUC', '% participación'], (d.pep_participaciones || []).map((f) => [f.razon_social, f.ruc, f.porcentaje == null ? '' : `${f.porcentaje} %`])),
    );
  }
  if (d.conyuge_es_pep === 'si' || d.familiar_es_pep === 'si') {
    out.push(
      { text: 'PEP RELACIONADOS AL CLIENTE', fontSize: 7.5, bold: true, color: C.azul, margin: [0, 6, 0, 5] },
      tablaSimple(['Parentesco', 'Nombre completo', 'Cargo', 'Entidad'], (d.pep_relacionados || []).map((f) => [f.parentesco, f.nombre, f.cargo, f.entidad])),
    );
  }
  out.push(P('Declaro bajo juramento que la información consignada en el presente anexo es verdadera y completa.', { margin: [0, 6, 0, 0] }), firmaAnexo(d));

  // Anexo 3: categorías PEP
  out.push(
    tituloAnexo(3, 'Categorías de personas expuestas políticamente', 'Referencia: Res. SBS N° 4349-2016 y normas de prevención del lavado de activos. Lista enunciativa.'),
    P('Son PEP las personas naturales, nacionales o extranjeras, que cumplen o que en los últimos cinco (5) años hayan cumplido funciones públicas destacadas o funciones prominentes en una organización internacional, en el Perú o en el extranjero, y cuyas circunstancias financieras puedan ser objeto de interés público. Entre otros:'),
    { ol: PEP_CATEGORIAS.map((t) => ({ text: t, fontSize: 8, lineHeight: 1.25, margin: [0, 0, 0, 3] })), type: 'lower-alpha', margin: [8, 0, 0, 0] },
  );

  // Anexo 4: FATCA
  const otrasNac = (d.tiene_otras_nacionalidades === 'si' ? d.otras_nacionalidades || [] : []).map((n) => [gentilicio(n.pais) || '—', n.tipo_documento, n.numero_documento]);
  out.push(
    tituloAnexo(4, 'Formulario FATCA', 'Foreign Account Tax Compliance Act – Ley de cumplimiento tributario de cuentas extranjeras de los Estados Unidos.'),
    P('FATCA es una ley de los Estados Unidos vigente desde el 1 de julio de 2014, que busca que las "US Persons" cumplan sus obligaciones tributarias en ese país. Para ello, las entidades financieras deben identificar a sus clientes que califiquen como US Person.'),
    ...cuadro([
      dato('Nacionalidad', gentilicio(d.nacionalidad) || '—', 4),
      dato('¿Tiene otras nacionalidades?', siNo(d.tiene_otras_nacionalidades), 4),
      dato('¿Es US Person?', siNo(d.es_us_person), 4),
    ]),
  );
  if (otrasNac.length) out.push(tablaSimple(['Nacionalidad', 'Tipo de documento', 'N° de documento'], otrasNac));
  if (d.es_us_person === 'si') out.push(...cuadro([dato('SSN / ITIN de EE. UU.', d.us_tin, 12)]));
  out.push(
    P('Si tiene una nacionalidad distinta a la peruana debe entregar adicionalmente el formulario IRS W-8BEN (si no es US Person) o el formulario IRS W-9 (si es US Person), disponibles en www.irs.gov.'),
    P('En caso de ser US Person, declaro haber sido informado sobre FATCA y autorizo de manera libre, expresa e inequívoca a Global Funding a proporcionar a la SUNAT o al IRS mis datos personales, de identificación tributaria, de mis inversiones y sus saldos y movimientos, para el cumplimiento de FATCA. Me comprometo a entregar oportunamente la documentación que Global Funding requiera con ese fin.'),
    P('Declaro que la información proporcionada es verdadera y asumo total responsabilidad por ella, conforme a la Ley N° 29733, Ley de Protección de Datos Personales, y su Reglamento.'),
    firmaAnexo(d),
  );

  // Anexo 5: residencia fiscal
  const resid = tieneOtraResidencia(d) ? d.residencias_fiscales || [] : [];
  const motivo = (r) => (r.nit ? '' : r.motivo_sin_nit === 'A' ? 'El país no emite NIT' : r.motivo_detalle || '');
  out.push(
    tituloAnexo(5, 'Declaración jurada de residencia fiscal', 'Decreto Supremo N° 256-2018-EF – Intercambio automático de información financiera (CRS).'),
    ...cuadro([
      dato('Nombre completo', nombreCompleto(d), 8),
      dato('Fecha de nacimiento', fmtFecha(d.fecha_nacimiento), 4),
      dato('Documento de identidad', docTxt(d.tipo_documento, d.numero_documento, d.tipo_documento_otro), 4),
      dato('RUC', d.ruc, 4),
      dato('Nacionalidad', gentilicio(d.nacionalidad) || '—', 4),
      dato('País y ciudad de nacimiento', [pais(d.pais_nacimiento), d.ciudad_nacimiento_ext || d.ciudad_nacimiento].filter(Boolean).join(' – '), 6),
      dato('Residente en el Perú', siNo(d.residente_peru), 6),
      dato('Domicilio', domicilio(d), 12),
      dato('¿Su única residencia fiscal es el Perú?', (tieneOtraResidencia(d) ? 'No' : 'Sí'), 12),
    ]),
  );
  if (resid.length) out.push(tablaSimple(['País de residencia fiscal', 'NIT / TIN', 'Motivo si no tiene NIT'], resid.map((r) => [pais(r.pais), r.nit, motivo(r)])));
  if (d.tipo_titularidad === 'apoderado') {
    out.push(...cuadro([
      dato('Apoderado', d.apoderado_nombre, 6),
      dato('Documento del apoderado', docTxt(d.apoderado_tipo_documento, d.apoderado_numero_documento), 3),
      dato('Partida registral del poder', d.apoderado_partida, 3),
    ]));
  }
  out.push(
    P('Declaro bajo juramento que la información consignada es exacta y verdadera, y que conozco que es recabada en virtud del D.S. N° 256-2018-EF y sus normas modificatorias. Autorizo a Global Funding a compartir estos datos con la Superintendencia Nacional de Aduanas y de Administración Tributaria (SUNAT) y a conservarlos una vez concluida la relación contractual, para el cumplimiento de las obligaciones legales. Me comprometo a comunicar cualquier cambio dentro de los quince (15) días hábiles siguientes mediante una nueva declaración jurada.', { margin: [0, 6, 0, 7] }),
    firmaAnexo(d),
  );
  return out;
}

// ---------------- Simulación de renta fija (Herramientas comerciales) ----------------
// Recuadros con bordes redondeados: pdfmake no redondea tablas, así que se dibuja un rectángulo redondeado
// (canvas) del alto exacto del bloque y el contenido va encima. El alto se mide en una primera pasada.
const ANCHO = 523;
const RADIO = 6;
const marca = (id, mb) => ({ text: ' ', fontSize: 0.1, lineHeight: 0.1, id: `${id}:fin`, margin: [0, 0, 0, mb] });
function filaCajas(id, cajas, alturas, { gap = 5, mb = 5 } = {}) {
  const libre = ANCHO - gap * (cajas.length - 1);
  const anchos = cajas.map((c) => (libre * c.w) / 12);
  // pdfmake no cuenta el margen inferior del contenido de una columna en su alto: se suma aquí.
  const h = alturas?.[id] && alturas[id] + Math.max(...cajas.map((c) => c.contenido.margin?.[3] || 0));
  return [{
    id, columnGap: gap,
    columns: cajas.map((c, i) => ({
      width: anchos[i],
      // El fondo redondeado va "suelto" (no ocupa espacio) y el contenido fluye encima, igual que en la medición.
      stack: h ? [
        { canvas: [{ type: 'rect', x: 0, y: 0, w: anchos[i], h, r: RADIO, color: c.fondo, ...(c.degradado ? { linearGradient: c.degradado } : {}) }], relativePosition: { x: 0, y: 0 } },
        c.contenido,
      ] : [c.contenido],
    })),
  }, marca(id, mb)];
}
function medir(def) {
  return new Promise((resolver) => {
    const pos = {};
    pdfMake.createPdf({
      ...def,
      pageBreakBefore: (n) => { if (n.id) pos[n.id] = n.startPosition; return false; },
    }).getBuffer(() => {
      const alturas = {};
      for (const id of Object.keys(pos)) {
        const fin = pos[`${id}:fin`];
        if (!id.endsWith(':fin') && fin && fin.pageNumber === pos[id].pageNumber) alturas[id] = fin.top - pos[id].top;
      }
      resolver(alturas);
    });
  });
}

export async function construirSimulacion(sim) {
  await cargarFuentes();
  return armarSimulacion(sim, await medir(armarSimulacion(sim, null)));
}

function armarSimulacion({ d, r }, alturas) {
  const m = (v) => `${SIMBOLOS[d.moneda] || d.moneda} ${Number(v).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const pct = (x) => `${(x * 100).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} %`;
  const plazoTxt = PLAZOS.find((x) => x.value === String(r.plazoMeses))?.label || `${r.plazoMeses} meses`;
  // Recuadro de condiciones: etiqueta y valor, fondo gris claro.
  const caja = (label, valor, w = 4) => ({
    w, fondo: C.fondo,
    contenido: { margin: [7, 5, 7, 5], stack: [
      { text: label.toUpperCase(), fontSize: 6, color: C.grisMedio, characterSpacing: 0.4, margin: [0, 0, 0, 1.5] },
      { text: valor || '—', fontSize: 8.5, color: '#1B2430', font: 'ManropeSemi' },
    ] },
  });
  const kpi = (label, valor, nota, destacado) => ({
    w: 6, fondo: destacado ? C.azul : C.fondo, degradado: destacado ? [C.azul, C.azul2] : null,
    contenido: { margin: [8, 8, 8, 8], alignment: 'center', stack: [
      { text: label.toUpperCase(), fontSize: 6, color: destacado ? C.grisClaro : C.grisMedio, characterSpacing: 0.4 },
      { text: valor, fontSize: 12, bold: true, color: destacado ? '#FFFFFF' : C.azul, margin: [0, 2, 0, 1] },
      { text: nota || ' ', fontSize: 6.5, color: destacado ? C.grisClaro : C.grisMedio },
    ] },
  });
  const cab = ['N°', 'Fecha de pago', 'Cupón bruto', `IR ${irTxt(r.tasaIR)}`, 'Cupón neto', 'Capital', 'Total a recibir'];
  const cel = (t, extra = {}) => ({ text: t, alignment: 'center', ...extra });
  const head = cab.map((t) => ({ text: t.toUpperCase(), fontSize: 6, bold: true, color: C.grisMedio, characterSpacing: 0.6, margin: [3, 5, 3, 5], alignment: 'center' }));
  const body = r.filas.map((x) => [
    cel(String(x.n)), x.capital ? cel([fmtFecha(x.fecha), { text: '  Vencimiento ', fontSize: 6.5, bold: true, color: C.azul, background: C.fondo2 }]) : cel(fmtFecha(x.fecha)), cel(m(x.bruto)),
    cel(`${x.ir ? '−' : ''}${m(x.ir)}`), cel(m(x.neto)), cel(x.capital ? m(x.capital) : '—'), cel(m(x.totalNeto), { bold: true }),
  ].map((c) => ({ ...c, fontSize: 8, margin: [3, 2.2, 3, 2.2] })));
  const hTabla = alturas?.tabla;
  const total = [{ text: 'Total', colSpan: 2 }, '', cel(m(r.interesBruto)), cel(`${r.irTotal ? '−' : ''}${m(r.irTotal)}`), cel(m(r.interesNeto)), cel(m(r.monto)), cel(m(r.totalNeto))]
    .map((c) => ({ ...(typeof c === 'string' ? { text: c } : c), fontSize: 8, bold: true, color: C.azul, alignment: 'center', margin: [3, 4, 3, 4], ...(hTabla ? {} : { fillColor: C.fondo2 }) }));
  const ult = body.length + 1; // índice de la línea sobre la fila Total
  const tabla = {
    table: { headerRows: 1, widths: cab.map((_, i) => (i === 0 ? 18 : i === 1 ? 104 : '*')), body: [head, ...body, total] },
    // Como en pantalla: filas blancas con una línea fina entre ellas y la fila Total marcada.
    layout: {
      hLineWidth: (i, n) => (i === 0 || i === n.table.body.length ? 0.8 : i === ult ? 0.8 : 0.5),
      vLineWidth: (i, n) => (i === 0 || i === n.table.widths.length ? 0.8 : 0),
      hLineColor: (i, n) => ((i === 0 || i === n.table.body.length) ? (hTabla ? '#FFFFFF' : C.linea) : i === ult ? C.grisClaro : i === 1 ? C.linea : '#EEF2F6'),
      vLineColor: () => (hTabla ? '#FFFFFF' : C.linea),
    },
  };
  const contenido = [
    { text: `Estimado(a) ${d.nombre || 'inversionista'}:`, fontSize: 11, bold: true, color: C.azul, margin: [0, 2, 0, 3] },
    { text: 'En atención a su solicitud, le presentamos la simulación de cronograma de pagos considerando las siguientes características:', fontSize: 8.5, color: '#1B2430', lineHeight: 1.3, margin: [0, 0, 0, 4] },
    encabezadoSeccion(1, 'Condiciones'),
    ...filaCajas('c1', [caja('Producto', PRODUCTOS[d.producto] || '—'), caja('Monto a invertir', m(r.monto)), caja('Plazo', r.plazoMeses >= 18 ? `${plazoTxt} (${r.diasPlazo} días calendario)` : plazoTxt)], alturas),
    ...filaCajas('c2', [caja('Pago de intereses', r.frecuencia.label), caja('Fecha de inicio (emisión)', fmtFecha(r.emision)), caja('Fecha de vencimiento', fmtFecha(r.vencimiento))], alturas),
    ...filaCajas('c3', [caja('Tasa nominal anual', pct(r.tasa)), caja('Tipo de inversionista', r.tipo === 'otro' ? 'Otro' : TIPOS_INVERSIONISTA[r.tipo]), caja('Retención del Impuesto a la Renta', r.tasaIR ? `${irTxt(r.tasaIR)} de cada cupón` : 'Sin retención')], alturas, { mb: 3 }),
    encabezadoSeccion(2, 'Resumen'),
    ...filaCajas('k', [
      kpi('Cupón neto', m(r.cuponNeto), `${r.filas.length > 1 ? `${r.filas.length} cupones iguales` : '1 cupón'}${r.tasaIR ? `, después de la retención de IR (${irTxt(r.tasaIR)})` : ', sin retención de IR'}`, true),
      kpi('Ganancia total neta', m(r.interesNeto), r.tasaIR ? 'intereses en todo el plazo, después de la retención de IR' : 'intereses en todo el plazo'),
    ], alturas, { mb: 10 }),
    encabezadoSeccion(3, 'Cronograma de pagos'),
    hTabla ? { id: 'tabla', stack: [
      { canvas: [{ type: 'rect', x: 0, y: 0, w: ANCHO, h: hTabla, r: RADIO, lineColor: C.linea, lineWidth: 0.8 }], relativePosition: { x: 0, y: 0 } },
      tabla,
    ] } : { id: 'tabla', ...tabla },
    marca('tabla', 10),
    {
      text: `Los cupones se calculan con la tasa nominal anual, considerando meses de 30 días y años de 360 días; todos tienen el mismo monto y se pagan el día 25 de cada ${r.frecuencia.meses > 1 ? 'periodo' : 'mes'}, empezando el 25 del mes siguiente a la fecha de emisión. El último cupón y el capital se pagan en la fecha de vencimiento (ICP: emisión más los días del plazo; bonos: aniversario de la emisión). Retención del Impuesto a la Renta sobre los intereses: 5 % para personas naturales domiciliadas y 4.99 % para personas naturales no domiciliadas. Las personas jurídicas domiciliadas no tienen retención: reciben el 100 % de los intereses y los declaran como renta de tercera categoría (29.5 %). Montos redondeados a dos decimales.`,
      fontSize: 6.5, color: C.grisMedio, lineHeight: 1.15, alignment: 'justify',
    },
    { text: AVISO_SIMULACION, fontSize: 6.5, color: C.grisMedio, lineHeight: 1.15, alignment: 'justify', italics: false, margin: [0, 4, 0, 0], bold: true },
  ];
  return marcoDoc({
    titulo: 'SIMULACIÓN DE CRONOGRAMA DE PAGOS', sub: '', linea: '',
    nombre: d.nombre || 'Inversionista', etiquetaNombre: 'INVERSIONISTA', sinDoc: true, sinNombre: true,
    info: { title: `Simulación ${d.nombre || ''}`.trim(), subject: 'Simulación de renta fija' },
    contenido,
  });
}

export async function descargarSimulacion(sim) {
  const def = await construirSimulacion(sim);
  const nombre = (sim.d.nombre || 'Inversionista').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '');
  pdfMake.createPdf(def).download(`GF_Simulacion_${nombre}_${sim.r.emision}.pdf`);
}
