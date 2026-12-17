// Pantallas de los formularios por pasos. Los campos se definen en compartido/schema.js; aquí solo se decide cómo se preguntan.
// Cada pantalla agrupa lo que se responde junto. Se salta sola si ninguno de sus campos aplica.
import { soloAhorro } from '../../compartido/schema.js';

export const ETAPAS = ['Información personal', 'Domicilio e impuestos', 'Trabajo y finanzas', 'Perfil e inversión', 'Revisión y envío'];

const APODERADO = [
  { campos: ['tiene_apoderado'] },
  { titulo: 'Datos del apoderado', campos: ['apoderado_nombre', 'apoderado_tipo_documento', 'apoderado_numero_documento', 'apoderado_fecha_nacimiento', 'apoderado_nacionalidad', 'apoderado_celular', 'apoderado_email', 'apoderado_pais_residencia', 'apoderado_direccion'] },
  { titulo: 'Poder registrado', campos: ['apoderado_partida', 'apoderado_oficina_registral', 'apoderado_asiento', 'apoderado_poder_archivo'] },
];
const MONTO = { titulo: 'Monto que tienes en mente', texto: 'Las cuotas del fondo están en soles. El monto es referencial y puedes dejarlo en blanco.', campos: ['monto_pen'] };

export const PANTALLAS = [
  {
    tipo: 'intro', etapa: 0, foto: 'oficina', fotoPos: '30% 50%', boton: 'Empezar',
    titulo: 'Completa tu ficha de cliente',
    texto: 'Es el paso previo para invertir con Global Funding. Nuestro equipo la revisará y, una vez aprobada, te la enviará por Keynua para que la firmes digitalmente.',
    puntosTitulo: 'Ten a la mano',
    puntos: [
      { icono: 'id-card', texto: 'Tu documento de identidad vigente' },
      { icono: 'landmark', texto: 'El número y el CCI de una cuenta bancaria a tu nombre' },
      { icono: 'receipt-text', texto: 'Tu RUC, si tienes' },
      { icono: 'users', texto: 'Los datos de tu cónyuge o pareja, si corresponde' },
    ],
    cierre: 'Tu avance se guarda cifrado en tu usuario. Puedes salir y continuar después.',
  },
  { tipo: 'pregunta', etapa: 0, id: 'correo', titulo: 'Antes de empezar', sub: 'Revisa y acepta los documentos que rigen tu registro.', campos: ['email', 'acepta_terminos', 'acepta_declaracion'] },
  {
    tipo: 'pregunta', etapa: 0, titulo: 'Tus datos personales', sub: 'Escríbelos tal como figuran en tu documento de identidad.',
    grupos: [
      { titulo: 'Identidad', campos: ['tipo_documento', 'numero_documento', 'tipo_documento_otro', 'nombres', 'apellido_paterno', 'apellido_materno'] },
      { titulo: 'Teléfonos', campos: ['celular', 'telefono_fijo'] },
    ],
  },
  {
    tipo: 'pregunta', etapa: 0, titulo: 'Nacimiento y nacionalidad',
    grupos: [
      { titulo: 'Nacimiento', campos: ['fecha_nacimiento', 'pais_nacimiento', 'ciudad_nacimiento', 'ciudad_nacimiento_ext', 'id_tributario_pais_natal'] },
      { titulo: 'Nacionalidad', campos: ['nacionalidad', 'tiene_otras_nacionalidades', 'otras_nacionalidades'] },
    ],
  },
  {
    tipo: 'pregunta', etapa: 0, titulo: 'Estado civil',
    grupos: [
      { campos: ['estado_civil'] },
      { titulo: 'Datos de tu cónyuge o pareja', campos: ['conyuge_nombre', 'conyuge_tipo_documento', 'conyuge_numero_documento', 'conyuge_fecha_nacimiento', 'conyuge_nacionalidad', 'regimen_patrimonial', 'fecha_matrimonio'] },
    ],
  },
  {
    tipo: 'pregunta', etapa: 1, titulo: '¿Dónde vives?',
    grupos: [
      { campos: ['residente_peru'] },
      { titulo: 'Dirección', campos: ['note_no_domiciliado', 'pais_residencia', 'departamento', 'provincia', 'distrito', 'tipo_via', 'direccion', 'direccion_extranjero', 'region_extranjero', 'ciudad_extranjero', 'codigo_postal', 'direccion_contacto_peru'] },
    ],
  },
  {
    tipo: 'pregunta', etapa: 1, titulo: 'Tu situación tributaria', sub: 'Las normas tributarias nos exigen confirmar dónde pagas impuestos.',
    grupos: [
      { titulo: 'En el Perú', campos: ['tiene_ruc', 'ruc', 'tiene_rut', 'rut'] },
      { titulo: 'En otros países', campos: ['otra_residencia_fiscal', 'residencias_fiscales', 'es_us_person', 'us_tin', 'info_us_person'] },
    ],
  },
  {
    tipo: 'pregunta', etapa: 2, titulo: 'Tu trabajo', sub: 'Las normas de prevención del lavado de activos nos exigen conocer tu actividad y el origen de tus fondos.',
    grupos: [
      { campos: ['situacion_laboral', 'grado_instruccion', 'ocupacion'] },
      { titulo: 'Centro de trabajo', campos: ['note_jubilado', 'centro_trabajo', 'cargo', 'ruc_empleador', 'actividad_empresa', 'tiempo_laborando'] },
    ],
  },
  {
    tipo: 'pregunta', etapa: 2, titulo: '¿Has tenido un cargo o función pública?',
    sub: 'En el Perú o en el extranjero, en los últimos cinco (5) años. A quien lo tuvo se le llama persona expuesta políticamente (PEP).',
    campos: ['pep_categorias', 'es_pep', 'conyuge_es_pep', 'familiar_es_pep'],
  },
  {
    tipo: 'pregunta', etapa: 2, titulo: 'Detalle del cargo público',
    grupos: [
      { titulo: 'Tu cargo', campos: ['pep_cargo', 'pep_entidad', 'pep_pais', 'pep_fecha_inicio', 'pep_fecha_cese', 'pep_administra_recursos'] },
      { titulo: 'Tus familiares y empresas', campos: ['pep_familiares', 'pep_participaciones'] },
      { titulo: 'Familiares con cargo público', campos: ['pep_relacionados'] },
    ],
  },
  { tipo: 'pregunta', etapa: 2, titulo: 'Origen de tus fondos', campos: ['origen_fondos_lugar', 'origen_fondos_paises', 'fuentes_fondos', 'fuentes_fondos_otros'] },
  {
    tipo: 'pregunta', etapa: 2, titulo: 'Tus ingresos y tu patrimonio', sub: 'Basta con un rango aproximado, en soles.',
    grupos: [{ campos: ['ingreso_rango'] }, { campos: ['patrimonio_rango'] }, { titulo: '¿Tienes alguno de estos bienes?', campos: ['tiene_casa_propia', 'tiene_automovil', 'tiene_otros_inmuebles'] }],
  },
  { tipo: 'pregunta', etapa: 3, titulo: 'Qué buscas al invertir', campos: ['objetivo_inversion', 'perfil_horizonte'] },
  // Si marcó "Solo ahorré, no invertí", los años de experiencia son "Ninguna" y no se preguntan.
  { tipo: 'pregunta', etapa: 3, titulo: 'Tu experiencia invirtiendo', campos: ['perfil_experiencia', 'perfil_conocimiento'] },
  { tipo: 'pregunta', etapa: 3, titulo: 'Tu perfil referencial', campos: ['perfil_porcentaje', 'perfil_resultado', 'info_perfil'] },
  // Inversión individual que se abre con la ficha (las mancomunadas se agregan después, desde la plataforma).
  {
    tipo: 'pregunta', etapa: 3, titulo: 'Tu inversión individual', sub: 'Es la que estará solo a tu nombre. Más adelante podrás agregar una inversión mancomunada desde tu plataforma.',
    grupos: [MONTO, { titulo: 'Cuenta donde recibirás tus pagos', campos: ['info_cuentas_titular', 'cuentas_bancarias'] }],
  },
  { tipo: 'pregunta', etapa: 3, titulo: '¿Actuará un apoderado por ti?', sub: 'Es una persona con un poder inscrito en Registros Públicos para representarte.', ocultarEtiquetas: true, grupos: APODERADO },
  { tipo: 'revision', etapa: 4, id: 'revision', titulo: 'Revisa tus respuestas', sub: 'Comprueba que todo esté correcto. Si algo no lo está, edítalo y volverás aquí.' },
  { tipo: 'pregunta', etapa: 4, id: 'declaraciones', titulo: 'Declaraciones juradas', campos: ['dj_veracidad', 'dj_origen_licito', 'dj_residencia_fiscal', 'dj_beneficiario_final'] },
  {
    tipo: 'pregunta', etapa: 4, id: 'autorizaciones', titulo: 'Autorizaciones y envío', sub: 'Revisa cómo usaremos tus datos, incluidos los económicos y financieros, y marca tus autorizaciones.', final: true,
    campos: ['autoriza_datos', 'autoriza_cuentas', 'autoriza_comercial', 'lugar_firma', 'fecha_firma', 'info_revision'],
  },
];

