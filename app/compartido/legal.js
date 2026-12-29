// Borradores de textos legales de Global Funding. Pendientes de revisión por un abogado.

const ENTIDAD = {
  razon: 'GLOBAL FUNDING S.A.C.',
  ruc: '20610854533',
  domicilio: 'Calle Antequera 777, piso 6, San Isidro',
  correo: 'inversionista@globalfunding.com.pe',

};

// Correo de las constancias INS-2026-8505 y INS-2026-8507, del 22/12/2026. Si se crea uno propio para esto, actualizar también las inscripciones.
const CORREO_DATOS = 'jbarrientos@globalfunding.com.pe';

const AVISO = 'BORRADOR – pendiente de revisión legal.';

export const TERMINOS = {
  titulo: 'Términos y Condiciones de Uso',
  actualizado: 'Versión borrador · diciembre 2026',
  secciones: [
    ['1. Quiénes somos', [
      `Global Funding es una marca de ${ENTIDAD.razon}, con RUC ${ENTIDAD.ruc} y domicilio en ${ENTIDAD.domicilio}, Lima, Perú (en adelante, "Global Funding").`,
      `Estos Términos y Condiciones regulan el uso del formulario de contacto de la página web de Global Funding y de la ficha de registro de clientes (en conjunto, la "Plataforma"). Al marcar la casilla de aceptación, declaras haberlos leído y aceptado.`,
      'GLOBAL FUNDING S.A.C. es una Sociedad Gestora de Fondos de Inversión exclusivamente privados. No es una entidad licenciada ni supervisada por la Superintendencia del Mercado de Valores (SMV), y los fondos que administra no son supervisados por la SMV y se colocan exclusivamente por oferta privada.',
    ]],
    ['2. Objeto de la Plataforma', [
      'La Plataforma permite a personas naturales registrarse como clientes de Global Funding, completar su ficha de registro, declarar la información requerida por la normativa aplicable y firmar digitalmente su ficha. Una vez registrados, permite también actualizar sus datos, agregar inversiones mancomunadas y ver sus inversiones.',
      'El registro no implica la aceptación automática como cliente ni la realización de una inversión. Global Funding evaluará la información recibida y podrá solicitar documentos adicionales o rechazar la solicitud conforme a sus políticas internas.',
    ]],
    ['3. Requisitos para registrarte', [
      'Debes ser mayor de 18 años, tener capacidad legal para contratar y contar con un documento de identidad vigente.',
      'Debes registrarte a nombre propio. Si actúas mediante apoderado, este deberá acreditar sus facultades con poder vigente inscrito cuando corresponda.',
    ]],
    ['4. Veracidad de la información', [
      'Te comprometes a brindar información verdadera, completa y actualizada, y a comunicar cualquier cambio. La información que declares tiene carácter de declaración jurada.',
      'Global Funding utiliza esta información para cumplir sus obligaciones de debida diligencia, prevención del lavado de activos y del financiamiento del terrorismo, identificación de beneficiarios finales (D. Leg. N° 1372 y su reglamento) e intercambio de información financiera con fines tributarios (D.S. N° 256-2018-EF), entre otras.',
      'Proporcionar información falsa o incompleta puede dar lugar al rechazo de tu registro o a la terminación de la relación comercial, sin perjuicio de las responsabilidades legales que correspondan.',
    ]],
    ['5. Firma digital', [
      'Una vez revisada y aprobada tu ficha, el equipo de Global Funding te la hará llegar por Keynua, proveedor de firma electrónica, para que la firmes digitalmente. La firma electrónica tiene la misma validez que la firma manuscrita, conforme a la Ley N° 27269 y su reglamento.',
      'Las actualizaciones de datos y las inversiones mancomunadas que agregues después se incorporan como anexos de tu ficha con tu aceptación desde la Plataforma, sin una nueva firma.',
    ]],
    ['6. Riesgos de inversión', [
      'Toda inversión implica riesgos, incluida la posible pérdida parcial o total del capital. Las rentabilidades pasadas no garantizan rentabilidades futuras.',
      'La información de la Plataforma no constituye asesoría de inversión personalizada. Antes de invertir, revisa la documentación de cada producto y, de ser necesario, consulta con un asesor independiente.',
    ]],
    ['7. Uso adecuado', [
      'No debes usar la Plataforma para fines ilícitos, suplantar la identidad de terceros, introducir código malicioso ni intentar acceder sin autorización a sus sistemas.',
    ]],
    ['8. Propiedad intelectual', [
      'La marca Global Funding, sus logotipos, diseños, textos y demás contenido de la Plataforma pertenecen a Global Funding o a sus licenciantes. No está permitido reproducirlos sin autorización previa y por escrito.',
    ]],
    ['9. Responsabilidad', [
      'Global Funding adopta medidas razonables para que la Plataforma funcione de forma continua y segura, pero no garantiza que esté libre de interrupciones o errores. No será responsable por daños derivados de causas ajenas a su control o del uso indebido de la Plataforma por parte del usuario.',
    ]],
    ['10. Datos personales', [
      'El tratamiento de tus datos personales se rige por nuestra Política de Privacidad, que forma parte de estos Términos y Condiciones.',
    ]],
    ['11. Cambios', [
      'Global Funding puede modificar estos Términos y Condiciones. La versión vigente estará siempre publicada en la Plataforma con su fecha de actualización.',
    ]],
    ['12. Ley aplicable y contacto', [
      'Estos Términos y Condiciones se rigen por las leyes de la República del Perú. Cualquier controversia se someterá a los jueces y tribunales del distrito judicial de Lima Cercado, salvo que la normativa de protección al consumidor disponga otra cosa.',
      `Para consultas, escríbenos a ${ENTIDAD.correo}.`,
    ]],
  ],
};

