import { soloAhorro } from './schema.js';
// Flujo del formulario público: una pantalla por pregunta, con pantallas de introducción por etapa.
// Cada pantalla de tipo 'pregunta' lista ids de campos definidos en schema.js.
// Una pantalla se salta sola si su showIf es falso o si ninguno de sus campos aplica.

export const ETAPAS = ['Información personal', 'Domicilio y situación tributaria', 'Situación laboral y financiera', 'Tu perfil e inversión'];

export const PANTALLAS = [
  {
    tipo: 'pregunta', etapa: 0, id: 'correo', arte: 'crecimiento',
    titulo: 'Empieza tu ficha de cliente',
    sub: 'Con este correo te registras. Una vez revisada y aprobada tu ficha, el equipo de Global Funding te la hará llegar por Keynua para que la firmes digitalmente.',
    campos: ['email', 'acepta_terminos', 'acepta_privacidad', 'acepta_declaracion'],
  },
  {
    tipo: 'intro', etapa: 0, ilustracion: 'perfil', foto: 'oficina', fotoPos: '30% 50%', boton: 'Empezar ahora',
    titulo: '¡Hola! Vamos a crear tu perfil de inversionista.',
    texto: 'Empecemos con tus datos básicos. Es el primer paso para invertir con Global Funding.',
    puntos: [
      { icono: 'guardar', texto: 'Tu avance se guarda automáticamente en este dispositivo' },
      { icono: 'documento', texto: 'Ten tu documento de identidad vigente a la mano' },
    ],
  },
  {
    tipo: 'pregunta', etapa: 0, titulo: 'Ingresa tus datos personales', sub: 'Tal como figuran en tu documento de identidad.',
    campos: ['tipo_documento', 'tipo_documento_otro', 'numero_documento', 'nombres', 'apellido_paterno', 'apellido_materno', 'celular', 'telefono_fijo'],
  },
  {
    tipo: 'pregunta', etapa: 0, titulo: '¿Dónde y cuándo naciste?',
    campos: ['fecha_nacimiento', 'pais_nacimiento', 'ciudad_nacimiento', 'ciudad_nacimiento_ext', 'id_tributario_pais_natal', 'nacionalidad', 'tiene_otras_nacionalidades', 'otras_nacionalidades'],
  },
  {
    tipo: 'pregunta', etapa: 0, titulo: '¿Cuál es tu estado civil?',
    campos: ['estado_civil'], ocultarEtiquetas: true,
  },
  {
    tipo: 'pregunta', etapa: 0, titulo: 'Datos de tu cónyuge o pareja',
    campos: ['conyuge_nombre', 'conyuge_tipo_documento', 'conyuge_numero_documento', 'conyuge_fecha_nacimiento', 'conyuge_nacionalidad', 'regimen_patrimonial', 'fecha_matrimonio'],
  },
  {
    tipo: 'intro', etapa: 1, ilustracion: 'casa', foto: 'lima', fotoPos: '50% 70%', boton: 'Continuar',
    titulo: 'Ahora definiremos tu información de residencia.',
    texto: 'Por tu seguridad y para cumplir con la regulación, necesitamos confirmar dónde resides y dónde pagas impuestos.',
  },
  {
    tipo: 'pregunta', etapa: 1, titulo: '¿Eres domiciliado o no domiciliado en el Perú?',
    campos: ['residente_peru'], ocultarEtiquetas: true,
  },
  {
    tipo: 'pregunta', etapa: 1, titulo: '¿Dónde vives?',
    campos: ['note_no_domiciliado', 'pais_residencia', 'departamento', 'provincia', 'distrito', 'tipo_via', 'direccion', 'direccion_extranjero', 'region_extranjero', 'ciudad_extranjero', 'codigo_postal', 'direccion_contacto_peru', 'otra_residencia_fiscal'],
  },
  {
    tipo: 'pregunta', etapa: 1, titulo: '¿En qué otros países tienes residencia fiscal?',
    sub: 'Declaración de residencia fiscal (D.S. N° 256-2018-EF). Puedes añadir más de un país.',
    campos: ['residencias_fiscales'],
  },
  { tipo: 'pregunta', etapa: 1, titulo: '¿Eres US Person?', campos: ['es_us_person', 'us_tin', 'info_us_person', 'note_fatca'], ocultarEtiquetas: true },
  { tipo: 'pregunta', etapa: 1, titulo: '¿Cuentas con RUC y RUT?', campos: ['tiene_ruc', 'ruc', 'tiene_rut', 'rut'] },
  {
    tipo: 'intro', etapa: 2, ilustracion: 'metas', foto: 'sala', fotoPos: '50% 60%', boton: 'Continuar registro',
    titulo: 'Cuéntanos sobre tu actividad y tus finanzas.',
    texto: 'Te pediremos algunos datos sobre tu trabajo, tus ingresos y tu patrimonio. Forman parte de tu registro como cliente.',
  },
  {
    tipo: 'pregunta', etapa: 2, titulo: '¿Cuál es tu situación laboral actual?',
    campos: ['situacion_laboral', 'grado_instruccion', 'ocupacion', 'cargo', 'centro_trabajo', 'ruc_empleador', 'actividad_empresa', 'tiempo_laborando', 'note_jubilado'],
  },
  {
    tipo: 'pregunta', etapa: 2, titulo: '¿Has desempeñado un cargo o función pública?',
    sub: 'En el Perú o en el extranjero, en los últimos cinco (5) años. Es una exigencia de las normas de prevención del lavado de activos.',
    campos: ['pep_categorias', 'es_pep', 'conyuge_es_pep', 'familiar_es_pep'],
  },
  {
    tipo: 'pregunta', etapa: 2, titulo: 'Cuéntanos sobre ese cargo público',
    campos: ['pep_cargo', 'pep_entidad', 'pep_pais', 'pep_fecha_inicio', 'pep_fecha_cese', 'pep_administra_recursos', 'pep_familiares', 'pep_participaciones'],
  },
  { tipo: 'pregunta', etapa: 2, titulo: 'Datos de tus familiares con cargo público', campos: ['pep_relacionados'] },
  {
    tipo: 'pregunta', etapa: 2, titulo: '¿De dónde provienen los fondos que vas a invertir?',
    campos: ['origen_fondos_lugar', 'origen_fondos_paises', 'fuentes_fondos', 'fuentes_fondos_otros'],
  },
  {
    tipo: 'pregunta', etapa: 2, titulo: '¿Cuál es tu ingreso mensual bruto?',
    sub: 'Elige el rango de tus ingresos de un mes típico, antes de impuestos y descuentos.',
    campos: ['ingreso_rango'], ocultarEtiquetas: true,
  },
  {
    tipo: 'pregunta', etapa: 2, titulo: '¿Cuál es tu patrimonio total aproximado?',
    campos: ['patrimonio_rango', 'tiene_casa_propia', 'tiene_automovil', 'tiene_otros_inmuebles'],
  },
  {
    tipo: 'intro', etapa: 3, ilustracion: 'inversion', foto: 'oficina', fotoPos: '85% 50%', boton: 'Continuar',
    titulo: 'Ahora, conozcamos tu perfil.',
    texto: 'Unas preguntas rápidas sobre tus objetivos y tu experiencia. El perfil que resulte es solo referencial y no es una recomendación de inversión.',
  },
  { tipo: 'pregunta', etapa: 3, titulo: '¿Cuál es el objetivo principal de tu inversión?', campos: ['objetivo_inversion'], ocultarEtiquetas: true },
  { tipo: 'pregunta', etapa: 3, titulo: '¿Por cuánto tiempo puedes mantener tu dinero invertido sin necesitarlo?', campos: ['perfil_horizonte'], ocultarEtiquetas: true },
  { tipo: 'pregunta', etapa: 3, titulo: '¿En qué has invertido antes?', sub: 'Puedes marcar más de una opción.', campos: ['perfil_experiencia'], ocultarEtiquetas: true },
  // Si marcó "Solo ahorré, no invertí", la respuesta es "Ninguna" y esta pantalla se salta.
  { tipo: 'pregunta', etapa: 3, titulo: '¿Cuántos años de experiencia tienes invirtiendo?', campos: ['perfil_conocimiento'], ocultarEtiquetas: true, showIf: (d) => !soloAhorro(d) },
  { tipo: 'pregunta', etapa: 3, titulo: '¿Qué parte de tu patrimonio quieres invertir?', campos: ['perfil_porcentaje', 'perfil_resultado', 'note_perfil_referencial'] },
  // Cuenta individual que se abre con la ficha (las mancomunadas se abren después, desde la plataforma).
  {
    tipo: 'intro', etapa: 3, cuenta: true, ilustracion: 'inversion', foto: 'oficina', fotoPos: '60% 50%', boton: 'Continuar',
    titulo: 'Cuéntanos cómo quieres invertir.',
    texto: 'Una vez firmada y aprobada, tu ficha te registra para invertir de forma individual, a tu nombre. Cuéntanos si actuará un apoderado, en qué moneda invertirás y en qué cuentas bancarias recibirás los pagos de rendimientos y de capital que correspondan a tu inversión.',
    puntos: [{ icono: 'documento', texto: 'Si luego quieres invertir con otras personas, podrás agregar una inversión mancomunada desde tu plataforma' }],
  },
  { tipo: 'pregunta', etapa: 3, cuenta: true, titulo: '¿Actuará un apoderado en tus inversiones?', campos: ['tiene_apoderado'], ocultarEtiquetas: true },
  {
    tipo: 'pregunta', etapa: 3, cuenta: true, titulo: 'Datos de tu apoderado',
    campos: ['apoderado_nombre', 'apoderado_tipo_documento', 'apoderado_numero_documento', 'apoderado_fecha_nacimiento', 'apoderado_nacionalidad', 'apoderado_celular', 'apoderado_email'],
  },
  {
    tipo: 'pregunta', etapa: 3, cuenta: true, titulo: 'Domicilio y poder de tu apoderado',
    campos: ['apoderado_pais_residencia', 'apoderado_direccion', 'apoderado_partida', 'apoderado_asiento', 'apoderado_oficina_registral', 'apoderado_poder_archivo'],
  },
  { tipo: 'pregunta', etapa: 3, cuenta: true, titulo: '¿En qué moneda invertirás?', sub: 'El monto es referencial; puedes dejarlo en blanco.', campos: ['moneda_inversion', 'monto_pen', 'monto_usd'] },
  { tipo: 'pregunta', etapa: 3, cuenta: true, titulo: '¿En qué cuentas recibirás tus pagos?', campos: ['info_cuentas_titular', 'cuentas_bancarias'] },
  {
    tipo: 'pregunta', etapa: 3, id: 'declaraciones', titulo: 'Declaraciones juradas',
    sub: 'Último paso: confirma tus declaraciones y envía tu ficha. Una vez revisada y aprobada, el equipo de Global Funding te la hará llegar por Keynua para que la firmes digitalmente.',
    campos: ['dj_veracidad', 'dj_origen_licito', 'dj_residencia_fiscal', 'dj_beneficiario_final'],
  },
  {
    tipo: 'pregunta', etapa: 3, id: 'autorizaciones', titulo: 'Autorizaciones', final: true,
    sub: 'Revisa cómo usaremos tus datos, incluidos tus datos económicos y financieros, y marca tus autorizaciones.',
    campos: ['autoriza_datos', 'autoriza_cuentas', 'autoriza_comercial', 'lugar_firma', 'fecha_firma', 'info_revision'],
  },
];