// ---- Inversión mancomunada desde la plataforma (grupo 'cuenta' en schema.js) ----
export const ETAPAS_CUENTA = ['Titularidad', 'Apoderado', 'Inversión y pagos', 'Aceptación'];
export const PANTALLAS_CUENTA = [
  {
    tipo: 'pregunta', etapa: 0, titulo: '¿Con quién compartes esta inversión?', sub: 'Tus datos de cliente ya están registrados. Completa solo lo de esta inversión mancomunada.',
    grupos: [{ campos: ['tipo_mancomunada'] }, { titulo: 'Participación', campos: ['porcentaje_titular', 'reparto_participacion'] }, { titulo: 'Demás titulares', campos: ['cotitulares'] }],
  },
  { tipo: 'pregunta', etapa: 1, titulo: '¿Actuará un apoderado en esta inversión?', ocultarEtiquetas: true, grupos: APODERADO },
  { tipo: 'pregunta', etapa: 2, titulo: 'Monto y cuentas de pago', grupos: [MONTO, { titulo: 'Cuentas donde recibirán sus pagos', campos: ['info_cuentas_titulares', 'cuentas_bancarias'] }] },
  { tipo: 'pregunta', etapa: 3, titulo: 'Revisa y acepta', final: true, campos: ['acepta_anexo', 'info_codigo'] },
];

