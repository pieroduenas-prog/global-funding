// Genera el PDF de la ficha con pdfmake, tipografía Manrope y la marca Global Funding.
import pdfMake from 'pdfmake/build/pdfmake.js';
import { seccionesDe, visible, nombreCompleto, PEP_CATEGORIAS, tieneOtraResidencia } from '../../compartido/schema.js';
import { PLAZOS, PRODUCTOS, SIMBOLOS, TIPOS_INVERSIONISTA, irTxt, AVISO_SIMULACION } from '../../compartido/simulador.js';
import { etiqueta, PAISES, TIPOS_DOC, gentilicio } from '../../compartido/catalogos.js';
import logoNegativo from './assets/logo-negativo.svg?raw';
import fRegular from './assets/fonts/Manrope-Regular.ttf?url';
import fSemi from './assets/fonts/Manrope-SemiBold.ttf?url';
import fBold from './assets/fonts/Manrope-Bold.ttf?url';

const C = { azul: '#34658E', marino: '#0F2D48', tinta: '#1B2430', gris: '#4D4B4B', suave: '#6B7684', linea: '#DDE3EA', fondo: '#F4F6F8' };
const ANCHO = 523; // A4 menos los márgenes laterales
const VACIO = 'No indica';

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

// En el documento se usan rótulos formales; los del formulario le hablan al cliente.
const ROTULOS = {
  porcentaje_titular: 'Participación del titular (%)', reparto_participacion: 'Reparto de la participación', tipo_titularidad: 'Tipo de inversión', tiene_apoderado: 'Actúa mediante apoderado',
  tiene_ruc: 'RUC', tiene_rut: 'RUT', tiene_otras_nacionalidades: 'Otras nacionalidades', residente_peru: 'Condición de domicilio', otra_residencia_fiscal: 'Residencia fiscal en otro país', es_us_person: 'US Person',
  es_pep: 'Persona expuesta políticamente (PEP)', conyuge_es_pep: 'Cónyuge o conviviente PEP', familiar_es_pep: 'Pariente hasta 2.° grado PEP', objetivo_inversion: 'Objetivo principal',
  perfil_horizonte: 'Plazo en que no necesita el dinero', perfil_experiencia: 'Experiencia en inversiones', perfil_conocimiento: 'Años de experiencia', perfil_porcentaje: 'Parte del patrimonio que desea invertir',
  solo_titular: 'Titularidad', numero_cuenta: 'N.° de cuenta', cci: 'CCI', swift: 'SWIFT / ABA', moneda: 'Moneda', direccion: 'Dirección',
};
const rotulo = (c) => ROTULOS[c.id] || (c.label || '').replace(/[¿?]/g, '').replace(/\s*\((opcional)\)/i, '');

/** Fila de datos: celdas de igual alto que nunca se parten entre dos páginas. `items`: [{ label, texto, w }], con w en doceavos. */
function filaDatos(items) {
  const usado = items.reduce((t, x) => t + x.w, 0);
  const anchos = items.map((x, i) => ((x.w + (i === items.length - 1 ? 12 - usado : 0)) / 12) * ANCHO); // la última ocupa lo que sobra
  return {
    table: {
      widths: anchos.map((x) => x - 10), dontBreakRows: true,
      body: [items.map((x, i) => ({
        stack: [
          { text: x.label, fontSize: 7, color: C.suave, margin: [0, 0, 0, 1] },
          { text: partir(x.texto || VACIO, anchos[i] - 10, 9), fontSize: 9, color: x.texto ? C.tinta : C.suave, font: x.texto ? 'ManropeSemi' : 'Manrope', lineHeight: 1.15 },
        ],
      }))],
    },
    layout: { hLineWidth: (i) => (i ? 0.5 : 0), vLineWidth: () => 0, hLineColor: () => C.linea, paddingLeft: () => 0, paddingRight: () => 10, paddingTop: () => 4, paddingBottom: () => 4 },
  };
}

