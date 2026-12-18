// Definición de la Ficha de Registro de Cliente – Persona Natural.
// Este archivo controla a la vez el formulario web, la validación y el PDF.
// Tipos de campo: text, email, tel, celular (código de país + número), date, number, select, radio, checks, checkbox,
// textarea, repeater, note. `w` = ancho en columnas (de 12). `showIf(d, fila)` controla la visibilidad.
// `req` = obligatorio (booleano o función). Los campos con `crs` / `ubo` alimentan esos reportes.

import { provinciasDe, distritosDe } from './catalogos.js';
import { validarCelular } from './prefijos.js';
import { PAISES, NACIONALIDADES, DEPARTAMENTOS_PE, TIPOS_DOC, SI_NO, BANCOS, MONEDAS } from './catalogos.js';

const esPeru = (v) => v === 'PE';
// Solo se registran mayores de edad: no se recopilan datos de menores (D.S. 016-2024-JUS, arts. 22 y 23)
const esMayor = (v) => { const limite = new Date(); limite.setFullYear(limite.getFullYear() - 18); return v <= limite.toISOString().slice(0, 10); };
// Documento de identidad: el DNI son 8 números; los demás documentos admiten letras.
const reglaDocumento = (tipo) => ({
  soloDigitos: (d, f) => tipo(d, f) === 'DNI', digitos: (d, f) => (tipo(d, f) === 'DNI' ? 8 : null),
  validar: (v, d, f) => (tipo(d, f) === 'DNI' && !/^\d{8}$/.test(v) ? 'El DNI tiene 8 dígitos' : null),
});
const casado = (d) => ['casado', 'conviviente'].includes(d.estado_civil);

export const PEP_CATEGORIAS = [
  'Presidentes, jefes de Estado o cargos similares.',
  'Presidente del Consejo de Ministros, ministros, viceministros y secretarios generales.',
  'Gobernadores, alcaldes, vicegobernadores, regidores y gerentes de gobiernos regionales y locales.',
  'Congresistas o miembros del parlamento y de la oficialía mayor del Congreso.',
  'Jueces y fiscales supremos, superiores y especializados; altos cargos del Poder Judicial y del Ministerio Público.',
  'Altos mandos de las Fuerzas Armadas y de la Policía Nacional.',
  'Gerentes y directores de empresas con participación estatal mayoritaria.',
  'Máxima autoridad, directores y asesores de entidades públicas, reguladores y organismos autónomos.',
  'Embajadores, cónsules y ministros plenipotenciarios.',
  'Funcionarios de contrataciones del Estado y responsables de tesorería, presupuesto, finanzas y logística del sector público.',
  'Máxima autoridad y directores de organismos internacionales.',
  'Fundadores, directivos, representantes legales, contador, tesorero y candidatos de partidos políticos.',
  'Colaboradores directos de las personas anteriores con capacidad de decisión.',
];

export const ESTADO_CIVIL = [
  { value: 'soltero', label: 'Soltero(a)' },
  { value: 'casado', label: 'Casado(a)' },
  { value: 'conviviente', label: 'Unión de hecho' },
  { value: 'divorciado', label: 'Divorciado(a)' },
  { value: 'viudo', label: 'Viudo(a)' },
];

export const soloAhorro = (d) => Array.isArray(d.perfil_experiencia) && d.perfil_experiencia.includes('solo_ahorro');
export const PERFIL_PREGUNTAS = ['perfil_horizonte', 'perfil_experiencia', 'perfil_conocimiento', 'perfil_porcentaje'];
// Puntaje de experiencia: el nivel más alto entre lo marcado.
const PUNTOS_EXPERIENCIA = { solo_ahorro: 1, plazo_fijo: 2, fondos_mutuos: 2, factoring: 3, prestamos_garantia: 3, bonos_acciones: 3, derivados_extranjero: 4 };
const puntosPregunta = (d, k) => (k === 'perfil_experiencia'
  ? Math.max(0, ...(Array.isArray(d[k]) ? d[k] : []).map((x) => PUNTOS_EXPERIENCIA[x] || 0))
  : Number(d[k] || 0));
export const TIPO_CAMBIO = 3.4; // soles por dólar, para convertir ingresos en US$
export function ingresoSoles(d) {
  if (d.ingreso_mensual === '' || d.ingreso_mensual == null) return null;
  const v = Number(d.ingreso_mensual);
  return d.moneda_ingresos === 'USD' ? Math.round(v * TIPO_CAMBIO * 100) / 100 : v;
}

// Hojas del formulario público (paso a paso). Cada hoja agrupa varias secciones.
export const HOJAS = [
  { titulo: 'Datos personales', secciones: ['titular', 'domicilio', 'conyuge'] },
  { titulo: 'Actividad y patrimonio', secciones: ['actividad', 'fondos'] },
  { titulo: 'Tu perfil de inversionista', secciones: ['perfil'] },
  { titulo: 'Información tributaria y PEP', secciones: ['fiscal', 'pep'] },
  { titulo: 'Declaraciones y firma', secciones: ['declaraciones'] },
];

// Una cuenta bancaria compartida no se registra en la inversión individual: va en la mancomunada.
export const CUENTA_COMPARTIDA = 'Una cuenta mancomunada no se registra aquí: agrégala desde tu inversión mancomunada';
const CUENTA_COMPARTIDA_NOTA = 'Esta cuenta no se puede registrar en tu inversión individual, que solo admite cuentas a tu nombre. Si es una cuenta mancomunada, regístrala desde tu plataforma en "Agregar inversión mancomunada" (o en "Modificar datos de la inversión" si ya la tienes). Aquí indica una cuenta solo a tu nombre.';
export const hayCuentaCompartida = (d) => d.tipo_titularidad !== 'mancomunada' && (d.cuentas_bancarias || []).some((c) => c.solo_titular === 'no');