// ---- Apertura de cuenta desde la plataforma (grupo 'cuenta' en schema.js) ----
export const ETAPAS_CUENTA = ['Titularidad', 'Apoderado', 'Inversión y pagos', 'Aceptación'];

export const PANTALLAS_CUENTA = [
  // Desde la plataforma solo se abren cuentas mancomunadas (la individual se abre con la ficha).
  {
    tipo: 'pregunta', etapa: 0, titulo: '¿Con quién compartes esta inversión?', sub: 'Tus datos de cliente ya están registrados; solo completa lo de esta inversión mancomunada.',
    campos: ['tipo_mancomunada', 'porcentaje_titular', 'reparto_participacion', 'cotitulares'],
  },
  { tipo: 'pregunta', etapa: 1, titulo: '¿Actuará un apoderado en esta inversión?', campos: ['tiene_apoderado'], ocultarEtiquetas: true },
  {
    tipo: 'pregunta', etapa: 1, titulo: 'Datos de tu apoderado',
    campos: ['apoderado_nombre', 'apoderado_tipo_documento', 'apoderado_numero_documento', 'apoderado_fecha_nacimiento', 'apoderado_nacionalidad', 'apoderado_celular', 'apoderado_email'],
  },
  {
    tipo: 'pregunta', etapa: 1, titulo: 'Domicilio y poder de tu apoderado',
    campos: ['apoderado_pais_residencia', 'apoderado_direccion', 'apoderado_partida', 'apoderado_asiento', 'apoderado_oficina_registral', 'apoderado_poder_archivo'],
  },
  { tipo: 'pregunta', etapa: 2, titulo: '¿En qué moneda invertirás?', sub: 'El monto es referencial; puedes dejarlo en blanco.', campos: ['moneda_inversion', 'monto_pen', 'monto_usd'] },
  { tipo: 'pregunta', etapa: 2, titulo: '¿En qué cuentas recibirás tus pagos?', campos: ['info_cuentas_titulares', 'cuentas_bancarias'] },
  { tipo: 'pregunta', etapa: 3, titulo: 'Revisa y acepta', final: true, campos: ['acepta_anexo', 'info_codigo'] },
];

// Modificar una mancomunada ya aceptada: solo apoderado, moneda y cuentas bancarias (no titulares ni participación).
export const ETAPAS_CAMBIO_CUENTA = ['Apoderado', 'Inversión y pagos', 'Aceptación'];
export const PANTALLAS_CAMBIO_CUENTA = PANTALLAS_CUENTA.filter((p) => p.etapa > 0).map((p) => (p.final
  ? { ...p, etapa: p.etapa - 1, titulo: 'Revisa y propón el cambio', campos: ['acepta_cambio', 'info_codigo'] }
  : { ...p, etapa: p.etapa - 1 }));

