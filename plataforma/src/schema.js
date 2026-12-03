// Definición de la Ficha de Registro de Cliente – Persona Natural.
// Este archivo controla a la vez el formulario web, la validación y el PDF.
// Tipos de campo: text, email, tel, date, number, select, radio, checks, checkbox,
// textarea, repeater, note. `w` = ancho en columnas (de 12). `showIf(d, fila)` controla la visibilidad.
// `req` = obligatorio (booleano o función). Los campos con `crs` / `ubo` alimentan esos reportes.

import { PAISES, DEPARTAMENTOS_PE, TIPOS_DOC, SI_NO, BANCOS, MONEDAS } from './catalogos.js';

const esPeru = (v) => v === 'PE';
const casado = (d) => ['casado', 'conviviente'].includes(d.estado_civil);

export const ESTADO_CIVIL = [
  { value: 'soltero', label: 'Soltero(a)' },
  { value: 'casado', label: 'Casado(a)' },
  { value: 'conviviente', label: 'Conviviente' },
  { value: 'divorciado', label: 'Divorciado(a)' },
  { value: 'viudo', label: 'Viudo(a)' },
];

export const PERFIL_PREGUNTAS = ['perfil_riesgo', 'perfil_horizonte', 'perfil_experiencia', 'perfil_conocimiento'];