export const SECCIONES = [
  {
    id: 'titular',
    titulo: 'Datos personales del titular',
    campos: [
      { id: 'apellido_paterno', label: 'Apellido paterno', type: 'text', w: 4, req: true },
      { id: 'apellido_materno', label: 'Apellido materno', type: 'text', w: 4, req: true },
      { id: 'nombres', label: 'Nombres', type: 'text', w: 4, req: true },
      { id: 'tipo_documento', label: 'Tipo de documento', type: 'select', options: TIPOS_DOC, w: 3, req: true },
      { id: 'tipo_documento_otro', label: 'Especifique el documento', type: 'text', w: 3, req: true, showIf: (d) => d.tipo_documento === 'OTRO' },
      { id: 'numero_documento', label: 'N° de documento', type: 'text', w: 3, req: true, ...reglaDocumento((d) => d.tipo_documento) },
      { id: 'tiene_ruc', label: '¿Cuenta con RUC?', type: 'radio', w: 6, req: true, options: [{ value: 'si', label: 'Sí tengo RUC' }, { value: 'no', label: 'No tengo RUC' }] },
      { id: 'ruc', label: 'RUC', type: 'text', w: 6, req: true, showIf: (d) => d.tiene_ruc === 'si', soloDigitos: true, digitos: 11, pattern: /^\d{11}$/, patternMsg: 'El RUC tiene 11 dígitos' },
      {
        id: 'tiene_rut', label: '¿Cuenta con RUT?', type: 'radio', w: 6, req: true, options: [{ value: 'si', label: 'Sí tengo RUT' }, { value: 'no', label: 'No tengo RUT' }],
        help: 'El RUT es el Registro Único de Titulares de CAVALI. Lo tiene si ha invertido antes en la Bolsa de Valores de Lima.',
      },
      { id: 'rut', label: 'RUT', type: 'text', w: 6, req: true, showIf: (d) => d.tiene_rut === 'si' },
      { id: 'fecha_nacimiento', label: 'Fecha de nacimiento', type: 'date', w: 3, req: true, validar: (v) => (v < '1900' ? 'Revisa el año' : esMayor(v) ? null : 'Debes ser mayor de 18 años') },
      { id: 'pais_nacimiento', label: 'País de nacimiento', type: 'select', options: PAISES, w: 4, req: true, def: 'PE' },
      { id: 'ciudad_nacimiento', label: 'Ciudad (departamento) de nacimiento', type: 'select', options: DEPARTAMENTOS_PE, w: 4, req: true, showIf: (d) => !d.pais_nacimiento || esPeru(d.pais_nacimiento) },
      { id: 'ciudad_nacimiento_ext', label: 'Ciudad de nacimiento', type: 'text', w: 4, req: true, showIf: (d) => d.pais_nacimiento && !esPeru(d.pais_nacimiento) },
      { id: 'id_tributario_pais_natal', label: 'N° de identificación tributaria en su país de nacimiento', type: 'text', w: 4, req: true, showIf: (d) => d.pais_nacimiento && !esPeru(d.pais_nacimiento) },
      { id: 'nacionalidad', label: 'Nacionalidad', type: 'select', options: NACIONALIDADES, w: 4, req: true, def: 'PE' },
      { id: 'tiene_otras_nacionalidades', label: '¿Tiene otra(s) nacionalidad(es)?', type: 'radio', options: SI_NO, w: 4, req: true },
      {
        id: 'otras_nacionalidades', label: 'Otras nacionalidades', type: 'repeater', w: 12, min: 1, addLabel: 'Agregar nacionalidad',
        showIf: (d) => d.tiene_otras_nacionalidades === 'si',
        campos: [
          { id: 'pais', label: 'Nacionalidad', type: 'select', options: NACIONALIDADES, w: 4, req: true },
          { id: 'tipo_documento', label: 'Tipo de documento', type: 'text', w: 4 },
          { id: 'numero_documento', label: 'N° de documento', type: 'text', w: 4 },
        ],
      },
      { id: 'estado_civil', label: 'Estado civil', type: 'radio', options: ESTADO_CIVIL, w: 12, req: true, help: 'Información requerida por el Reglamento del D. Leg. N° 1372 sobre beneficiarios finales (D.S. N° 003-2019-EF).' },
      { id: 'celular', label: 'Celular', type: 'celular', w: 6, req: true, validar: validarCelular },
      { id: 'telefono_fijo', label: 'Teléfono fijo', type: 'tel', w: 6 },
      { id: 'email', label: 'Correo electrónico', type: 'email', w: 8, req: true },
    ],
  },
  {
    id: 'domicilio',
    titulo: 'Domicilio y residencia',
    campos: [
      {
        id: 'residente_peru', label: '¿Es domiciliado o no domiciliado en el Perú?', type: 'radio', w: 12, req: true,
        options: [{ value: 'si', label: 'Domiciliado' }, { value: 'no', label: 'No domiciliado' }],
        // Al cambiar la condición, ajusta el país de residencia para no dejar Perú en un no domiciliado.
        alCambiar: (d) => {
          if (d.residente_peru === 'no' && esPeru(d.pais_residencia)) { d.pais_residencia = ''; return ['pais_residencia']; }
          if (d.residente_peru === 'si' && !d.pais_residencia) { d.pais_residencia = 'PE'; return ['pais_residencia']; }
          return [];
        },
        help: 'Según el art. 7 de la Ley del Impuesto a la Renta (D.S. N° 179-2004-EF), una persona natural es domiciliada cuando permanece en el Perú más de 183 días calendario dentro de un periodo cualquiera de 12 meses. Es no domiciliada si no supera ese plazo.',
      },
      {
        id: 'pais_residencia', label: 'País de residencia', type: 'select', options: PAISES, w: 6, req: true, def: 'PE',
        validar: (v, d) => (d.residente_peru === 'no' && esPeru(v) ? 'Si no eres domiciliado, indica tu país de residencia en el extranjero' : null),
      },
      { id: 'note_no_domiciliado', type: 'note', w: 12, text: 'Como no domiciliado, registra tu dirección en el país donde resides. Si también tienes una dirección en el Perú, puedes agregarla al final como dirección de contacto.', showIf: (d) => d.residente_peru === 'no' },
      { id: 'departamento', label: 'Departamento', type: 'select', options: DEPARTAMENTOS_PE, w: 4, req: true, showIf: (d) => esPeru(d.pais_residencia) },
      { id: 'provincia', label: 'Provincia', type: 'select', options: (d) => provinciasDe(d.departamento), w: 4, req: true, showIf: (d) => esPeru(d.pais_residencia) },
      { id: 'distrito', label: 'Distrito', type: 'select', options: (d) => distritosDe(d.departamento, d.provincia), w: 4, req: true, showIf: (d) => esPeru(d.pais_residencia) },
      {
        id: 'tipo_via', label: 'Tipo de vía', type: 'select', w: 4, req: true, showIf: (d) => esPeru(d.pais_residencia),
        options: ['Avenida', 'Jirón', 'Calle', 'Pasaje', 'Malecón', 'Carretera', 'Prolongación', 'Otro'].map((v) => ({ value: v, label: v })),
      },
      { id: 'direccion', label: 'Dirección (nombre de la vía, número, interior, urbanización)', type: 'text', w: 8, req: true, showIf: (d) => esPeru(d.pais_residencia) },
      { id: 'direccion_extranjero', label: 'Dirección (calle, número, departamento o apartamento)', type: 'text', w: 12, req: true, showIf: (d) => d.pais_residencia && !esPeru(d.pais_residencia) },
      { id: 'region_extranjero', label: 'Estado / provincia / región', type: 'text', w: 4, req: true, showIf: (d) => d.pais_residencia && !esPeru(d.pais_residencia) },
      { id: 'ciudad_extranjero', label: 'Ciudad', type: 'text', w: 4, req: true, showIf: (d) => d.pais_residencia && !esPeru(d.pais_residencia) },
      { id: 'codigo_postal', label: 'Código postal', type: 'text', w: 4, showIf: (d) => !!d.pais_residencia },
      { id: 'direccion_contacto_peru', label: 'Dirección de contacto en el Perú', type: 'text', w: 8, showIf: (d) => d.residente_peru === 'no' },
    ],
  },
  {
    id: 'conyuge',
    titulo: 'Datos del cónyuge o conviviente',
    showIf: casado,
    campos: [
      { id: 'conyuge_nombre', label: 'Apellidos y nombres', type: 'text', w: 12, req: true },
      { id: 'conyuge_tipo_documento', label: 'Tipo de documento', type: 'select', options: TIPOS_DOC, w: 3, req: true },
      { id: 'conyuge_numero_documento', label: 'N° de documento', type: 'text', w: 3, req: true, ...reglaDocumento((d) => d.conyuge_tipo_documento) },
      { id: 'conyuge_fecha_nacimiento', label: 'Fecha de nacimiento', type: 'date', w: 3, req: true },
      { id: 'conyuge_nacionalidad', label: 'Nacionalidad', type: 'select', options: NACIONALIDADES, w: 3, def: 'PE', req: true },
      {
        id: 'regimen_patrimonial', label: 'Régimen patrimonial', type: 'radio', w: 8, req: (d) => d.estado_civil === 'casado',
        options: [
          { value: 'gananciales', label: 'Sociedad de gananciales' },
          { value: 'separacion', label: 'Separación de patrimonios' },
        ],
      },
      { id: 'fecha_matrimonio', label: 'Fecha de matrimonio / unión', type: 'date', w: 4 },
    ],
  },
  {
    id: 'actividad',
    titulo: 'Actividad económica e instrucción',
    campos: [
      {
        id: 'situacion_laboral', label: 'Tipo de actividad', type: 'select', w: 12, req: true,
        options: [
          { value: 'dependiente', label: 'Dependiente' },
          { value: 'independiente', label: 'Independiente' },
          { value: 'empresario', label: 'Empresario / accionista' },
          { value: 'jubilado', label: 'Jubilado / pensionista' },
          { value: 'no_labora', label: 'No labora' },
        ],
      },
      {
        id: 'grado_instruccion', label: 'Grado de instrucción', type: 'select', w: 4, req: true,
        options: ['Primaria', 'Secundaria', 'Técnica', 'Universitaria', 'Postgrado'].map((v) => ({ value: v, label: v })),
      },
      { id: 'ocupacion', label: 'Profesión / ocupación', type: 'text', w: 8, req: true },
      { id: 'centro_trabajo', label: 'Centro de trabajo / empresa', type: 'text', w: 6, showIf: (d) => d.situacion_laboral !== 'no_labora', req: (d) => ['dependiente', 'empresario'].includes(d.situacion_laboral) },
      { id: 'ruc_empleador', label: 'RUC de la empresa', type: 'text', w: 3, showIf: (d) => d.situacion_laboral !== 'no_labora', soloDigitos: true, digitos: 11, pattern: /^\d{11}$/, patternMsg: 'El RUC tiene 11 dígitos' },
      { id: 'cargo', label: 'Cargo', type: 'text', w: 3, showIf: (d) => d.situacion_laboral !== 'no_labora' },
      { id: 'actividad_empresa', label: 'Actividad económica / giro de la empresa', type: 'text', w: 8, showIf: (d) => d.situacion_laboral !== 'no_labora' },
      {
        id: 'tiempo_laborando', label: 'Tiempo laborando', type: 'select', w: 4, showIf: (d) => !['no_labora', 'jubilado'].includes(d.situacion_laboral),
        options: ['Menos de 1 año', 'De 1 a 3 años', 'De 3 a 5 años', 'Más de 5 años'].map((v) => ({ value: v, label: v })),
      },
      { id: 'note_jubilado', type: 'note', w: 12, text: 'Si es jubilado o pensionista, consigne los datos de su último centro laboral o última actividad económica.', showIf: (d) => d.situacion_laboral === 'jubilado' },
    ],
  },
  {
    id: 'fondos',
    titulo: 'Origen de fondos y patrimonio',
    campos: [
      {
        id: 'origen_fondos_lugar', label: 'Sus ingresos provienen principalmente de actividades realizadas', type: 'radio', w: 12, req: true,
        options: [
          { value: 'peru', label: 'En el Perú' },
          { value: 'extranjero', label: 'En el extranjero' },
          { value: 'ambos', label: 'Ambos' },
        ],
      },
      { id: 'origen_fondos_paises', label: 'Principales países de origen de los fondos', type: 'text', w: 12, req: true, showIf: (d) => ['extranjero', 'ambos'].includes(d.origen_fondos_lugar) },
      {
        id: 'fuentes_fondos', label: 'Fuente de los fondos a invertir', type: 'checks', w: 12, req: true,
        options: [
          'Remuneraciones', 'Ahorros', 'Herencia', 'Préstamos bancarios', 'Préstamos de terceros',
          'Utilidades / dividendos', 'Venta de inmuebles u otros activos', 'Venta de activos financieros',
          'Cancelación de depósitos', 'Rescate de fondos mutuos', 'Otros',
        ].map((v) => ({ value: v, label: v })),
      },
      { id: 'fuentes_fondos_otros', label: 'Especifique otras fuentes', type: 'text', w: 12, req: true, showIf: (d) => (d.fuentes_fondos || []).includes('Otros') },
      {
        id: 'ingreso_rango', label: 'Ingreso mensual bruto aproximado (en soles)', type: 'radio', w: 12, req: true,
        help: `Total de tus ingresos de un mes típico antes de impuestos y descuentos (sueldo, honorarios, alquileres u otros). Si los recibes en dólares, conviértelos con TC ${TIPO_CAMBIO}.`,
        options: [
          { value: 'hasta_5k', label: 'Hasta S/ 5,000' },
          { value: '5k_10k', label: 'De S/ 5,000 a S/ 10,000' },
          { value: '10k_20k', label: 'De S/ 10,000 a S/ 20,000' },
          { value: '20k_50k', label: 'De S/ 20,000 a S/ 50,000' },
          { value: 'mas_50k', label: 'Más de S/ 50,000' },
        ],
      },
      {
        id: 'patrimonio_rango', label: 'Patrimonio total estimado (en soles)', type: 'radio', w: 12, req: true,
        help: `Inmuebles, vehículos, ahorros, inversiones y otros activos, menos deudas. En sociedad de gananciales incluya los bienes propios y comunes. Si tiene bienes en dólares, conviértalos con TC ${TIPO_CAMBIO}.`,
        options: [
          { value: 'hasta_100k', label: 'Hasta S/ 100 mil' },
          { value: '100k_250k', label: 'De S/ 100 mil a S/ 250 mil' },
          { value: '250k_500k', label: 'De S/ 250 mil a S/ 500 mil' },
          { value: '500k_1m', label: 'De S/ 500 mil a S/ 1 millón' },
          { value: 'mas_1m', label: 'Más de S/ 1 millón' },
        ],
      },
      { id: 'tiene_casa_propia', label: 'Casa propia', type: 'radio', options: SI_NO, w: 4, req: true },
      { id: 'tiene_automovil', label: 'Automóvil', type: 'radio', options: SI_NO, w: 4, req: true },
      { id: 'tiene_otros_inmuebles', label: 'Otros inmuebles', type: 'radio', options: SI_NO, w: 4, req: true },
    ],
  },
  // ---- Apertura de cuenta (grupo 'cuenta'): se llena desde la plataforma, ya con la ficha de cliente enviada.
  {
    id: 'titularidad',
    grupo: 'cuenta',
    titulo: 'Titularidad de la inversión',
    campos: [
      {
        id: 'tipo_titularidad', label: 'Tipo de inversión', type: 'radio', w: 12, req: true, def: 'mancomunada',
        options: [
          { value: 'individual', label: 'Individual: solo a mi nombre' },
          { value: 'mancomunada', label: 'Mancomunada: con otra u otras personas' },
        ],
      },
      {
        id: 'tipo_mancomunada', label: 'Forma de disposición', type: 'radio', w: 12, req: true, showIf: (d) => d.tipo_titularidad === 'mancomunada',
        options: [
          { value: 'Y', label: 'Conjunta (Y): firman todos' },
          { value: 'O', label: 'Indistinta (O): firma cualquiera' },
        ],
      },
      {
        id: 'porcentaje_titular', label: 'Tu % de participación', type: 'number', w: 4,
        showIf: (d) => d.tipo_titularidad === 'mancomunada',
        req: (d) => participacion(d).alguno, porDefecto: pctPorDefecto,
        help: 'Si nadie indica un porcentaje, se entiende que todos participan en partes iguales.',
        validar: (v, d) => { const p = participacion(d); return p.alguno && Math.abs(p.suma - 100) > 0.01 ? `Los porcentajes deben sumar 100 % (hoy suman ${p.suma} %)` : null; },
      },
      {
        id: 'reparto_participacion', label: 'Reparto de la participación', type: 'computed', w: 8,
        showIf: (d) => d.tipo_titularidad === 'mancomunada',
        calc: (d) => { const p = participacion(d); return p.alguno ? `Suma de porcentajes: ${p.suma} %` : `Partes iguales: ${p.igual.toLocaleString('es-PE')} % cada uno (${p.n} titulares)`; },
      },
      {
        id: 'cotitulares', label: 'Demás titulares', type: 'repeater', w: 12, min: 1, addLabel: 'Agregar otro titular',
        help: 'Cada titular debe estar registrado como cliente de Global Funding, con su propia ficha, y confirmar su participación desde su plataforma. Hasta entonces, la inversión quedará pendiente.',
        showIf: (d) => d.tipo_titularidad === 'mancomunada',
        campos: [
          { id: 'tipo_documento', label: 'Tipo de documento', type: 'select', options: TIPOS_DOC, w: 3, req: true },
          { id: 'numero_documento', label: 'N° de documento', type: 'text', w: 3, req: true, ...reglaDocumento((d, f) => f?.tipo_documento) },
          { id: 'nombre', label: 'Apellidos y nombres', type: 'text', w: 6, req: true },
          { id: 'email', label: 'Correo con el que se registró', type: 'email', w: 6, req: true },
          { id: 'relacion', label: 'Relación contigo', type: 'select', w: 3, req: true, options: ['Cónyuge o conviviente', 'Hijo(a)', 'Padre o madre', 'Hermano(a)', 'Otro familiar', 'Socio(a)', 'Otra'].map((v) => ({ value: v, label: v })) },
          { id: 'porcentaje', label: '% de participación', type: 'number', w: 3, req: (d) => participacion(d).alguno, porDefecto: pctPorDefecto },
        ],
      },
    ],
  },
  {
    id: 'apoderado',
    grupo: 'ambos', // en la ficha (cuenta individual inicial) y en la apertura de cuentas mancomunadas
    titulo: 'Apoderado',
    campos: [
      { id: 'tiene_apoderado', label: '¿Actuará un apoderado en esta inversión?', type: 'radio', w: 12, req: true, def: 'no', options: [{ value: 'no', label: 'No, la manejaré yo' }, { value: 'si', label: 'Sí, actuará un apoderado' }] },
      { id: 'apoderado_nombre', showIf: conApoderado, label: 'Apellidos y nombres', type: 'text', w: 12, req: true },
      { id: 'apoderado_tipo_documento', showIf: conApoderado, label: 'Tipo de documento', type: 'select', options: TIPOS_DOC, w: 3, req: true },
      { id: 'apoderado_numero_documento', showIf: conApoderado, label: 'N° de documento', type: 'text', w: 3, req: true, ...reglaDocumento((d) => d.apoderado_tipo_documento) },
      { id: 'apoderado_fecha_nacimiento', showIf: conApoderado, label: 'Fecha de nacimiento', type: 'date', w: 3, req: true },
      { id: 'apoderado_nacionalidad', showIf: conApoderado, label: 'Nacionalidad', type: 'select', options: NACIONALIDADES, w: 3, def: 'PE', req: true },
      { id: 'apoderado_pais_residencia', showIf: conApoderado, label: 'País de residencia', type: 'select', options: PAISES, w: 4, def: 'PE', req: true },
      { id: 'apoderado_direccion', showIf: conApoderado, label: 'Domicilio', type: 'text', w: 8, req: true },
      { id: 'apoderado_celular', showIf: conApoderado, label: 'Celular', type: 'celular', w: 6, req: true, validar: validarCelular },
      { id: 'apoderado_email', showIf: conApoderado, label: 'Correo electrónico', type: 'email', w: 6, req: true },
      { id: 'apoderado_partida', showIf: conApoderado, label: 'Partida registral del poder', type: 'text', w: 4, req: true },
      { id: 'apoderado_asiento', showIf: conApoderado, label: 'N° de asiento', type: 'text', w: 4 },
      { id: 'apoderado_oficina_registral', showIf: conApoderado, label: 'Oficina registral', type: 'text', w: 4, req: true },
      { id: 'apoderado_poder_archivo', showIf: conApoderado, label: 'Copia del poder', type: 'file', w: 12, accept: 'application/pdf,image/*', help: 'Adjunta el poder en PDF o una foto legible (máx. 5 MB).' },
    ],
  },
  {
    id: 'perfil',
    titulo: 'Perfil del inversionista',
    intro: 'Sus respuestas describen sus objetivos, su experiencia y su tolerancia al riesgo, y se registran como parte de esta ficha. El perfil resultante es referencial.',
    campos: [
      {
        id: 'objetivo_inversion', label: '¿Cuál es el objetivo principal de su inversión?', type: 'radio', w: 12, req: true,
        options: [
          { value: 'preservar', label: 'Proteger mi capital' },
          { value: 'ingresos', label: 'Recibir rendimientos de forma periódica' },
          { value: 'crecimiento', label: 'Hacer crecer mi capital en el tiempo' },
        ],
      },
      {
        id: 'perfil_horizonte', label: '¿Por cuánto tiempo puede mantener su dinero invertido sin necesitarlo?', type: 'radio', w: 12, req: true,
        options: [
          { value: '1', label: 'Hasta 3 meses' },
          { value: '2', label: 'Hasta 12 meses' },
          { value: '3', label: 'Hasta 3 años' },
          { value: '4', label: 'Más de 3 años' },
        ],
      },
      {
        id: 'perfil_experiencia', label: '¿En qué has invertido antes? Puedes marcar más de una opción.', type: 'checks', w: 12, req: true,
        // Si solo ahorró, su experiencia invirtiendo es "Ninguna" (la pregunta de años se salta).
        alCambiar: (d) => { if (soloAhorro(d)) { d.perfil_conocimiento = '1'; return ['perfil_conocimiento']; } return []; },
        options: [
          { value: 'solo_ahorro', label: 'Solo ahorré, no invertí', exclusiva: true },
          { value: 'plazo_fijo', label: 'Depósito a plazo fijo' },
          { value: 'fondos_mutuos', label: 'Fondos mutuos o de inversión' },
          { value: 'factoring', label: 'Factoring' },
          { value: 'prestamos_garantia', label: 'Préstamos con garantía' },
          { value: 'bonos_acciones', label: 'Bonos o acciones' },
          { value: 'derivados_extranjero', label: 'Derivados, divisas o inversiones en el extranjero' },
        ],
      },
      {
        id: 'perfil_conocimiento', label: '¿Cuántos años de experiencia tiene invirtiendo?', type: 'radio', w: 12, req: true,
        options: [
          { value: '1', label: 'Ninguna' },
          { value: '2', label: 'Menos de 1 año' },
          { value: '3', label: 'Entre 1 y 3 años' },
          { value: '4', label: 'Más de 3 años' },
        ],
      },
      {
        id: 'perfil_porcentaje', label: '¿Qué parte de tu patrimonio quieres invertir?', type: 'radio', w: 12, req: true,
        options: [
          { value: '1', label: 'Más del 50 %' },
          { value: '2', label: 'Entre 25 % y 50 %' },
          { value: '3', label: 'Entre 10 % y 25 %' },
          { value: '4', label: 'Menos del 10 %' },
        ],
      },
      { id: 'perfil_resultado', label: 'Perfil referencial', type: 'computed', w: 12, calc: (d) => calcularPerfil(d)?.perfil, vacio: 'Responda las preguntas anteriores' },
      { id: 'note_perfil_referencial', type: 'note', w: 12, text: 'Este perfil es referencial. No constituye asesoría ni una recomendación de inversión personalizada, y no reemplaza la evaluación propia del inversionista antes de invertir.' },
    ],
  },
  {
    id: 'inversion',
    grupo: 'ambos', // en la ficha (cuenta individual inicial) y en la apertura de cuentas mancomunadas
    titulo: 'Inversión prevista',
    campos: [
      { id: 'moneda_inversion', label: 'Moneda(s) de inversión', type: 'checks', options: MONEDAS, w: 12, req: true },
      { id: 'monto_pen', label: 'Monto estimado a invertir en soles (S/)', type: 'number', w: 6, showIf: (d) => (d.moneda_inversion || []).includes('PEN') },
      { id: 'monto_usd', label: 'Monto estimado a invertir en dólares (US$)', type: 'number', w: 6, showIf: (d) => (d.moneda_inversion || []).includes('USD') },
    ],
  },
  {
    id: 'cuentas',
    grupo: 'ambos', // en la ficha (cuenta individual inicial) y en la apertura de cuentas mancomunadas
    titulo: 'Cuentas bancarias para pagos',
    // Singular en la ficha (inversión individual); plural en la inversión mancomunada.
    intro: (d) => (d?.tipo_titularidad === 'mancomunada'
      ? 'Las cuentas bancarias deben estar a nombre de los titulares de la inversión. Se usarán para los pagos de rendimientos y de capital que correspondan a sus inversiones.'
      : 'Las cuentas bancarias deben estar a nombre del titular. Se usarán para los pagos de rendimientos y de capital que correspondan a sus inversiones.'),
    campos: [
      { id: 'info_cuentas_titular', type: 'info', w: 12, titulo: 'Las cuentas bancarias deben estar a nombre del titular', text: 'No aceptamos cuentas de terceros, aunque sean de familiares. Las usaremos para los pagos de rendimientos y de capital que correspondan. Los estados de cuenta llegarán solo al correo registrado.', showIf: (d) => d.tipo_titularidad !== 'mancomunada' },
      { id: 'info_cuentas_titulares', type: 'info', w: 12, titulo: 'Las cuentas bancarias deben estar a nombre de los titulares', text: 'No aceptamos cuentas de terceros, aunque sean de familiares. Las usaremos para los pagos de rendimientos y de capital que correspondan. Los estados de cuenta llegarán solo al correo registrado.', showIf: (d) => d.tipo_titularidad === 'mancomunada' },
      {
        id: 'cuentas_bancarias', label: 'Cuentas bancarias', type: 'repeater', w: 12, min: 1, addLabel: 'Agregar cuenta',
        campos: [
          { id: 'banco', label: 'Banco', type: 'select', options: BANCOS, w: 4, req: true },
          { id: 'moneda', label: 'Moneda', type: 'select', options: MONEDAS, w: 2, req: true },
          {
            id: 'tipo_cuenta', label: 'Tipo', type: 'select', w: 2, req: true,
            options: [
              { value: 'ahorros', label: 'Ahorros' },
              { value: 'corriente', label: 'Corriente' },
            ],
          },
          {
            id: 'numero_cuenta', label: 'N° de cuenta (solo números)', type: 'text', w: 4, req: true,
            // Solo números, sin guiones ni espacios (como el CCI). Las del exterior pueden llevar letras (p. ej. IBAN).
            soloDigitos: (d, f) => ((f?.banco || '').startsWith('Otro') ? 'alfanumerico' : true),
            validar: (v, d, f) => ((f?.banco || '').startsWith('Otro') ? (/^[0-9A-Za-z]+$/.test(v) ? null : 'Solo letras y números, sin guiones ni espacios') : (/^\d+$/.test(v) ? null : 'Solo números, sin guiones ni espacios')),
          },
          { id: 'cci', label: 'CCI (20 dígitos)', type: 'text', w: 6, soloDigitos: true, digitos: 20, req: (d, f) => !(f.banco || '').startsWith('Otro'), pattern: /^\d{20}$/, patternMsg: 'El CCI tiene 20 dígitos' },
          { id: 'swift', label: 'SWIFT / ABA (cuentas del exterior)', type: 'text', w: 6, showIf: (d, f) => (f.banco || '').startsWith('Otro') },
          // Solo en la inversión individual (ficha y Actualizar mis datos): una cuenta compartida va en la mancomunada.
          {
            id: 'solo_titular', label: '¿La cuenta está solo a su nombre?', type: 'radio', w: 12, req: true,
            showIf: (d) => d.tipo_titularidad !== 'mancomunada',
            options: [{ value: 'si', label: 'Sí, solo a mi nombre' }, { value: 'no', label: 'No, es mancomunada (con otra persona)' }],
            validar: (v) => (v === 'no' ? CUENTA_COMPARTIDA : null),
          },
          { id: 'note_cuenta_compartida', type: 'note', w: 12, text: CUENTA_COMPARTIDA_NOTA, showIf: (d, f) => d.tipo_titularidad !== 'mancomunada' && f.solo_titular === 'no' },
        ],
      },
      { id: 'note_eecc', type: 'note', w: 12, text: 'Los estados de cuenta y comunicaciones se enviarán únicamente al correo electrónico registrado.' },
    ],
  },
  {
    id: 'aceptacion',
    grupo: 'cuenta',
    titulo: 'Aceptación',
    campos: [
      {
        id: 'acepta_anexo', type: 'checkbox', w: 12, req: true, showIf: (d) => !d.modificando,
        label: 'Acepto agregar esta inversión mancomunada en Global Funding y que sus datos se incorporen como anexo a mi ficha de registro de cliente, conforme a la autorización que otorgué al registrarme. Declaro que la información de este anexo es exacta y verdadera.',
      },
      {
        // Solo al modificar una mancomunada ya aceptada (d.modificando lo pone la pantalla; no se guarda).
        id: 'acepta_cambio', type: 'checkbox', w: 12, req: true, showIf: (d) => !!d.modificando,
        label: 'Propongo modificar los datos de esta inversión mancomunada y que el cambio se incorpore como anexo a la ficha de registro de cliente de cada titular. Entiendo que se aplicará solo cuando todos los titulares lo acepten desde su plataforma. Declaro que la información es exacta y verdadera.',
      },
      { id: 'info_codigo', type: 'info', w: 12, titulo: 'Confirmarás desde tu plataforma', text: 'Al confirmar, quedará registrada tu aceptación con tu usuario, fecha y hora, sin necesidad de volver a firmar tu ficha.' },
    ],
  },
  {
    id: 'fiscal',
    titulo: 'Residencia fiscal (CRS) y FATCA',
    intro: 'Declaración jurada de residencia fiscal según el Decreto Supremo N° 256-2018-EF (intercambio automático de información financiera con SUNAT).',
    campos: [
      { id: 'otra_residencia_fiscal', type: 'radio', options: SI_NO, w: 12, req: true, alFinal: true, label: '¿Eres residente fiscal en algún país distinto al Perú?', help: 'Por ejemplo, porque vives allí o debes declarar impuestos allí como residente.' },
      {
        id: 'residencias_fiscales', label: 'Países de residencia fiscal distintos al Perú', type: 'repeater', w: 12, min: 1, addLabel: 'Agregar país',
        showIf: (d) => tieneOtraResidencia(d),
        campos: [
          { id: 'pais', label: 'País de residencia fiscal', type: 'select', options: PAISES, w: 4, req: true },
          { id: 'nit', label: 'NIT / TIN (n° de identificación tributaria)', type: 'text', w: 4 },
          {
            id: 'motivo_sin_nit', label: 'Si no tiene NIT, motivo', type: 'select', w: 4,
            options: [
              { value: 'A', label: 'El país no emite NIT a sus residentes' },
              { value: 'B', label: 'Otro motivo (explicar)' },
            ],
            req: (d, f) => !f.nit,
          },
          { id: 'motivo_detalle', label: 'Explique el motivo', type: 'text', w: 12, req: true, showIf: (d, f) => !f.nit && f.motivo_sin_nit === 'B' },
        ],
      },
      {
        id: 'es_us_person', label: '¿Es US Person?', type: 'radio', options: SI_NO, w: 12, req: true,
      },
      {
        id: 'info_us_person', type: 'info', w: 12, titulo: 'US Person',
        text: 'De acuerdo con la ley FATCA (Foreign Account Tax Compliance Act) de los Estados Unidos, es US Person quien:\n• Tiene nacionalidad estadounidense, aunque tenga otra nacionalidad o no viva en EE. UU.\n• Tiene pasaporte estadounidense.\n• Nació en EE. UU. y no ha renunciado a esa nacionalidad.\n• Es residente permanente en EE. UU. (tiene green card).\n• Cumple la prueba de presencia sustancial en EE. UU.',
      },
      { id: 'us_tin', label: 'SSN / ITIN de EE. UU.', type: 'text', w: 6, req: true, showIf: (d) => d.es_us_person === 'si' },
      { id: 'note_fatca', type: 'note', w: 12, text: 'Si es US Person debe entregar el formulario IRS W-9. Si tiene nacionalidad distinta a la peruana y no es US Person, el formulario IRS W-8BEN.', showIf: (d) => d.es_us_person === 'si' || (d.nacionalidad && !esPeru(d.nacionalidad)) || d.tiene_otras_nacionalidades === 'si' },
    ],
  },
  {
    id: 'pep',
    titulo: 'Persona expuesta políticamente (PEP)',
    intro: 'Es PEP la persona natural, nacional o extranjera, que cumple o que en los últimos cinco (5) años haya cumplido funciones públicas destacadas o funciones prominentes en una organización internacional, en el Perú o en el extranjero (Res. SBS N° 4349-2016 y normas de prevención de lavado de activos).',
    campos: [
      { id: 'pep_categorias', type: 'note', w: 12, resumen: 'Ver quiénes son PEP (Anexo 3)', text: PEP_CATEGORIAS.map((t, i) => `${String.fromCharCode(97 + i)}. ${t}`).join('\n') },
      { id: 'es_pep', label: '¿Es usted PEP?', type: 'radio', options: SI_NO, w: 4, req: true },
      { id: 'conyuge_es_pep', label: '¿Su cónyuge o conviviente es PEP?', type: 'radio', options: SI_NO, w: 4, req: true },
      { id: 'familiar_es_pep', label: '¿Algún pariente hasta 2° grado de consanguinidad o afinidad es PEP?', type: 'radio', options: SI_NO, w: 4, req: true },
      { id: 'pep_cargo', label: 'Cargo público', type: 'text', w: 6, req: true, showIf: (d) => d.es_pep === 'si' },
      { id: 'pep_entidad', label: 'Entidad / organismo', type: 'text', w: 6, req: true, showIf: (d) => d.es_pep === 'si' },
      { id: 'pep_pais', label: 'País donde ejerce o ejerció la función', type: 'select', options: PAISES, w: 4, req: true, def: 'PE', showIf: (d) => d.es_pep === 'si' },
      { id: 'pep_fecha_inicio', label: 'Fecha de inicio', type: 'date', w: 4, req: true, showIf: (d) => d.es_pep === 'si' },
      { id: 'pep_fecha_cese', label: 'Fecha de cese (si aplica)', type: 'date', w: 4, showIf: (d) => d.es_pep === 'si' },
      { id: 'pep_administra_recursos', label: '¿Sus funciones implican la administración de recursos públicos?', type: 'radio', options: SI_NO, w: 12, req: true, showIf: (d) => d.es_pep === 'si' },
      {
        id: 'pep_relacionados', label: 'PEP relacionados (cónyuge o parientes)', type: 'repeater', w: 12, min: 1, addLabel: 'Agregar PEP relacionado',
        showIf: (d) => d.conyuge_es_pep === 'si' || d.familiar_es_pep === 'si',
        campos: [
          { id: 'parentesco', label: 'Parentesco', type: 'text', w: 3, req: true },
          { id: 'nombre', label: 'Apellidos y nombres', type: 'text', w: 5, req: true },
          { id: 'cargo', label: 'Cargo', type: 'text', w: 2, req: true },
          { id: 'entidad', label: 'Entidad', type: 'text', w: 2, req: true },
        ],
      },
      {
        id: 'pep_familiares', label: 'Familiares del PEP (1er y 2do grado, incluye los del cónyuge)', type: 'repeater', w: 12, addLabel: 'Agregar familiar',
        showIf: (d) => d.es_pep === 'si',
        campos: [
          { id: 'parentesco', label: 'Parentesco', type: 'text', w: 4, req: true },
          { id: 'nombre', label: 'Apellidos y nombres', type: 'text', w: 8, req: true },
        ],
      },
      {
        id: 'pep_participaciones', label: 'Personas jurídicas o entes jurídicos donde el PEP tiene 25 % o más del capital', type: 'repeater', w: 12, addLabel: 'Agregar empresa',
        showIf: (d) => d.es_pep === 'si',
        campos: [
          { id: 'razon_social', label: 'Razón social', type: 'text', w: 6, req: true },
          { id: 'ruc', label: 'RUC', type: 'text', w: 3 },
          { id: 'porcentaje', label: '% participación', type: 'number', w: 3, req: true },
        ],
      },
    ],
  },
  {
    id: 'declaraciones',
    titulo: 'Declaraciones juradas y autorizaciones',
    campos: [
      { id: 'acepta_terminos', type: 'checkbox', w: 12, req: true, label: 'He leído y acepto los Términos y Condiciones.', link: { href: '#/terminos', text: 'Ver Términos y Condiciones' } },
      { id: 'acepta_privacidad', type: 'checkbox', w: 12, req: true, label: 'He leído y acepto la Política de Privacidad y Tratamiento de Datos Personales.', link: { href: '#/privacidad', text: 'Ver Política de Privacidad' } },
      { id: 'acepta_declaracion', type: 'checkbox', w: 12, req: true, label: 'Acepto la Declaración de conocimiento, interés en productos de Global Funding y autorizaciones para el registro digital.', link: { href: '#/declaracion', text: 'Ver Declaración' } },
      {
        id: 'dj_veracidad', type: 'checkbox', w: 12, req: true,
        label: 'Declaro bajo juramento que la información consignada en esta ficha es exacta y verdadera, y me comprometo a comunicar a Global Funding cualquier cambio dentro de los quince (15) días hábiles siguientes y a actualizarla al menos una vez al año.',
      },
      {
        id: 'dj_origen_licito', type: 'checkbox', w: 12, req: true,
        label: 'Declaro bajo juramento que los fondos que invierto provienen de actividades lícitas y no serán destinados a financiar actividades ilícitas, conforme a la Ley N° 27693, el D. Leg. N° 1106 y demás normas de prevención del lavado de activos y del financiamiento del terrorismo. Autorizo a Global Funding a realizar las verificaciones necesarias y a solicitarme documentación sustentatoria.',
      },
      {
        id: 'dj_residencia_fiscal', type: 'checkbox', w: 12, req: true,
        label: 'Declaro bajo juramento que la información de residencia fiscal es correcta y autorizo a Global Funding a reportarla a SUNAT en cumplimiento del D.S. N° 256-2018-EF (CRS) y, de corresponder, de la normativa FATCA.',
      },
      {
        id: 'dj_beneficiario_final', type: 'checkbox', w: 12, req: true,
        label: 'Declaro que actúo por cuenta propia y soy el beneficiario final de los fondos invertidos, y autorizo a Global Funding a reportar mis datos a SUNAT como beneficiario final conforme al D. Leg. N° 1372 y su reglamento.',
      },
      {
        id: 'autoriza_datos', type: 'checkbox', w: 12, req: true,
        label: 'Autorizo a Global Funding a tratar mis datos personales, incluidos mis datos de identificación y contacto, y mis datos económicos y financieros (actividad, ingresos, patrimonio, origen de fondos, cuentas bancarias y perfil de inversionista), así como mis datos tributarios, para la gestión de mi relación como cliente, la evaluación de mi perfil, el cumplimiento de obligaciones legales y regulatorias, y su conservación una vez concluida la relación por el plazo legal, conforme a la Ley N° 29733 y su Reglamento. Puedo ejercer mis derechos de acceso, rectificación, cancelación y oposición en cualquier momento.',
      },
      {
        id: 'autoriza_cuentas', type: 'checkbox', w: 12, req: true,
        label: 'Autorizo que, además de mi registro de inversión individual efectuado con esta ficha, las inversiones mancomunadas que agregue más adelante desde la plataforma de Global Funding, con o sin apoderado, se incorporen como anexos a esta ficha. Acepto que mi conformidad con cada anexo se otorgue mediante mi confirmación electrónica desde mi usuario en la plataforma, protegido con mi contraseña, o ingresando un código de verificación enviado a mi correo electrónico registrado, cuando se solicite, lo que constituirá mi manifestación de voluntad expresa por medio electrónico (art. 141-A del Código Civil), sin necesidad de firmar nuevamente esta ficha.',
      },
      {
        id: 'autoriza_comercial', type: 'checkbox', w: 12,
        label: '(Opcional) Autorizo a Global Funding a usar mis datos de identificación y contacto para enviarme información comercial y publicidad sobre productos y servicios de Global Funding y de las empresas del Grupo Global, y a compartirlos con dichas empresas solo para esa finalidad, conforme a la Política de Privacidad.',
      },
      { id: 'lugar_firma', label: 'Lugar', type: 'text', w: 6, req: true, def: 'Lima' },
      { id: 'fecha_firma', label: 'Fecha', type: 'date', w: 6, req: true, def: () => new Date().toISOString().slice(0, 10) },
      { id: 'info_revision', type: 'info', w: 12, titulo: 'Antes de firmar', text: 'Una vez revisada y aprobada, el equipo de Global Funding te hará llegar por Keynua tu ficha junto con sus anexos para que la firmes digitalmente. Revísalos con atención antes de firmar. Si encuentras algún error, puedes corregirlo directamente desde tu plataforma, en "Actualizar mis datos". Si necesitas apoyo, contacta a tu asesor(a) a cargo.' },
    ],
  },
  {
    id: 'interno',
    titulo: 'Uso interno de Global Funding',
    interno: true,
    intro: 'Esta sección solo la ve el personal de Global Funding. Los datos de participación alimentan el reporte de beneficiario final (UBO) a SUNAT.',
    campos: [
      { id: 'codigo_cliente', label: 'Código de cliente', type: 'text', w: 4 },
      { id: 'ejecutivo', label: 'Ejecutivo comercial', type: 'text', w: 4 },
      { id: 'fecha_inscripcion', label: 'Fecha de inscripción', type: 'date', w: 4 },
      {
        id: 'riesgo_laft', label: 'Nivel de riesgo LA/FT', type: 'select', w: 4,
        options: ['Bajo', 'Medio', 'Alto'].map((v) => ({ value: v, label: v })),
      },
      {
        id: 'debida_diligencia', label: 'Régimen de debida diligencia', type: 'select', w: 4,
        options: ['Simplificado', 'General', 'Reforzado'].map((v) => ({ value: v, label: v })),
      },
      { id: 'verificacion_listas', label: 'Verificado en listas (OFAC, ONU, PEP)', type: 'radio', options: SI_NO, w: 4 },
      { id: 'ubo_relacion', label: 'Relación con la persona / ente jurídico', type: 'text', w: 6, def: 'Partícipe / inversionista' },
      {
        id: 'ubo_tipo_propiedad', label: 'Tipo de propiedad', type: 'select', w: 3,
        options: [
          { value: 'Directa', label: 'Directa' },
          { value: 'Indirecta', label: 'Indirecta' },
        ],
      },
      {
        id: 'ubo_tipo_control', label: 'Tipo de control', type: 'select', w: 3,
        options: ['Propiedad', 'Control', 'Cargo de administración'].map((v) => ({ value: v, label: v })),
      },
      { id: 'ubo_descripcion_control', label: 'Descripción del tipo de control', type: 'text', w: 6 },
      { id: 'ubo_componente_ente', label: 'Componente del ente jurídico', type: 'text', w: 6 },
      { id: 'ubo_tipo_valor', label: 'Tipo de valor', type: 'text', w: 3 },
      { id: 'ubo_numero_valores', label: 'Número de valores', type: 'number', w: 3 },
      { id: 'ubo_porcentaje', label: '% participación', type: 'number', w: 3 },
      { id: 'ubo_valor_nominal', label: 'Valor unitario nominal', type: 'number', w: 3 },
      { id: 'ubo_tipo_acciones', label: 'Tipo de acciones / participaciones', type: 'text', w: 4 },
      { id: 'ubo_fecha_cierta', label: 'Fecha cierta', type: 'date', w: 4 },
      { id: 'ubo_lugar_custodia', label: 'Lugar de depósito o custodia', type: 'text', w: 4 },
      { id: 'ubo_fecha_presentacion', label: 'Fecha de presentación del formato o comunicación', type: 'date', w: 6 },
      { id: 'observaciones', label: 'Observaciones', type: 'textarea', w: 12 },
    ],
  },
];