// Ancho aproximado de un texto en Manrope: basta para repartir columnas y saber si una palabra entra.
const medir = (t, tam) => [...String(t)].reduce((a, ch) => a + (/[A-ZÁÉÍÓÚÑ@mwMW]/.test(ch) ? 0.72 : /[ilj.,:;'|()\s]/.test(ch) ? 0.32 : 0.6), 0) * tam;
/** Parte las palabras que no entran en su columna (correos o códigos largos), para que no se salgan de la hoja. */
function partir(texto, ancho, tam) {
  return String(texto).split(' ').map((palabra) => {
    if (medir(palabra, tam) <= ancho) return palabra;
    const trozos = []; let actual = '';
    for (const ch of palabra) { if (medir(actual + ch, tam) > ancho) { trozos.push(actual); actual = ''; } actual += ch; }
    return [...trozos, actual].join('\n');
  }).join(' ');
}

/** Tabla con columnas a la medida de su contenido. Las filas no se parten y el encabezado se repite en cada página. */
function tablaDe(cabeceras, datos, { vacio = 'Sin registros', titulo } = {}) {
  const TAM = 8, AIRE = 12;
  const columnas = cabeceras.map((h, j) => {
    const textos = [h, ...datos.map((f) => String(f[j] ?? ''))];
    const palabra = Math.max(...textos.flatMap((t) => t.split(/\s+/)).map((x) => medir(x, TAM)));
    return { minimo: Math.min(palabra, 190) + AIRE, ideal: Math.min(Math.max(...textos.map((t) => medir(t, TAM))), 240) + AIRE };
  });
  const minimos = columnas.reduce((t, c) => t + c.minimo, 0);
  const falta = columnas.reduce((t, c) => t + (c.ideal - c.minimo), 0);
  const libre = ANCHO - minimos;
  const anchos = columnas.map((c) => (libre < 0 ? (c.minimo / minimos) * ANCHO : falta ? c.minimo + ((c.ideal - c.minimo) / falta) * Math.min(libre, falta) : c.minimo));
  const sobra = ANCHO - anchos.reduce((t, x) => t + x, 0);
  if (sobra > 0) anchos.forEach((x, i) => { anchos[i] = x + (x / (ANCHO - sobra)) * sobra; });
  const cuerpo = datos.length
    ? datos.map((f) => f.map((v, j) => ({ text: partir(v || VACIO, anchos[j] - AIRE, TAM), fontSize: TAM, color: v ? C.tinta : C.suave, lineHeight: 1.2 })))
    : [[{ text: vacio, colSpan: cabeceras.length, fontSize: TAM, color: C.suave }, ...cabeceras.slice(1).map(() => ({}))]];
  const tabla = {
    table: {
      headerRows: 1, keepWithHeaderRows: 1, dontBreakRows: true, widths: anchos.map((x) => x - AIRE),
      body: [cabeceras.map((t) => ({ text: t, fontSize: 7.5, bold: true, color: C.marino })), ...cuerpo],
    },
    layout: {
      hLineWidth: (i) => (i === 0 ? 0 : i === 1 ? 1 : 0.5), vLineWidth: () => 0, hLineColor: (i) => (i === 1 ? C.azul : C.linea), fillColor: (i) => (i === 0 ? C.fondo : null),
      paddingLeft: () => 6, paddingRight: () => 6, paddingTop: () => 4.5, paddingBottom: () => 4.5,
    },
    margin: [0, 2, 0, 8],
  };
  // Con pocas filas, el título y la tabla viajan juntos
  return titulo ? { unbreakable: datos.length <= 6, stack: [{ text: titulo, fontSize: 7, color: C.suave, margin: [0, 5, 0, 1] }, tabla] } : { unbreakable: datos.length <= 6, stack: [tabla] };
}

function filas(campos, d, obj, fila) {
  const out = [];
  let actual = [], suma = 0;
  const cerrar = () => { if (actual.length) out.push(filaDatos(actual)); actual = []; suma = 0; };
  for (const c of campos) {
    if (!visible(c, d, fila) || c.type === 'note' || c.type === 'info') continue;
    if (c.type === 'repeater') { cerrar(); out.push(tabla(c, obj[c.id] || [], d)); continue; }
    if (c.type === 'checkbox') { cerrar(); out.push(declaracion(c, obj[c.id])); continue; }
    // Las respuestas cortas comparten fila; así la ficha ocupa menos páginas
    const texto = valorTexto(c, obj[c.id], d);
    const w = Math.max(c.w && c.w < 12 ? c.w : texto.length > 60 ? 12 : 6, 3);
    if (suma + w > 12) cerrar();
    actual.push({ label: rotulo(c), texto, w });
    suma += w;
  }
  cerrar();
  return out;
}

function tabla(c, filasDatos, d) {
  const valor = (sc, f) => (visible(sc, d, f) ? valorTexto(sc, f[sc.id], d) : '');
  // Una columna sin ningún dato (por ejemplo SWIFT en cuentas locales) solo quita espacio a las demás
  const cols = c.campos.filter((sc) => sc.type !== 'note' && (!filasDatos.length || filasDatos.some((f) => valor(sc, f))));
  return tablaDe(cols.map(rotulo), filasDatos.map((f) => cols.map((sc) => valor(sc, f))), { titulo: c.id === 'cuentas_bancarias' ? null : c.label });
}

function declaracion(c, marcado) {
  return {
    unbreakable: true,
    columns: [
      {
        width: 12,
        canvas: [
          { type: 'rect', x: 0, y: 1, w: 9, h: 9, r: 1.5, lineWidth: 0.8, lineColor: C.azul, color: marcado ? C.azul : '#FFFFFF' },
          ...(marcado ? [{ type: 'polyline', lineWidth: 1.3, lineColor: '#FFFFFF', points: [{ x: 2, y: 5.6 }, { x: 4, y: 7.8 }, { x: 7.2, y: 3.4 }] }] : []),
        ],
      },
      { width: '*', text: c.label, fontSize: 8, color: C.gris, lineHeight: 1.25 },
    ],
    columnGap: 6, margin: [0, 2, 0, 5],
  };
}

const encabezadoSeccion = (titulo) => ({
  stack: [
    { text: titulo, fontSize: 11, bold: true, color: C.marino },
    { canvas: [{ type: 'line', x1: 0, y1: 3, x2: ANCHO, y2: 3, lineWidth: 1, lineColor: C.azul }] },
  ],
  margin: [0, 14, 0, 3],
});
const nota = (text, margin = [0, 2, 0, 6]) => ({ text, fontSize: 8, color: C.suave, margin, lineHeight: 1.25 });

/** Sección cuyo título nunca queda solo al pie de una página: va unido a su primera fila. */
function seccion(titulo, contenido, intro) {
  const [primero, ...resto] = contenido;
  // Una tabla que puede pasar de página no se une al título: un bloque que no cabe en una hoja, pdfmake lo descarta entero
  if (primero?.unbreakable === false) return [encabezadoSeccion(titulo), ...(intro ? [nota(intro)] : []), primero, ...resto];
  return [{ unbreakable: true, stack: [encabezadoSeccion(titulo), ...(intro ? [nota(intro)] : []), primero].filter(Boolean) }, ...resto];
}

const lineaFirma = (titulo, nombre, ancho) => ({
  stack: [
    { canvas: [{ type: 'line', x1: 0, y1: 0, x2: ancho, y2: 0, lineWidth: 0.8, lineColor: C.gris }], margin: [0, 44, 0, 4] },
    { text: titulo, fontSize: 8, bold: true, color: C.marino },
    { text: nombre || ' ', fontSize: 8, color: C.gris },
  ],
});
function firmas(d) {
  const conApoderado = d.tiene_apoderado === 'si';
  return {
    unbreakable: true,
    stack: [
      encabezadoSeccion('Firmas'),
      nota(`Firmado en ${d.lugar_firma || 'Lima'}, el ${fmtFecha(d.fecha_firma) || '____/____/______'}.`),
      { columns: [lineaFirma('Titular', nombreCompleto(d), 155), ...(conApoderado ? [lineaFirma('Apoderado', d.apoderado_nombre, 155)] : []), lineaFirma('Ejecutivo de Global Funding', d.ejecutivo, 155)], columnGap: 24 },
    ],
  };
}

export async function construirDefinicion(d, { id, folio: folioFicha, interno = false, estado } = {}) {
  await cargarFuentes();
  const contenido = [];
  for (const s of seccionesDe('cliente')) {
    if ((s.interno && !interno) || !visible(s, d)) continue;
    contenido.push(...seccion(s.titulo, filas(s.campos, d, d, null), typeof s.intro === 'function' ? s.intro(d) : s.intro));
  }
  // Van juntos: una hoja no debe quedar solo con las firmas
  contenido.push({ unbreakable: true, stack: [
    encabezadoSeccion('Documentos por adjuntar'),
    nota('Copia del documento de identidad vigente del titular (y del apoderado y cónyuge, de corresponder); vigencia de poder con antigüedad no mayor a 3 meses, si actúa mediante apoderado; constancia de las cuentas bancarias declaradas.'),
    firmas(d),
  ] });
  contenido.push(...anexos(d));

  const folio = folioFicha || (id ? 'por asignar' : 'borrador');
  return marcoDoc({
    titulo: 'Ficha de registro de cliente', sub: 'Persona natural',
    linea: [`Folio ${folio}`, d.codigo_cliente && `Cliente ${d.codigo_cliente}`, estado].filter(Boolean).join('  |  '),
    nombre: nombreCompleto(d), doc: [d.tipo_documento, d.numero_documento].filter(Boolean).join(' '),
    info: { title: `Ficha de registro – ${nombreCompleto(d) || 'cliente'}`, subject: 'Ficha de registro de cliente – Persona natural' },
    contenido,
  });
}

// Página con la marca: banda a todo el ancho con el logo y el título, y pie con la numeración.
function marcoDoc({ titulo, sub, linea, nombre, doc, info, contenido, etiquetaNombre = 'Titular', etiquetaDoc = 'Documento' }) {
  const generado = new Date().toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' });
  return {
    pageSize: 'A4',
    pageMargins: [36, 88, 36, 48],
    defaultStyle: { font: 'Manrope', fontSize: 9, color: C.tinta },
    info: { author: 'Global Funding', ...info },
    background: () => ({ canvas: [{ type: 'rect', x: 0, y: 0, w: 595.28, h: 66, color: C.marino }, { type: 'rect', x: 0, y: 66, w: 595.28, h: 2.5, color: C.azul }] }),
    header: () => ({
      margin: [36, 16, 36, 0],
      columns: [
        { width: 110, svg: logoNegativo, fit: [110, 34] },
        { width: '*', alignment: 'right', stack: [
          { text: titulo, fontSize: 12.5, bold: true, color: '#FFFFFF' },
          { text: [sub, linea].filter(Boolean).join('  |  '), fontSize: 8, color: '#DCE6F0', margin: [0, 3, 0, 0] },
        ] },
      ],
    }),
    footer: (pag, total) => ({
      margin: [36, 8, 36, 0],
      stack: [
        { canvas: [{ type: 'line', x1: 0, y1: 0, x2: ANCHO, y2: 0, lineWidth: 0.5, lineColor: C.linea }], margin: [0, 0, 0, 6] },
        { columns: [
          { width: '*', text: `GLOBAL FUNDING S.A.C., RUC 20610854533. Documento confidencial. Generado el ${generado}`, fontSize: 7, color: C.suave },
          { width: 70, text: `Página ${pag} de ${total}`, alignment: 'right', fontSize: 7, color: C.suave },
        ] },
      ],
    }),
    content: [
      ...(nombre === undefined ? [] : [{
        columns: [
          { width: '*', stack: [{ text: etiquetaNombre, fontSize: 8, color: C.suave }, { text: nombre || VACIO, fontSize: 15, bold: true, color: C.marino }] },
          ...(doc ? [{ width: 130, alignment: 'right', stack: [{ text: etiquetaDoc, fontSize: 8, color: C.suave }, { text: doc, fontSize: 12, bold: true, color: C.tinta, margin: [0, 2, 0, 0] }] }] : []),
        ],
        columnGap: 16, margin: [0, 2, 0, 2],
      }]),
      ...contenido,
    ],
  };
}

// ---------------- Anexo de apertura de cuenta ----------------
// La cuenta se agrega como anexo a la ficha de cada titular; se acepta con un código al correo, sin nueva firma.
const fmtFechaHora = (v) => (v ? new Date(v).toLocaleString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
const tablaCambios = (l) => tablaDe(['Dato', 'Antes', 'Ahora'], (l || []).map((x) => [x.label, x.antes || 'Sin dato', x.despues || 'Sin dato']));
export async function construirAnexoCuenta(c, { interno = false } = {}) {
  await cargarFuentes();
  const d = c.datos || {};
  const num = c.codigo || '(código pendiente)';
  const titular = c.titulares.find((t) => t.rol === 'titular') || c.titulares[0] || {};
  const contenido = [nota(c.inicial
    ? 'Inversión individual registrada con la ficha de registro de cliente del titular. Sus datos forman parte de dicha ficha y se aceptan con la firma de la ficha.'
    : 'Anexo a la ficha de registro de cliente de cada titular. Se incorpora conforme a la autorización otorgada en dicha ficha y se acepta mediante un código de verificación enviado al correo electrónico registrado de cada titular.')];
  const propios = { tipo: 'Tipo de inversión', forma: 'Forma de disposición' };
  contenido.push(...seccion('Titularidad', [
    filaDatos([
      { label: propios.tipo, texto: c.tipo === 'mancomunada' ? 'Mancomunada' : 'Individual', w: 4 },
      ...(c.forma ? [{ label: propios.forma, texto: c.forma === 'Y' ? 'Conjunta (Y): firman todos' : 'Indistinta (O): firma cualquiera', w: 8 }] : []),
    ]),
    tablaDe(['Titular', 'Documento', 'Participación', 'Aceptación'], c.titulares.map((t) => [
      [t.nombre, t.relacion && `(${t.relacion})`].filter(Boolean).join(' '), `${t.tipo_documento} ${t.numero_documento}`,
      c.tipo === 'mancomunada' ? (t.porcentaje != null ? `${t.porcentaje} %` : '') : '100 %',
      t.constancia?.metodo === 'ficha_cliente' ? 'Con la firma de su ficha de registro' : t.aceptado_at ? `Con el código enviado a ${t.constancia?.email || t.email || 'su correo'}, el ${fmtFechaHora(t.aceptado_at)}` : 'Pendiente',
    ])),
  ]));
  // Los titulares ya están en la tabla de arriba: la sección "titularidad" del formulario los repetiría
  for (const s of seccionesDe('cuenta')) {
    if (['aceptacion', 'titularidad'].includes(s.id) || s.campos.some((x) => x.id === 'cotitulares') || !visible(s, d)) continue;
    const bloque = filas(s.campos, d, d, null);
    if (bloque.length) contenido.push(...seccion(s.titulo, bloque));
  }
  if (!c.inicial) contenido.push(nota('Cada aceptación se registró al ingresar el código de verificación enviado al correo electrónico registrado del titular, como manifestación de voluntad expresa por medio electrónico. No requiere firma manuscrita ni nueva firma de la ficha.', [0, 14, 0, 0]));
  const estados = { pendiente_cotitulares: 'Pendiente de cotitulares', por_revisar: 'En revisión', activa: 'Activa', observada: 'Observada', anulada: 'Anulada' };
  return marcoDoc({
    titulo: `Anexo de inversión ${num}`, sub: c.tipo === 'mancomunada' ? 'Inversión mancomunada' : 'Inversión individual',
    linea: [`Abierta el ${fmtFechaHora(c.created_at)}`, interno && (estados[c.estado] || c.estado)].filter(Boolean).join('  |  '),
    nombre: c.titulares.map((t) => t.nombre).filter(Boolean).join(' y '), etiquetaNombre: c.titulares.length > 1 ? 'Titulares' : 'Titular',
    doc: c.titulares.length > 1 ? '' : `${titular.tipo_documento || ''} ${titular.numero_documento || ''}`.trim(),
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
    nota('Anexo a la ficha de registro de cliente. El cliente actualizó los datos indicados desde la plataforma del inversionista, conforme a la autorización otorgada en dicha ficha, y confirmó la actualización mediante un código de verificación enviado a su correo electrónico registrado. Los demás datos de la ficha se mantienen sin cambios.'),
    ...seccion('Datos actualizados', [tablaCambios(a.cambios)]),
    ...seccion('Confirmación', [nota(`Confirmado con el código enviado a ${a.constancia?.email || f.email || 'su correo'} el ${fmtFechaHora(a.constancia?.aceptado_at || a.created_at)}, como manifestación de voluntad expresa por medio electrónico. No requiere firma manuscrita ni nueva firma de la ficha.`)]),
  ];
  const estados = { por_revisar: 'Por revisar', revisada: 'Revisada', observada: 'Observada' };
  return marcoDoc({
    titulo: 'Anexo de actualización de datos', sub: 'Ficha de registro de cliente',
    linea: [`Actualizado el ${fmtFechaHora(a.created_at)}`, interno && a.estado && (estados[a.estado] || a.estado)].filter(Boolean).join('  |  '),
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
    nota('Anexo a la ficha de registro de cliente de cada titular. Los titulares modificaron los datos indicados de esta inversión mancomunada desde la plataforma del inversionista, conforme a la autorización otorgada en dichas fichas. El cambio se aplica cuando todos los titulares lo aceptan mediante un código de verificación enviado a su correo electrónico registrado. Los demás datos de la inversión se mantienen sin cambios.'),
    ...seccion('Datos modificados', [tablaCambios(cb.cambios)]),
    ...seccion('Aceptación de los titulares', [tablaDe(['Titular', 'Documento', 'Aceptación'], c.titulares.map((t) => {
      const a = (cb.aceptaciones || []).find((x) => x.user_id && x.user_id === t.user_id);
      return [t.nombre, `${t.tipo_documento} ${t.numero_documento}`, a ? `Con el código enviado a ${a.email || t.email || 'su correo'}, el ${fmtFechaHora(a.aceptado_at)}` : cb.estado === 'rechazado' ? 'Sin efecto' : 'Pendiente'];
    }))]),
    nota(cb.estado === 'rechazado'
      ? `El cambio quedó sin efecto el ${fmtFechaHora(cb.rechazado_at)}${cb.rechazado_por_nombre ? `, a pedido de ${cb.rechazado_por_nombre}` : ''}. La inversión mantiene sus datos anteriores.`
      : 'Cada aceptación se registró al ingresar el código de verificación enviado al correo electrónico registrado del titular, como manifestación de voluntad expresa por medio electrónico. No requiere firma manuscrita ni nueva firma de la ficha.', [0, 10, 0, 0]),
  ];
  const titular = c.titulares.find((t) => t.rol === 'titular') || c.titulares[0] || {};
  return marcoDoc({
    titulo: `Anexo de cambio en la inversión ${c.codigo || ''}`.trim(), sub: 'Inversión mancomunada',
    linea: cb.aplicado_at ? `Aplicado el ${fmtFechaHora(cb.aplicado_at)}` : `Propuesto el ${fmtFechaHora(cb.created_at)}  |  ${estados[cb.estado] || cb.estado}`,
    nombre: c.titulares.map((t) => t.nombre).filter(Boolean).join(' y '), etiquetaNombre: c.titulares.length > 1 ? 'Titulares' : 'Titular',
    doc: c.titulares.length > 1 ? '' : `${titular.tipo_documento || ''} ${titular.numero_documento || ''}`.trim(),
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
const P = (text, extra = {}) => ({ text, fontSize: 9, lineHeight: 1.4, margin: [0, 0, 0, 9], ...extra });
const pais = (c) => etiqueta(PAISES, c);
const docTxt = (t, n, otro) => `${t === 'OTRO' ? otro || 'Otro' : etiqueta(TIPOS_DOC, t) || 'Documento'} N.° ${n || '__________'}`;
const siNo = (v) => (v === 'si' ? 'Sí' : v === 'no' ? 'No' : '');
const nacion = (c) => gentilicio(c, { fem: true });
const dato = (label, texto, w = 6) => ({ label, texto, w });

function cuadro(items) {
  const out = [];
  let fila = [], suma = 0;
  for (const it of items) {
    if (suma + it.w > 12) { out.push(filaDatos(fila)); fila = []; suma = 0; }
    fila.push(it); suma += it.w;
  }
  return fila.length ? [...out, filaDatos(fila)] : out;
}
const tablaSimple = (cab, datos, vacio) => tablaDe(cab, datos, { vacio });

const tituloAnexo = (num, titulo, sub) => ({
  pageBreak: 'before',
  stack: [
    { text: `Anexo ${num}`, fontSize: 9, bold: true, color: C.azul },
    { text: titulo, fontSize: 15, bold: true, color: C.marino, margin: [0, 1, 0, 0] },
    ...(sub ? [{ text: sub, fontSize: 8, color: C.suave, margin: [0, 3, 0, 0] }] : []),
    { canvas: [{ type: 'line', x1: 0, y1: 6, x2: ANCHO, y2: 6, lineWidth: 1, lineColor: C.azul }], margin: [0, 0, 0, 12] },
  ],
});

const firmaAnexo = (d) => ({
  unbreakable: true,
  stack: [
    { text: `${d.lugar_firma || 'Lima'}, ${fmtFecha(d.fecha_firma) || '____/____/______'}`, fontSize: 9, color: C.gris, margin: [0, 12, 0, 0] },
    { columns: [lineaFirma('Titular', nombreCompleto(d), 190), ...(d.tiene_apoderado === 'si' ? [lineaFirma('Apoderado', d.apoderado_nombre, 190)] : [])], columnGap: 30 },
  ],
});

function domicilio(d) {
  return d.pais_residencia === 'PE'
    ? [...new Set([d.direccion, d.distrito, d.provincia, d.departamento])].filter(Boolean).join(', ')
    : [d.direccion_extranjero || d.direccion, d.ciudad_extranjero, d.region_extranjero, pais(d.pais_residencia)].filter(Boolean).join(', ');
}

function anexos(d) {
  const nombre = nombreCompleto(d) || '______________________';
  const out = [];

  // Anexo 1: origen y destino lícito de fondos
  const fuentes = (d.fuentes_fondos || []).map((f) => (f === 'Otros' && d.fuentes_fondos_otros ? `Otros (${d.fuentes_fondos_otros})` : f)).join(', ');
  out.push(
    tituloAnexo(1, 'Declaración jurada de origen y destino lícito de fondos'),
    P(`Yo, ${nombre}, de nacionalidad ${nacion(d.nacionalidad).toLowerCase() || '__________'}, identificado(a) con ${docTxt(d.tipo_documento, d.numero_documento, d.tipo_documento_otro)}, con domicilio en ${domicilio(d) || '______________________'}, declaro bajo juramento lo siguiente:`),
    P(`1. Los fondos, valores y demás recursos que destino a mis inversiones con Global Funding provienen de actividades lícitas, principalmente de: ${fuentes || '______________________'}.`),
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
      { text: 'Datos del PEP', fontSize: 10, bold: true, color: C.marino, margin: [0, 10, 0, 3] },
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
      { text: 'Familiares del PEP (1er y 2do grado, incluye los del cónyuge)', fontSize: 10, bold: true, color: C.marino, margin: [0, 10, 0, 3] },
      tablaSimple(['Parentesco', 'Nombre completo'], (d.pep_familiares || []).map((f) => [f.parentesco, f.nombre])),
      { text: 'Personas o entes jurídicos con participación igual o mayor al 25 %', fontSize: 10, bold: true, color: C.marino, margin: [0, 10, 0, 3] },
      tablaSimple(['Razón social', 'RUC', '% participación'], (d.pep_participaciones || []).map((f) => [f.razon_social, f.ruc, f.porcentaje == null ? '' : `${f.porcentaje} %`])),
    );
  }
  if (d.conyuge_es_pep === 'si' || d.familiar_es_pep === 'si') {
    out.push(
      { text: 'PEP relacionados al cliente', fontSize: 10, bold: true, color: C.marino, margin: [0, 10, 0, 3] },
      tablaSimple(['Parentesco', 'Nombre completo', 'Cargo', 'Entidad'], (d.pep_relacionados || []).map((f) => [f.parentesco, f.nombre, f.cargo, f.entidad])),
    );
  }
  out.push(P('Declaro bajo juramento que la información consignada en el presente anexo es verdadera y completa.', { margin: [0, 6, 0, 0] }), firmaAnexo(d));

  // Anexo 3: categorías PEP
  out.push(
    tituloAnexo(3, 'Categorías de personas expuestas políticamente', 'Referencia: Res. SBS N° 4349-2016 y normas de prevención del lavado de activos. Lista enunciativa.'),
    P('Son PEP las personas naturales, nacionales o extranjeras, que cumplen o que en los últimos cinco (5) años hayan cumplido funciones públicas destacadas o funciones prominentes en una organización internacional, en el Perú o en el extranjero, y cuyas circunstancias financieras puedan ser objeto de interés público. Entre otros:'),
    { ol: PEP_CATEGORIAS.map((t) => ({ text: t, fontSize: 9, lineHeight: 1.3, margin: [0, 0, 0, 4] })), type: 'lower-alpha', margin: [8, 0, 0, 0] },
  );

  // Anexo 4: FATCA
  const otrasNac = (d.tiene_otras_nacionalidades === 'si' ? d.otras_nacionalidades || [] : []).map((n) => [nacion(n.pais), n.tipo_documento, n.numero_documento]);
  out.push(
    tituloAnexo(4, 'Formulario FATCA', 'Foreign Account Tax Compliance Act – Ley de cumplimiento tributario de cuentas extranjeras de los Estados Unidos.'),
    P('FATCA es una ley de los Estados Unidos vigente desde el 1 de julio de 2014, que busca que las "US Persons" cumplan sus obligaciones tributarias en ese país. Para ello, las entidades financieras deben identificar a sus clientes que califiquen como US Person.'),
    ...cuadro([
      dato('Nacionalidad', nacion(d.nacionalidad), 4),
      dato('¿Tiene otras nacionalidades?', siNo(d.tiene_otras_nacionalidades), 4),
      dato('¿Es US Person?', siNo(d.es_us_person), 4),
    ]),
  );
  if (otrasNac.length) out.push(tablaSimple(['Nacionalidad', 'Tipo de documento', 'N° de documento'], otrasNac));
  if (d.es_us_person === 'si') out.push(...cuadro([dato('SSN / ITIN de EE. UU.', d.us_tin, 12)]));
  out.push(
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
      dato('Nacionalidad', nacion(d.nacionalidad), 4),
      dato('País y ciudad de nacimiento', [d.ciudad_nacimiento_ext || d.ciudad_nacimiento, pais(d.pais_nacimiento)].filter(Boolean).join(', '), 6),
      dato('Residente en el Perú', siNo(d.residente_peru), 6),
      dato('Domicilio', domicilio(d), 12),
      dato('¿Su única residencia fiscal es el Perú?', (tieneOtraResidencia(d) ? 'No' : 'Sí'), 12),
    ]),
  );
  if (resid.length) out.push(tablaSimple(['País de residencia fiscal', 'NIT / TIN', 'Motivo si no tiene NIT'], resid.map((r) => [pais(r.pais), r.nit, motivo(r)])));
  if (d.tiene_apoderado === 'si') {
    out.push(...cuadro([
      dato('Apoderado', d.apoderado_nombre, 6),
      dato('Documento del apoderado', docTxt(d.apoderado_tipo_documento, d.apoderado_numero_documento), 3),
      dato('Partida registral del poder', d.apoderado_partida, 3),
    ]));
  }
  out.push(
    P('Declaro bajo juramento que la información consignada es exacta y verdadera, y que conozco que es recabada en virtud del D.S. N° 256-2018-EF y sus normas modificatorias. Me comprometo a comunicar cualquier cambio dentro de los quince (15) días hábiles siguientes mediante una nueva declaración jurada.', { margin: [0, 6, 0, 7] }),
    firmaAnexo(d),
  );
  return out;
}

// ---------------- Simulación de renta fija (intranet) ----------------
export async function construirSimulacion({ d, r }) {
  await cargarFuentes();
  const n2 = (v) => Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const m = (v) => `${SIMBOLOS[d.moneda]} ${n2(v)}`;
  const plazo = PLAZOS.find((x) => x.value === String(r.plazoMeses)).label;
  const tasa = `${n2(r.tasa * 100)} %`;
  const cifra = (titulo, valor, pie, fuerte) => ({
    stack: [{ text: titulo, fontSize: 8, color: fuerte ? '#DCE6F0' : C.suave }, { text: valor, fontSize: 14, bold: true, color: fuerte ? '#FFFFFF' : C.marino, margin: [0, 3, 0, 2] }, { text: pie, fontSize: 7.5, color: fuerte ? '#DCE6F0' : C.suave }],
    alignment: 'center', fillColor: fuerte ? C.marino : C.fondo, margin: [10, 9, 10, 9],
  });
  const der = (text) => ({ text, alignment: 'right' });
  const fila = (celdas, extra = {}) => celdas.map((c) => ({ fontSize: 8, color: C.tinta, margin: [0, 4, 0, 4], ...(typeof c === 'object' ? c : { text: String(c) }), ...extra }));
  const cuerpo = [
    fila(['N.°', 'Fecha de pago', der('Cupón bruto'), der(`IR ${irTxt(r.tasaIR)}`), der('Cupón neto'), der('Capital'), der('Total a recibir')], { color: C.suave, fontSize: 7.5 }),
    ...r.filas.map((x) => fila([x.n, x.capital ? { text: [fmtFecha(x.fecha), { text: '   Vencimiento', fontSize: 6.5, bold: true, color: C.azul }] } : fmtFecha(x.fecha), der(n2(x.bruto)), der(n2(x.ir)), der(n2(x.neto)), der(x.capital ? n2(x.capital) : ''), { ...der(n2(x.totalNeto)), bold: true }])),
    fila(['', 'Total', der(n2(r.interesBruto)), der(n2(r.irTotal)), der(n2(r.interesNeto)), der(n2(r.monto)), der(n2(r.totalNeto))], { bold: true, fillColor: C.fondo }),
  ];
  const cupones = r.filas.length === 1 ? '1 cupón' : `${r.filas.length} cupones iguales`;
  const contenido = [
    { text: `Estimado(a) ${d.nombre.trim() || 'inversionista'}:`, fontSize: 12, bold: true, color: C.marino, margin: [0, 2, 0, 4] },
    { text: 'En atención a su solicitud, le presentamos la simulación de cronograma de pagos considerando las siguientes características:', fontSize: 9, color: C.tinta, lineHeight: 1.3 },
    ...seccion('Condiciones', [
      filaDatos([dato('Producto', PRODUCTOS[d.producto], 4), dato('Monto a invertir', m(r.monto), 4), dato('Plazo', r.plazoMeses >= 18 ? `${plazo} (${r.diasPlazo} días calendario)` : plazo, 4)]),
      filaDatos([dato('Pago de intereses', r.frecuencia.label, 4), dato('Fecha de inicio (emisión)', fmtFecha(r.emision), 4), dato('Fecha de vencimiento', fmtFecha(r.vencimiento), 4)]),
      filaDatos([dato('Tasa nominal anual', tasa, 4), dato('Tipo de inversionista', r.tipo === 'otro' ? 'Otro' : TIPOS_INVERSIONISTA[r.tipo], 4), dato('Retención del Impuesto a la Renta', r.tasaIR ? `${irTxt(r.tasaIR)} de cada cupón` : 'Sin retención', 4)]),
    ]),
    ...seccion('Resumen', [{
      table: { widths: ['*', '*'], body: [[cifra('Cupón neto', m(r.cuponNeto), `${cupones}${r.tasaIR ? `, después de la retención de IR (${irTxt(r.tasaIR)})` : ', sin retención de IR'}`, true), cifra('Ganancia total neta', m(r.interesNeto), `intereses en todo el plazo${r.tasaIR ? ', después de la retención de IR' : ''}`)]] },
      layout: 'noBorders', margin: [0, 4, 0, 2],
    }]),
    ...seccion(`Cronograma de pagos, en ${d.moneda === 'USD' ? 'dólares' : 'soles'}`, [{ unbreakable: false, stack: [{
      table: { headerRows: 1, dontBreakRows: true, widths: [22, 108, '*', '*', '*', '*', '*'], body: cuerpo },
      layout: { hLineWidth: (i) => (i === 0 ? 0 : 0.5), vLineWidth: () => 0, hLineColor: () => C.linea, paddingLeft: () => 3, paddingRight: () => 3, paddingTop: () => 0, paddingBottom: () => 0 },
    }] }]),
    nota(AVISO_SIMULACION, [0, 14, 0, 0]),
  ];
  return marcoDoc({ titulo: 'Simulación de cronograma de pagos', info: { title: 'Simulación de cronograma de pagos', subject: 'Simulación de renta fija' }, contenido });
}
export async function descargarSimulacion(s) {
  const def = await construirSimulacion(s);
  const nombre = (s.d.nombre || 'Inversionista').normalize('NFD').replace(/\p{M}/gu, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '');
  pdfMake.createPdf(def).download(`GF_Simulacion_${nombre}_${s.r.emision}.pdf`);
}