// Cubre los diez puntos que exige el art. 6.1 del D.S. 016-2024-JUS.
export const PRIVACIDAD = {
  titulo: 'Política de Privacidad y Tratamiento de Datos Personales',
  actualizado: 'Versión borrador, 23 de diciembre de 2026',
  secciones: [
    ['1. Quién es responsable de tus datos', [
      `${ENTIDAD.razon} (Global Funding), con RUC ${ENTIDAD.ruc} y domicilio en ${ENTIDAD.domicilio}, Lima, Perú. Tratamos tus datos conforme a la Ley N.° 29733, Ley de Protección de Datos Personales, y su Reglamento, aprobado por el D.S. N.° 016-2024-JUS. Para cualquier consulta sobre tus datos, escríbenos a ${CORREO_DATOS}.`,
    ]],
    ['2. Bancos de datos personales', [
      'Los datos personales que nos proporcionas se incorporan a los siguientes bancos de datos, inscritos en el Registro Nacional de Protección de Datos Personales:',
      '"Inversionistas de los fondos privados administrados por Global Funding S.A.C.", código PJ-2026-7247.',
      '"Potenciales inversionistas de los fondos privados administrados por Global Funding S.A.C.", código PJ-2026-7249.',
      `Titular: Global Funding S.A.C., RUC ${ENTIDAD.ruc}, con domicilio en Calle Antequera N.° 777, piso 6, San Isidro, Lima.`,
      'Finalidad para inversionistas: verificar tu identidad, aplicar la debida diligencia y la prevención de lavado de activos, y gestionar suscripciones, rescates, pagos de rendimientos, reportes y obligaciones legales.',
      'Finalidad para potenciales inversionistas: atender tus consultas, evaluar tu perfil, enviarte información con tu autorización y gestionar tu eventual incorporación como inversionista.',
      'Proveedores y transferencia internacional: para prestar nuestros servicios, tus datos pueden almacenarse o tratarse a través de proveedores ubicados fuera del Perú: Hostinger International Ltd. (Brasil), que aloja nuestro servidor, y Google LLC, Microsoft Corporation y Meta Platforms Inc. (Estados Unidos).',
      `Tus derechos: puedes ejercer tus derechos de información, acceso, rectificación, cancelación y oposición escribiendo a ${CORREO_DATOS} o en el domicilio indicado. Si consideras que no fuiste atendido, puedes presentar una reclamación ante la Autoridad Nacional de Protección de Datos Personales.`,
    ]],
    ['3. Qué datos usamos', [
      'Identificación y contacto: nombres, documento de identidad, fecha y lugar de nacimiento, nacionalidad, correo, teléfono y domicilio.',
      'Familia, cuando la norma lo exige: cónyuge o conviviente y, en su caso, familiares con cargo público.',
      'Económicos y financieros: actividad, ingresos, patrimonio, origen de fondos, cuentas bancarias e inversiones.',
      'Tributarios: residencia fiscal, número de identificación tributaria, RUC y condición de US Person.',
      'De uso y seguridad: fecha, hora, dirección IP y tipo de navegador de tus ingresos, y las confirmaciones que haces con código.',
      'Del formulario de contacto de nuestra web: nombre, documento, celular, correo, moneda y monto referencial sobre el que deseas recibir información. Si lo autorizaste, usaremos tu nombre, documento, celular y correo para completar tu ficha. Podrás revisarlos y cambiarlos.',
      'No registramos a menores de 18 años ni recopilamos sus datos.',
    ]],
    ['4. Para qué los usamos', [
      'Para lo necesario en tu relación con nosotros: evaluar y gestionar tu registro, administrar tus inversiones, firmar tus documentos, permitirte actualizar tus datos, atender tus consultas, reclamos y solicitudes, y proteger tu cuenta.',
      'Para contactarte por WhatsApp, teléfono o correo y darte la información que pediste en nuestra web.',
      'Para cumplir la ley: debida diligencia, prevención del lavado de activos y del financiamiento del terrorismo, identificación de personas expuestas políticamente y de beneficiarios finales, su reporte a la SUNAT y el intercambio automático de información financiera (CRS y FATCA).',
      'Solo si lo autorizas aparte: usar tus datos de identificación y contacto para enviarte información comercial y publicidad de productos y servicios de Global Funding y de las demás empresas del Grupo Global, al que pertenece. Puedes retirar ese permiso cuando quieras desde "Actualizar mis datos" en tu plataforma o escribiéndonos, sin dar motivos y sin que afecte tu relación como cliente.',
    ]],
    ['5. Qué pasa si no nos das tus datos', [
      'Los campos obligatorios de la ficha son los que exige la ley o los que necesitamos para la relación contractual. Sin ellos no podremos registrarte como cliente. Los campos marcados como "opcional" y el permiso de publicidad no son necesarios.',
    ]],
    ['6. Quién más puede recibirlos', [
      'Autoridades que los pidan conforme a ley, como la Unidad de Inteligencia Financiera, la SUNAT o un juez.',
      'Proveedores que trabajan para nosotros, obligados a guardar reserva: Hostinger (servidor), Microsoft (envío de correos) y Keynua (firma digital). CAVALI recibe los datos necesarios para registrar tu inversión.',
      'Solo si autorizaste la publicidad: las empresas del Grupo Global [completar con sus razones sociales], que usarán tus datos de identificación y contacto únicamente para enviarte su información comercial. No les compartimos tus datos económicos, financieros ni tributarios.',
      'Si decides escribirnos por WhatsApp, esa conversación se rige también por las condiciones de ese servicio. No vendemos tus datos.',
    ]],
    ['7. Envío de datos fuera del Perú', [
      'El servidor donde se guardan tus datos está en São Paulo, Brasil, y algunos proveedores pueden operar desde otros países. Exigimos a estos proveedores garantías de protección equivalentes a las de la ley peruana.',
    ]],
    ['8. Tu perfil de inversionista', [
      'Con tus respuestas, el sistema calcula un perfil (conservador, moderado o agresivo). Es solo referencial: no es una recomendación de inversión y por sí solo no decide si te aceptamos como cliente. Esa evaluación la hace una persona de nuestro equipo.',
    ]],
    ['9. Cuánto tiempo los guardamos', [
      'Clientes: mientras dure la relación y, después, por el plazo que exigen las normas de prevención del lavado de activos y tributarias, que puede llegar a diez (10) años.',
      'Formulario de contacto: hasta un (1) año si no te registras como cliente. Fichas sin enviar: seis (6) meses. Usuarios que no confirman su correo: treinta (30) días. Vencido el plazo, el sistema los elimina.',
      'Registros de acceso y seguridad: al menos dos (2) años.',
    ]],
    ['10. Cómo los protegemos', [
      'Ciframos tus datos y archivos, pedimos contraseña y código para ingresar, limitamos el acceso al personal autorizado, registramos cada consulta a tu ficha y hacemos copias de respaldo. Si un incidente de seguridad afecta tus derechos, te lo comunicaremos dentro de las 48 horas de conocerlo.',
      'Nuestra web usa una sola cookie, necesaria para mantener tu sesión segura. No usamos cookies de publicidad ni de seguimiento.',
    ]],
    ['11. Tus derechos y cómo ejercerlos', [
      `Puedes pedir información, acceso, rectificación, cancelación, oposición y portabilidad de tus datos, y retirar tu consentimiento. Es gratuito. Hazlo desde la página "Sus derechos sobre sus datos" de nuestra web o escribiendo a ${CORREO_DATOS}.`,
      'Respondemos en un máximo de ocho (8) días si pides información, veinte (20) días si pides acceso o portabilidad y diez (10) días en los demás casos. Algunos datos no pueden eliminarse mientras la ley nos obligue a conservarlos; si es tu caso, te lo explicaremos.',
      'Si no quedas conforme, puedes reclamar ante la Autoridad Nacional de Protección de Datos Personales, del Ministerio de Justicia y Derechos Humanos.',
    ]],
    ['12. Cambios a esta política', [
      'Si la cambiamos, publicaremos aquí la nueva versión con su fecha. Si el cambio amplía el uso de tus datos, te pediremos un nuevo consentimiento.',
    ]],
  ],
};