export const SECCIONES = [
  {
    id: 'titular',
    titulo: 'Datos personales del titular',
    campos: [
      { id: 'apellido_paterno', label: 'Apellido paterno', type: 'text', w: 4, req: true },
      { id: 'apellido_materno', label: 'Apellido materno', type: 'text', w: 4 },
      { id: 'nombres', label: 'Nombres', type: 'text', w: 4, req: true },
      { id: 'tipo_documento', label: 'Tipo de documento', type: 'select', options: TIPOS_DOC, w: 3, req: true },
      { id: 'tipo_documento_otro', label: 'Especifique el documento', type: 'text', w: 3, req: true, showIf: (d) => d.tipo_documento === 'OTRO' },
      { id: 'numero_documento', label: 'N° de documento', type: 'text', w: 3, req: true },
      { id: 'ruc', label: 'RUC (si tiene)', type: 'text', w: 3, pattern: /^\d{11}$/, patternMsg: 'El RUC tiene 11 dígitos' },
      { id: 'fecha_nacimiento', label: 'Fecha de nacimiento', type: 'date', w: 3, req: true },
      { id: 'pais_nacimiento', label: 'País de nacimiento', type: 'select', options: PAISES, w: 4, req: true, def: 'PE' },
      { id: 'ciudad_nacimiento', label: 'Ciudad de nacimiento', type: 'text', w: 4, req: true },
      { id: 'id_tributario_pais_natal', label: 'N° de identificación tributaria en su país de nacimiento', type: 'text', w: 4, req: true, showIf: (d) => d.pais_nacimiento && !esPeru(d.pais_nacimiento) },
      { id: 'nacionalidad', label: 'Nacionalidad', type: 'select', options: PAISES, w: 4, req: true, def: 'PE' },
      { id: 'tiene_otras_nacionalidades', label: '¿Tiene otra(s) nacionalidad(es)?', type: 'radio', options: SI_NO, w: 4, req: true },
      {
        id: 'otras_nacionalidades', label: 'Otras nacionalidades', type: 'repeater', w: 12, min: 1, addLabel: 'Agregar nacionalidad',
        showIf: (d) => d.tiene_otras_nacionalidades === 'si',
        campos: [
          { id: 'pais', label: 'País', type: 'select', options: PAISES, w: 4, req: true },
          { id: 'tipo_documento', label: 'Tipo de documento', type: 'text', w: 4 },
          { id: 'numero_documento', label: 'N° de documento', type: 'text', w: 4 },
        ],
      },
      { id: 'estado_civil', label: 'Estado civil', type: 'select', options: ESTADO_CIVIL, w: 4, req: true },
      { id: 'celular', label: 'Celular', type: 'tel', w: 4, req: true },
      { id: 'telefono_fijo', label: 'Teléfono fijo', type: 'tel', w: 4 },
      { id: 'email', label: 'Correo electrónico', type: 'email', w: 8, req: true },
    ],
  },
  {
    id: 'domicilio',
    titulo: 'Domicilio y residencia',
    campos: [
      {
        id: 'residente_peru', label: '¿Es residente (domiciliado) en el Perú?', type: 'radio', options: SI_NO, w: 6, req: true,
        help: 'Es no domiciliado quien ha permanecido fuera del Perú más de 183 días calendario en cualquier periodo de 12 meses. Un extranjero es domiciliado si ha residido en el Perú más de 183 días en cualquier periodo de 12 meses.',
      },
      { id: 'pais_residencia', label: 'País de residencia', type: 'select', options: PAISES, w: 6, req: true, def: 'PE' },
      { id: 'direccion', label: 'Dirección (calle / av., número, interior, urbanización)', type: 'text', w: 12, req: true },
      { id: 'departamento', label: 'Departamento', type: 'select', options: DEPARTAMENTOS_PE, w: 4, req: true, showIf: (d) => esPeru(d.pais_residencia) },
      { id: 'provincia', label: 'Provincia', type: 'text', w: 4, req: true, showIf: (d) => esPeru(d.pais_residencia) },
      { id: 'distrito', label: 'Distrito', type: 'text', w: 4, req: true, showIf: (d) => esPeru(d.pais_residencia) },
      { id: 'region_extranjero', label: 'Estado / provincia / región', type: 'text', w: 4, req: true, showIf: (d) => d.pais_residencia && !esPeru(d.pais_residencia) },
      { id: 'ciudad_extranjero', label: 'Ciudad', type: 'text', w: 4, req: true, showIf: (d) => d.pais_residencia && !esPeru(d.pais_residencia) },
      { id: 'codigo_postal', label: 'Código postal', type: 'text', w: 4 },
    ],
  },
  {
    id: 'fiscal',
    titulo: 'Residencia fiscal (CRS) y FATCA',
    intro: 'Declaración jurada de residencia fiscal según el Decreto Supremo N° 256-2018-EF (intercambio automático de información financiera con SUNAT).',
    campos: [
      { id: 'residencia_fiscal_solo_peru', label: '¿Su única residencia fiscal (para efectos tributarios) es el Perú?', type: 'radio', options: SI_NO, w: 12, req: true },
      {
        id: 'residencias_fiscales', label: 'Países de residencia fiscal distintos al Perú', type: 'repeater', w: 12, min: 1, addLabel: 'Agregar país',
        showIf: (d) => d.residencia_fiscal_solo_peru === 'no',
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
        id: 'es_us_person', label: '¿Es ciudadano, residente o contribuyente de los Estados Unidos (US Person – FATCA)?', type: 'radio', options: SI_NO, w: 12, req: true,
        help: 'Incluye ciudadanos o residentes de EE. UU. (green card), nacidos en EE. UU. y personas que cumplen la prueba de presencia sustancial.',
      },
      { id: 'us_tin', label: 'SSN / ITIN de EE. UU.', type: 'text', w: 6, req: true, showIf: (d) => d.es_us_person === 'si' },
      { id: 'note_fatca', type: 'note', w: 12, text: 'Si es US Person debe entregar el formulario IRS W-9. Si tiene nacionalidad distinta a la peruana y no es US Person, el formulario IRS W-8BEN.', showIf: (d) => d.es_us_person === 'si' || (d.nacionalidad && !esPeru(d.nacionalidad)) || d.tiene_otras_nacionalidades === 'si' },
    ],
  },
  {
    id: 'conyuge',
    titulo: 'Datos del cónyuge o conviviente',
    showIf: casado,
    campos: [
      { id: 'conyuge_nombre', label: 'Apellidos y nombres', type: 'text', w: 12, req: true },
      { id: 'conyuge_tipo_documento', label: 'Tipo de documento', type: 'select', options: TIPOS_DOC, w: 3, req: true },
      { id: 'conyuge_numero_documento', label: 'N° de documento', type: 'text', w: 3, req: true },
      { id: 'conyuge_fecha_nacimiento', label: 'Fecha de nacimiento', type: 'date', w: 3 },
      { id: 'conyuge_nacionalidad', label: 'Nacionalidad', type: 'select', options: PAISES, w: 3, def: 'PE' },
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
    id: 'titularidad',
    titulo: 'Titularidad de la inversión',
    campos: [
      {
        id: 'tipo_titularidad', label: 'Tipo de titularidad', type: 'radio', w: 12, req: true, def: 'individual',
        options: [
          { value: 'individual', label: 'Individual' },
          { value: 'mancomunada', label: 'Mancomunada' },
          { value: 'apoderado', label: 'Con apoderado' },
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
        id: 'cotitulares', label: 'Cotitulares (cada uno debe llenar su propia ficha)', type: 'repeater', w: 12, min: 1, addLabel: 'Agregar cotitular',
        showIf: (d) => d.tipo_titularidad === 'mancomunada',
        campos: [
          { id: 'nombre', label: 'Apellidos y nombres', type: 'text', w: 5, req: true },
          { id: 'tipo_documento', label: 'Tipo doc.', type: 'select', options: TIPOS_DOC, w: 2, req: true },
          { id: 'numero_documento', label: 'N° de documento', type: 'text', w: 3, req: true },
          { id: 'porcentaje', label: '% participación', type: 'number', w: 2 },
        ],
      },
    ],
  },
  {
    id: 'apoderado',
    titulo: 'Datos del apoderado',
    showIf: (d) => d.tipo_titularidad === 'apoderado',
    campos: [
      { id: 'apoderado_nombre', label: 'Apellidos y nombres', type: 'text', w: 12, req: true },
      { id: 'apoderado_tipo_documento', label: 'Tipo de documento', type: 'select', options: TIPOS_DOC, w: 3, req: true },
      { id: 'apoderado_numero_documento', label: 'N° de documento', type: 'text', w: 3, req: true },
      { id: 'apoderado_fecha_nacimiento', label: 'Fecha de nacimiento', type: 'date', w: 3 },
      { id: 'apoderado_nacionalidad', label: 'Nacionalidad', type: 'select', options: PAISES, w: 3, def: 'PE' },
      { id: 'apoderado_pais_residencia', label: 'País de residencia', type: 'select', options: PAISES, w: 4, def: 'PE' },
      { id: 'apoderado_direccion', label: 'Domicilio', type: 'text', w: 8, req: true },
      { id: 'apoderado_celular', label: 'Celular', type: 'tel', w: 4, req: true },
      { id: 'apoderado_email', label: 'Correo electrónico', type: 'email', w: 8, req: true },
      { id: 'apoderado_partida', label: 'Partida registral del poder', type: 'text', w: 4, req: true },
      { id: 'apoderado_asiento', label: 'N° de asiento', type: 'text', w: 4 },
      { id: 'apoderado_oficina_registral', label: 'Oficina registral', type: 'text', w: 4 },
    ],
  },
  {
    id: 'actividad',
    titulo: 'Actividad económica e instrucción',
    campos: [
      {
        id: 'situacion_laboral', label: 'Situación laboral', type: 'radio', w: 12, req: true,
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
      { id: 'ruc_empleador', label: 'RUC de la empresa', type: 'text', w: 3, showIf: (d) => d.situacion_laboral !== 'no_labora', pattern: /^\d{11}$/, patternMsg: 'El RUC tiene 11 dígitos' },
      { id: 'cargo', label: 'Cargo', type: 'text', w: 3, showIf: (d) => d.situacion_laboral !== 'no_labora' },
      { id: 'actividad_empresa', label: 'Actividad económica / giro de la empresa', type: 'text', w: 8, showIf: (d) => d.situacion_laboral !== 'no_labora' },
      { id: 'fecha_ingreso', label: 'Fecha de ingreso', type: 'date', w: 4, showIf: (d) => d.situacion_laboral !== 'no_labora' },
      { id: 'note_jubilado', type: 'note', w: 12, text: 'Si es jubilado o pensionista, consigne los datos de su último centro laboral o última actividad económica.', showIf: (d) => d.situacion_laboral === 'jubilado' },
    ],
  },
  {
    id: 'pep',
    titulo: 'Persona expuesta políticamente (PEP)',
    intro: 'Es PEP la persona natural, nacional o extranjera, que cumple o que en los últimos cinco (5) años haya cumplido funciones públicas destacadas o funciones prominentes en una organización internacional, en el Perú o en el extranjero (Res. SBS N° 4349-2016 y normas de prevención de lavado de activos).',
    campos: [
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
    id: 'perfil',
    titulo: 'Perfil del inversionista',
    campos: [
      {
        id: 'objetivo_inversion', label: 'Objetivo principal de la inversión', type: 'radio', w: 12, req: true,
        options: [
          { value: 'preservar', label: 'Preservar mi capital' },
          { value: 'ingresos', label: 'Obtener ingresos periódicos' },
          { value: 'crecimiento', label: 'Hacer crecer mi capital' },
        ],
      },
      {
        id: 'perfil_riesgo', label: '¿Qué pérdida temporal de valor estaría dispuesto a asumir?', type: 'radio', w: 6, req: true,
        options: [
          { value: '1', label: 'Ninguna o menor al 10 %' },
          { value: '2', label: 'Menor al 30 %' },
          { value: '3', label: 'Menor al 50 %' },
          { value: '4', label: 'Mayor al 50 %' },
        ],
      },
      {
        id: 'perfil_horizonte', label: 'Horizonte de inversión', type: 'radio', w: 6, req: true,
        options: [
          { value: '1', label: 'Menos de 6 meses' },
          { value: '2', label: 'Entre 6 meses y 1 año' },
          { value: '3', label: 'Entre 1 y 3 años' },
          { value: '4', label: 'Más de 3 años' },
        ],
      },
      {
        id: 'perfil_experiencia', label: 'Experiencia en inversiones de renta fija o factoring', type: 'radio', w: 6, req: true,
        options: [
          { value: '1', label: 'No he invertido antes' },
          { value: '2', label: 'Algunos meses' },
          { value: '3', label: 'Un par de años' },
          { value: '4', label: '3 años o más' },
        ],
      },
      {
        id: 'perfil_conocimiento', label: 'Conocimiento sobre factoring', type: 'radio', w: 6, req: true,
        options: [
          { value: '1', label: 'Ninguno' },
          { value: '2', label: 'Básico' },
          { value: '3', label: 'Intermedio' },
          { value: '4', label: 'Avanzado' },
        ],
      },
      { id: 'perfil_resultado', label: 'Perfil resultante', type: 'computed', w: 12 },
      { id: 'moneda_inversion', label: 'Moneda de inversión', type: 'checks', options: MONEDAS, w: 6, req: true },
      { id: 'monto_estimado', label: 'Monto estimado a invertir', type: 'number', w: 6, req: true },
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
      { id: 'ingreso_mensual_usd', label: 'Ingreso mensual promedio (US$)', type: 'number', w: 6, req: true },
      {
        id: 'patrimonio_rango', label: 'Patrimonio total estimado', type: 'radio', w: 12, req: true,
        help: 'Inmuebles, vehículos, ahorros, inversiones y otros activos, menos deudas. En sociedad de gananciales incluya los bienes propios y comunes.',
        options: [
          { value: 'hasta_100k', label: 'Hasta US$ 100 mil' },
          { value: '100k_500k', label: 'Entre US$ 100 mil y 500 mil' },
          { value: '500k_1m', label: 'Entre US$ 500 mil y 1 millón' },
          { value: 'mas_1m', label: 'Más de US$ 1 millón' },
        ],
      },
      { id: 'tiene_casa_propia', label: 'Casa propia', type: 'radio', options: SI_NO, w: 4, req: true },
      { id: 'tiene_automovil', label: 'Automóvil', type: 'radio', options: SI_NO, w: 4, req: true },
      { id: 'tiene_otros_inmuebles', label: 'Otros inmuebles', type: 'radio', options: SI_NO, w: 4, req: true },
    ],
  },
  {
    id: 'cuentas',
    titulo: 'Cuentas bancarias del titular',
    intro: 'Las cuentas son para el abono de capital e intereses y deben estar a nombre del titular.',
    campos: [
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
          { id: 'numero_cuenta', label: 'N° de cuenta', type: 'text', w: 4, req: true },
          { id: 'cci', label: 'CCI (20 dígitos)', type: 'text', w: 6, req: (d, f) => !(f.banco || '').startsWith('Otro'), pattern: /^\d{20}$/, patternMsg: 'El CCI tiene 20 dígitos' },
          { id: 'swift', label: 'SWIFT / ABA (cuentas del exterior)', type: 'text', w: 6, showIf: (d, f) => (f.banco || '').startsWith('Otro') },
        ],
      },
      {
        id: 'medio_comunicacion', label: 'Envío de estados de cuenta y comunicaciones', type: 'radio', w: 12, req: true, def: 'email',
        options: [
          { value: 'email', label: 'Correo electrónico' },
          { value: 'fisico', label: 'Entrega física en oficina' },
        ],
      },
    ],
  },
  {
    id: 'declaraciones',
    titulo: 'Declaraciones juradas y autorizaciones',
    campos: [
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
        label: 'Autorizo a Global Funding a tratar mis datos personales para la gestión de mi relación como cliente, la evaluación de mi perfil, el cumplimiento de obligaciones legales y regulatorias, y su conservación una vez concluida la relación por el plazo legal, conforme a la Ley N° 29733 y su Reglamento. Puedo ejercer mis derechos de acceso, rectificación, cancelación y oposición en cualquier momento.',
      },
      {
        id: 'autoriza_comercial', type: 'checkbox', w: 12,
        label: '(Opcional) Autorizo el envío de información comercial sobre productos y servicios de Global Funding y del Grupo Global.',
      },
      { id: 'lugar_firma', label: 'Lugar', type: 'text', w: 6, req: true, def: 'Lima' },
      { id: 'fecha_firma', label: 'Fecha', type: 'date', w: 6, req: true, def: () => new Date().toISOString().slice(0, 10) },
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
  const vals = PERFIL_PREGUNTAS.map((k) => Number(d[k] || 0));
  if (vals.some((v) => !v)) return null;
  const puntos = vals.reduce((a, b) => a + b, 0);
  const perfil = puntos <= 7 ? 'Conservador' : puntos <= 11 ? 'Moderado' : 'Agresivo';
  return { puntos, perfil, texto: `${perfil} (${puntos} de 16 puntos)` };
}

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
export function valoresIniciales(campos = SECCIONES.flatMap((s) => s.campos)) {
  const d = {};
  for (const c of campos) {
    if (c.def !== undefined) d[c.id] = typeof c.def === 'function' ? c.def() : c.def;
    if (c.type === 'repeater') d[c.id] = c.min ? [valoresIniciales(c.campos)] : [];
    if (c.type === 'checks' && d[c.id] === undefined) d[c.id] = [];
  }
  return d;
}

// Devuelve lista de errores { id, ruta, msg }. `interno` incluye la sección interna.
export function validar(d, { interno = false } = {}) {
  const errores = [];
  const vacio = (v) => v == null || v === '' || v === false || (Array.isArray(v) && v.length === 0);
  const revisar = (c, valor, ruta, fila) => {
    if (c.type === 'note' || c.type === 'computed') return;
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
    }
  };
  for (const s of SECCIONES) {
    if (s.interno && !interno) continue;
    if (!visible(s, d)) continue;
    for (const c of s.campos) if (visible(c, d)) revisar(c, d[c.id], c.id);
  }
  if (d.tipo_documento === 'DNI' && d.numero_documento && !/^\d{8}$/.test(d.numero_documento)) {
    errores.push({ ruta: 'numero_documento', msg: 'El DNI tiene 8 dígitos' });
  }
  return errores;
}

// Quita del objeto los campos que no aplican (ocultos) para guardar datos limpios.
export function limpiar(d) {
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
  for (const s of SECCIONES) {
    if (!visible(s, d)) continue;
    for (const c of s.campos) {
      if (c.type === 'note' || c.type === 'computed') continue;
      if (visible(c, d) && d[c.id] !== undefined) out[c.id] = limpiarCampo(c, d[c.id]);
    }
  }
  const p = calcularPerfil(d);
  if (p) { out.perfil_puntos = p.puntos; out.perfil_tipo = p.perfil; }
  return out;
}