// Puntaje y perfil de riesgo (4 preguntas de 1 a 4 puntos).
export function calcularPerfil(d) {
  const vals = PERFIL_PREGUNTAS.map((k) => puntosPregunta(d, k));
  if (vals.some((v) => !v)) return null;
  const puntos = vals.reduce((a, b) => a + b, 0);
  const perfil = puntos <= 8 ? 'Conservador' : puntos <= 12 ? 'Moderado' : 'Agresivo';
  return { puntos, perfil };
}

// Antes era una casilla (true); ahora es Sí / No.
export function tieneOtraResidencia(d) { return d.otra_residencia_fiscal === 'si' || d.otra_residencia_fiscal === true; }

export function conApoderado(d) { return d.tiene_apoderado === 'si'; }
// Secciones de un grupo: 'cliente' (ficha de registro) o 'cuenta' (apertura de cuenta, anexo).
export const grupoDe = (s) => s.grupo || 'cliente';
export const seccionesDe = (grupo = 'cliente') => SECCIONES.filter((s) => grupoDe(s) === grupo || s.grupo === 'ambos');

// Participación en cuentas mancomunadas: si nadie indica %, se asumen partes iguales (art. 970 del Código Civil).
const pctLleno = (v) => v !== '' && v != null;
export function participacion(d) {
  const cot = Array.isArray(d.cotitulares) ? d.cotitulares : [];
  const n = cot.length + 1;
  const valores = [d.porcentaje_titular, ...cot.map((c) => c.porcentaje)];
  const alguno = valores.some(pctLleno);
  const suma = valores.reduce((a, v) => a + (pctLleno(v) ? Number(v) : 0), 0);
  return { n, alguno, suma: Math.round(suma * 100) / 100, igual: Math.round((100 / n) * 100) / 100 };
}
// En el PDF, un % vacío se muestra como la parte igual que le corresponde.
function pctPorDefecto(d) { const p = participacion(d); return p.alguno ? null : p.igual; }