export const DECLARACION = {
  titulo: 'Declaración de conocimiento, interés en productos de Global Funding y autorizaciones para el registro digital',
  actualizado: 'Versión borrador · diciembre 2026',
  intro: `Al marcar la casilla de aceptación en el formulario de Global Funding, la persona que registra sus datos (en adelante, "yo" o "el Prospecto") declara lo siguiente ante ${ENTIDAD.razon}, con RUC ${ENTIDAD.ruc} (en adelante, "Global Funding"):`,
  secciones: [
    ['1. Supervisión', ['Conozco que GLOBAL FUNDING S.A.C. es una Sociedad Gestora de Fondos de Inversión exclusivamente privados, que no es una entidad licenciada ni supervisada por la Superintendencia del Mercado de Valores (SMV), y que los fondos que administra no son supervisados por la SMV y se colocan exclusivamente por oferta privada.']],
    ['2. Interés en recibir información', ['Manifiesto mi interés en solicitar y recibir información sobre las alternativas y productos de inversión que ofrece o comercializa Global Funding, y autorizo que me contacten por WhatsApp, teléfono o correo electrónico para brindarme información sobre esas alternativas.']],
    ['3. Uso exclusivo de la información', ['Conozco que la información que Global Funding me envíe está dirigida solo a mí. Me comprometo a no difundirla a terceros, bajo mi responsabilidad y sin perjuicio de las acciones legales que correspondan.']],
    ['4. Uso de mis datos para el registro', ['Autorizo que los datos no sensibles que registre (por ejemplo, nombre, documento de identidad, celular y correo) se usen para completar automáticamente mi Ficha de Registro de Cliente de Global Funding, con el fin de agilizar mi registro. Podré revisar y modificar esos datos al llenar la ficha.']],
  ],
  cierre: [
    'Asimismo, dejo constancia de que, al firmar mi Ficha de Registro de Cliente, confirmaré haber revisado y validado toda la información que contiene, independientemente de quién me haya asistido en su llenado, y expresaré mi conformidad con sus términos.',
    'El tratamiento de mis datos personales se rige por la Política de Privacidad de Global Funding y por la Ley N.° 29733, Ley de Protección de Datos Personales.',
  ],
};