// Modificar una mancomunada ya aceptada: solo apoderado y cuentas (no titulares ni participación).
export const ETAPAS_CAMBIO_CUENTA = ['Apoderado', 'Inversión y pagos', 'Aceptación'];
export const PANTALLAS_CAMBIO_CUENTA = PANTALLAS_CUENTA.filter((p) => p.etapa > 0).map((p) => (p.final
  ? { ...p, etapa: p.etapa - 1, titulo: 'Revisa y propón el cambio', campos: ['acepta_cambio', 'info_codigo'] }
  : { ...p, etapa: p.etapa - 1 }));

/**
 * Ajustes de cada campo en el paso a paso: ancho (w, de 12 columnas), trato de "tú" y ayudas. Las etiquetas formales
 * del esquema siguen en el PDF y en el panel del equipo. Los campos de una fila se nombran "repetidor.campo".
 */
const POR_QUE = 'Por qué lo pedimos';
const SI_NO_EN_FILA = { w: 12, enFila: true };
const documento = { label: 'Número de documento', w: 6 };
export const AJUSTES = {
  email: { w: 12 },
  tipo_documento: { w: 6 }, tipo_documento_otro: { w: 12, label: '¿Qué documento es?' }, numero_documento: documento,
  nombres: { w: 12, autocompletar: 'given-name' }, apellido_paterno: { w: 6, autocompletar: 'family-name' }, apellido_materno: { w: 6 },
  celular: { w: 12 }, telefono_fijo: { w: 6 },
  fecha_nacimiento: { w: 6, autocompletar: 'bday' }, pais_nacimiento: { w: 6 }, ciudad_nacimiento: { w: 6, label: 'Departamento de nacimiento' }, ciudad_nacimiento_ext: { w: 6 },
  id_tributario_pais_natal: { w: 12, label: 'Número de identificación tributaria en tu país de nacimiento' },
  nacionalidad: { w: 6 }, tiene_otras_nacionalidades: { ...SI_NO_EN_FILA, label: '¿Tienes otra nacionalidad?' },
  otras_nacionalidades: { nombreFila: 'Nacionalidad' }, 'otras_nacionalidades.pais': { w: 12 }, 'otras_nacionalidades.tipo_documento': { w: 6 }, 'otras_nacionalidades.numero_documento': documento,
  estado_civil: { label: '¿Cuál es tu estado civil?', ayudaTitulo: POR_QUE },
  conyuge_tipo_documento: { w: 6 }, conyuge_numero_documento: documento, conyuge_fecha_nacimiento: { w: 6 }, conyuge_nacionalidad: { w: 6 }, regimen_patrimonial: { w: 12 }, fecha_matrimonio: { w: 6, label: 'Fecha de matrimonio o unión' },
  residente_peru: {
    label: '¿Eres domiciliado en el Perú?', ayudaTitulo: 'Qué dice la norma',
    detalles: { si: 'Permaneces en el Perú más de 183 días en un periodo de 12 meses', no: 'No superas ese plazo' },
  },
  pais_residencia: { w: 6 }, departamento: { w: 6 }, provincia: { w: 6 }, distrito: { w: 6 }, tipo_via: { w: 4 },
  direccion: { w: 8, label: 'Dirección', help: 'Nombre de la vía, número, interior y urbanización.', autocompletar: 'street-address' },
  direccion_extranjero: { label: 'Dirección', help: 'Calle, número y departamento o apartamento.' }, region_extranjero: { w: 6 }, ciudad_extranjero: { w: 6 }, codigo_postal: { w: 4, autocompletar: 'postal-code' }, direccion_contacto_peru: { w: 8 },
  tiene_ruc: { ...SI_NO_EN_FILA, label: '¿Tienes RUC?', options: [{ value: 'si', label: 'Sí' }, { value: 'no', label: 'No' }] }, ruc: { w: 6, label: 'Número de RUC' },
  tiene_rut: { ...SI_NO_EN_FILA, label: '¿Tienes RUT?', options: [{ value: 'si', label: 'Sí' }, { value: 'no', label: 'No' }], help: 'Es el Registro Único de Titulares de CAVALI. Lo tienes si ya invertiste en la Bolsa de Valores de Lima.' }, rut: { w: 6, label: 'Número de RUT' },
  otra_residencia_fiscal: SI_NO_EN_FILA,
  residencias_fiscales: { nombreFila: 'País', help: 'Declaración de residencia fiscal (D.S. N.° 256-2018-EF). Puedes añadir más de un país.' }, 'residencias_fiscales.pais': { w: 12 }, 'residencias_fiscales.nit': { w: 6, label: 'Número tributario (NIT o TIN)' }, 'residencias_fiscales.motivo_sin_nit': { w: 6, label: 'Si no lo tienes, motivo' }, 'residencias_fiscales.motivo_detalle': { label: 'Explica el motivo' },
  es_us_person: { ...SI_NO_EN_FILA, label: '¿Eres US Person?' }, info_us_person: { titulo: 'Quién es US Person' },
  situacion_laboral: { type: 'radio', label: '¿A qué te dedicas?' }, grado_instruccion: { w: 6 }, ocupacion: { w: 6, label: 'Profesión u ocupación' },
  centro_trabajo: { w: 12, label: 'Nombre de la empresa o centro de trabajo' }, cargo: { w: 6 }, ruc_empleador: { w: 6 }, actividad_empresa: { w: 6, label: 'Actividad de la empresa' }, tiempo_laborando: { w: 6, label: 'Tiempo trabajando ahí' },
  note_jubilado: { text: 'Indica los datos de tu último centro de trabajo o tu última actividad económica.' },
  es_pep: { ...SI_NO_EN_FILA, label: '¿Eres PEP?' }, conyuge_es_pep: { ...SI_NO_EN_FILA, label: '¿Tu cónyuge o conviviente es PEP?' }, familiar_es_pep: { ...SI_NO_EN_FILA, label: '¿Algún pariente tuyo hasta el 2° grado de consanguinidad o afinidad es PEP?' },
  pep_pais: { w: 12 }, pep_fecha_inicio: { w: 6 }, pep_fecha_cese: { w: 6, label: 'Fecha de cese' }, pep_administra_recursos: { ...SI_NO_EN_FILA, label: '¿Tus funciones implican administrar recursos públicos?' },
  pep_familiares: { nombreFila: 'Familiar', label: 'Tus familiares de 1.er y 2.º grado, incluidos los de tu cónyuge' }, pep_participaciones: { nombreFila: 'Empresa', label: 'Empresas o entes jurídicos donde tienes 25 % o más del capital' },
  'pep_participaciones.razon_social': { w: 12 }, 'pep_participaciones.ruc': { w: 6 }, 'pep_participaciones.porcentaje': { w: 6 },
  pep_relacionados: { nombreFila: 'Familiar', label: 'Cónyuge o parientes que son PEP', addLabel: 'Agregar familiar' }, 'pep_relacionados.parentesco': { w: 5 }, 'pep_relacionados.nombre': { w: 7 }, 'pep_relacionados.cargo': { w: 5 }, 'pep_relacionados.entidad': { w: 7 },
  origen_fondos_lugar: { label: '¿Dónde generas principalmente tus ingresos?' }, origen_fondos_paises: { label: '¿De qué países provienen?' }, fuentes_fondos: { label: '¿De dónde sale el dinero que vas a invertir?', help: 'Puedes marcar más de una opción.' }, fuentes_fondos_otros: { label: '¿Cuáles otras?' },
  ingreso_rango: { label: 'Ingreso mensual bruto' },
  patrimonio_rango: { label: 'Patrimonio total estimado', help: 'Inmuebles, vehículos, ahorros, inversiones y otros activos, menos deudas. En sociedad de gananciales incluye los bienes propios y comunes. Si tienes bienes en dólares, conviértelos con TC 3.4.' },
  tiene_casa_propia: SI_NO_EN_FILA, tiene_automovil: SI_NO_EN_FILA, tiene_otros_inmuebles: SI_NO_EN_FILA,
  objetivo_inversion: { label: '¿Cuál es tu objetivo principal?' }, perfil_horizonte: { label: '¿Por cuánto tiempo puedes mantener tu dinero invertido sin necesitarlo?' },
  perfil_experiencia: { label: '¿En qué has invertido antes?', help: 'Puedes marcar más de una opción.' }, perfil_conocimiento: { label: '¿Cuántos años de experiencia tienes invirtiendo?', showIf: (d) => !soloAhorro(d) },
  perfil_resultado: { vacio: 'Responde las preguntas anteriores para verlo' },
  tiene_apoderado: { label: '¿Actuará un apoderado?' },
  apoderado_tipo_documento: { w: 6 }, apoderado_numero_documento: documento, apoderado_fecha_nacimiento: { w: 6 }, apoderado_nacionalidad: { w: 6 }, apoderado_celular: { w: 12 }, apoderado_email: { w: 12 }, apoderado_pais_residencia: { w: 5 }, apoderado_direccion: { w: 7 },
  apoderado_partida: { w: 6, label: 'Partida registral' }, apoderado_oficina_registral: { w: 6 }, apoderado_asiento: { w: 6, label: 'Número de asiento' },
  monto_pen: { w: 6, label: 'Monto referencial', prefijo: 'S/' },
  porcentaje_titular: { w: 5 }, reparto_participacion: { w: 7 },
  cotitulares: { nombreFila: 'Titular', rotuloOculto: true }, 'cotitulares.tipo_documento': { w: 6 }, 'cotitulares.numero_documento': documento, 'cotitulares.nombre': { w: 12 }, 'cotitulares.email': { w: 12 }, 'cotitulares.relacion': { w: 6 }, 'cotitulares.porcentaje': { w: 6 },
  cuentas_bancarias: { nombreFila: 'Cuenta', rotuloOculto: true }, 'cuentas_bancarias.banco': { w: 12 }, 'cuentas_bancarias.moneda': { w: 6 }, 'cuentas_bancarias.tipo_cuenta': { w: 6, label: 'Tipo de cuenta' },
  'cuentas_bancarias.numero_cuenta': { w: 12, label: 'Número de cuenta', help: 'Sin guiones ni espacios.' }, 'cuentas_bancarias.cci': { w: 12, label: 'Código de cuenta interbancario (CCI)', help: 'Son 20 dígitos. Lo encuentras en la aplicación o la web de tu banco.' }, 'cuentas_bancarias.swift': { w: 12 },
  'cuentas_bancarias.solo_titular': { label: '¿La cuenta está solo a tu nombre?' },
};