export function visible(item, d, fila) {
  return !item.showIf || !!item.showIf(d, fila || {});
}

export function esRequerido(campo, d, fila) {
  return typeof campo.req === 'function' ? !!campo.req(d, fila || {}) : !!campo.req;
}

export function nombreCompleto(d) {
  return [d.apellido_paterno, d.apellido_materno, d.nombres].filter(Boolean).join(' ').trim();
}

// Valores por defecto para una ficha nueva.
export function valoresIniciales(campos = seccionesDe('cliente').flatMap((s) => s.campos)) {
  const d = {};
  for (const c of campos) {
    if (c.def !== undefined) d[c.id] = typeof c.def === 'function' ? c.def() : c.def;
    if (c.type === 'repeater') d[c.id] = c.min ? [valoresIniciales(c.campos)] : [];
    if (c.type === 'checks' && d[c.id] === undefined) d[c.id] = [];
  }
  return d;
}

// Devuelve lista de errores { id, ruta, msg }. `interno` incluye la sección interna.
export function validar(d, { interno = false, grupo = 'cliente' } = {}) {
  const errores = [];
  const vacio = (v) => v == null || v === '' || v === false || (Array.isArray(v) && v.length === 0);
  const revisar = (c, valor, ruta, fila) => {
    if (c.type === 'note' || c.type === 'info' || c.type === 'computed') return;
    if (c.type === 'repeater') {
      const filas = Array.isArray(valor) ? valor : [];
      if (c.min && filas.length < c.min) errores.push({ ruta, msg: `Agregue al menos ${c.min} registro(s)` });
      filas.forEach((f, i) => c.campos.forEach((sc) => {
        if (visible(sc, d, f)) revisar(sc, f[sc.id], `${ruta}.${i}.${sc.id}`, f);
      }));
      return;
    }
    if (esRequerido(c, d, fila) && vacio(valor)) errores.push({ ruta, msg: 'Campo obligatorio' });
    else if (!vacio(valor)) {
      if (c.pattern && !c.pattern.test(String(valor).replace(/\s|-/g, ''))) errores.push({ ruta, msg: c.patternMsg });
      if (c.type === 'email' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(valor)) errores.push({ ruta, msg: 'Correo no válido' });
      const extra = c.validar && c.validar(valor, d, fila);
      if (extra) errores.push({ ruta, msg: extra });
    }
  };
  for (const s of seccionesDe(grupo)) {
    if (s.interno && !interno) continue;
    if (!visible(s, d)) continue;
    for (const c of s.campos) if (visible(c, d)) revisar(c, d[c.id], c.id);
  }
  if (grupo === 'cuenta') {
    const docs = (d.cotitulares || []).map((c) => `${c.tipo_documento}:${c.numero_documento}`);
    docs.forEach((x, i) => { if (docs.indexOf(x) !== i) errores.push({ ruta: `cotitulares.${i}.numero_documento`, msg: 'Este titular está repetido' }); });
    return errores;
  }
  return errores;
}