/** Queda en la bitácora junto a cada aceptación. Cambiarla cada vez que se modifique un texto. */
export const VERSION_LEGAL = '2026-12-23-borrador';

export const DOCUMENTOS = { terminos: TERMINOS, privacidad: PRIVACIDAD, declaracion: DECLARACION };

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** La política nombra la página de derechos: ese nombre se muestra como enlace. Recibe texto ya escapado. */
export const conEnlaces = (html) => html.replace('Sus derechos sobre sus datos', '<a href="/datos-personales.html" target="_blank" rel="noopener">Sus derechos sobre sus datos</a>');

export function htmlLegal(doc, { modal = false } = {}) {
  return `
    <article class="legal${modal ? ' legal-modal' : ''}">
      ${modal ? '' : '<a href="#/" class="volver">← Volver al registro</a>'}
      <h1>${esc(doc.titulo)}</h1>
      <div class="muted">${esc(doc.actualizado)}</div>
      <div class="borrador-legal">${esc(AVISO)}</div>
      ${doc.intro ? `<p>${esc(doc.intro)}</p>` : ''}
      ${doc.secciones.map(([t, ps]) => `<h2>${esc(t)}</h2>${ps.map((p) => `<p>${conEnlaces(esc(p))}</p>`).join('')}`).join('')}
      ${(doc.cierre || []).map((p) => `<p>${esc(p)}</p>`).join('')}
    </article>`;
}
