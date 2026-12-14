// Flujo del formulario público: una pantalla por pregunta, con pantallas de introducción por etapa.
// Cada pantalla de tipo 'pregunta' lista ids de campos definidos en schema.js.
// Una pantalla se salta sola si su showIf es falso o si ninguno de sus campos aplica.

export const ETAPAS = ['Información personal', 'Domicilio y situación tributaria', 'Situación laboral y financiera', 'Tu inversión', 'Firma'];

export const PANTALLAS = [
  {
    tipo: 'pregunta', etapa: 0, id: 'correo', arte: 'registro',
    titulo: 'Empieza tu registro',
    sub: 'Ingresa tu correo electrónico. Ahí te enviaremos tu ficha para que la firmes digitalmente.',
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
    campos: ['fecha_nacimiento', 'pais_nacimiento', 'ciudad_nacimiento', 'id_tributario_pais_natal', 'nacionalidad', 'tiene_otras_nacionalidades', 'otras_nacionalidades'],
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
    texto: 'Para ofrecerte las inversiones que mejor se adapten a ti, necesitamos conocer tu punto de partida.',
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
    tipo: 'pregunta', etapa: 2, titulo: '¿Cuánto ganas al mes?',
    campos: ['moneda_ingresos', 'ingreso_mensual', 'ingreso_mensual_soles'],
  },
  {
    tipo: 'pregunta', etapa: 2, titulo: '¿Cuál es tu patrimonio total aproximado?',
    campos: ['patrimonio_rango', 'tiene_casa_propia', 'tiene_automovil', 'tiene_otros_inmuebles'],
  },
  {
    tipo: 'intro', etapa: 3, ilustracion: 'inversion', foto: 'oficina', fotoPos: '85% 50%', boton: 'Continuar',
    titulo: 'Ahora, hablemos de tu inversión.',
    texto: 'Unas preguntas rápidas para conocer tu perfil como inversionista y a dónde enviaremos tus pagos.',
  },
  { tipo: 'pregunta', etapa: 3, titulo: '¿Cómo será la titularidad de tu inversión?', campos: ['tipo_titularidad', 'tipo_mancomunada', 'cotitulares'], ocultarEtiquetas: true },
  {
    tipo: 'pregunta', etapa: 3, titulo: 'Datos de tu apoderado',
    campos: ['apoderado_nombre', 'apoderado_tipo_documento', 'apoderado_numero_documento', 'apoderado_fecha_nacimiento', 'apoderado_nacionalidad', 'apoderado_celular', 'apoderado_email'],
  },
  {
    tipo: 'pregunta', etapa: 3, titulo: 'Domicilio y poder de tu apoderado',
    campos: ['apoderado_pais_residencia', 'apoderado_direccion', 'apoderado_partida', 'apoderado_asiento', 'apoderado_oficina_registral', 'apoderado_poder_archivo'],
  },
  { tipo: 'pregunta', etapa: 3, titulo: '¿Cuál es el objetivo principal de tu inversión?', campos: ['objetivo_inversion'], ocultarEtiquetas: true },
  { tipo: 'pregunta', etapa: 3, titulo: '¿Por cuánto tiempo puedes mantener tu dinero invertido sin necesitarlo?', campos: ['perfil_horizonte'], ocultarEtiquetas: true },
  { tipo: 'pregunta', etapa: 3, titulo: 'Si el valor de tu inversión cayera 15 % en pocos meses, ¿qué harías?', campos: ['perfil_riesgo'], ocultarEtiquetas: true },
  { tipo: 'pregunta', etapa: 3, titulo: '¿En qué tipo de instrumentos has invertido antes?', campos: ['perfil_experiencia'], ocultarEtiquetas: true },
  { tipo: 'pregunta', etapa: 3, titulo: '¿Cuántos años de experiencia tienes invirtiendo?', campos: ['perfil_conocimiento'], ocultarEtiquetas: true },
  { tipo: 'pregunta', etapa: 3, titulo: '¿Qué parte de tu patrimonio representa esta inversión?', campos: ['perfil_porcentaje'], ocultarEtiquetas: true },
  { tipo: 'pregunta', etapa: 3, titulo: '¿Cuánto piensas invertir?', campos: ['perfil_resultado', 'moneda_inversion', 'monto_pen', 'monto_usd'] },
  {
    tipo: 'pregunta', etapa: 3, titulo: '¿En qué cuentas te pagaremos?',
    sub: 'Las cuentas deben estar a tu nombre. Las usaremos para los pagos y devoluciones que correspondan a tus inversiones.',
    campos: ['cuentas_bancarias', 'note_eecc'],
  },
  {
    tipo: 'intro', etapa: 4, ilustracion: 'firma', foto: 'sala', fotoPos: '50% 85%', boton: 'Continuar',
    titulo: 'Último paso: revisa y firma.',
    texto: 'Confirma tus declaraciones y envía tu ficha. Te llegará por correo para firmarla digitalmente con Keynua, sin imprimir nada.',
    puntos: [
      { icono: 'documento', texto: 'Antes de firmar, revisa con atención la ficha y sus anexos que te enviaremos por correo' },
    ],
  },
  {
    tipo: 'pregunta', etapa: 4, id: 'declaraciones', titulo: 'Declaraciones juradas',
    campos: ['dj_veracidad', 'dj_origen_licito', 'dj_residencia_fiscal', 'dj_beneficiario_final'],
  },
  {
    tipo: 'pregunta', etapa: 4, id: 'autorizaciones', titulo: 'Autorizaciones', final: true,
    campos: ['autoriza_datos', 'autoriza_comercial', 'lugar_firma', 'fecha_firma', 'info_revision'],
  },
];