// Quita del objeto los campos que no aplican (ocultos) para guardar datos limpios.
export function limpiar(d, { grupo = 'cliente' } = {}) {
  const out = {};
  const limpiarCampo = (c, valor, fila) => {
    if (c.type === 'repeater') {
      return (valor || []).map((f) => {
        const o = {};
        c.campos.forEach((sc) => { if (visible(sc, d, f) && f[sc.id] !== undefined) o[sc.id] = f[sc.id]; });
        return o;
      });
    }
    return valor;
  };
  for (const s of seccionesDe(grupo)) {
    if (!visible(s, d)) continue;
    for (const c of s.campos) {
      if (c.type === 'note' || c.type === 'info' || c.type === 'computed') continue;
      if (visible(c, d) && d[c.id] !== undefined) out[c.id] = limpiarCampo(c, d[c.id]);
    }
  }
  if (grupo === 'cuenta') {
    if (d.tipo_titularidad === 'mancomunada') {
      const pa = participacion(d);
      if (!pa.alguno) {
        out.participacion_partes_iguales = true;
        out.porcentaje_titular = pa.igual;
        out.cotitulares = (out.cotitulares || []).map((c) => ({ ...c, porcentaje: pa.igual }));
      }
    }
    return out;
  }
  const p = calcularPerfil(d);
  if (p) { out.perfil_puntos = p.puntos; out.perfil_tipo = p.perfil; }
  const ing = ingresoSoles(d);
  if (ing != null) { out.ingreso_mensual_soles = ing; out.tipo_cambio = TIPO_CAMBIO; }
  return out;
}
