// Borradores de textos legales de Global Funding. Pendientes de revisión por un abogado.

const ENTIDAD = {
  razon: 'GLOBAL FUNDING S.A.C.',
  ruc: '20610854533',
  domicilio: 'Calle Antequera 777, piso 6, San Isidro',
  correo: 'inversionista@globalfunding.com.pe',
  url: 'https://pieroduenas-prog.github.io/global-funding/plataforma/',
};

const AVISO = 'BORRADOR – pendiente de revisión legal.';

export const TERMINOS = {
  titulo: 'Términos y Condiciones de Uso',
  actualizado: 'Versión borrador · diciembre 2026',
  secciones: [
    ['1. Quiénes somos', [
      `Global Funding es una marca de ${ENTIDAD.razon}, con RUC ${ENTIDAD.ruc} y domicilio en ${ENTIDAD.domicilio}, Lima, Perú (en adelante, "Global Funding").`,
      `Estos Términos y Condiciones regulan el uso del formulario de contacto de la página web de Global Funding y de la ficha de registro de clientes disponible en ${ENTIDAD.url} (en conjunto, la "Plataforma"). Al marcar la casilla de aceptación, declaras haberlos leído y aceptado.`,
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

export const PRIVACIDAD = {
  titulo: 'Política de Privacidad y Tratamiento de Datos Personales',
  actualizado: 'Versión borrador · diciembre 2026',
  secciones: [
    ['1. Responsable del tratamiento', [
      `${ENTIDAD.razon} (Global Funding), con RUC ${ENTIDAD.ruc} y domicilio en ${ENTIDAD.domicilio}, es responsable del tratamiento de tus datos personales, conforme a la Ley N° 29733, Ley de Protección de Datos Personales, y su Reglamento.`,
      'Tus datos se almacenarán en el banco de datos de clientes de Global Funding, cuya inscripción en el Registro Nacional de Protección de Datos Personales se encuentra en trámite.',
    ]],
    ['2. Datos que recopilamos', [
      'Datos de identificación y contacto: nombres, documento de identidad, fecha y lugar de nacimiento, nacionalidad, correo, teléfono y domicilio.',
      'Datos de tu familia directa cuando la normativa lo exige: cónyuge o conviviente y, en su caso, familiares con cargo público.',
      'Datos tributarios: residencia fiscal, número de identificación tributaria, RUC y condición de US Person (FATCA).',
      'Datos laborales, económicos y financieros: actividad, ingresos, patrimonio, origen de fondos, cuentas bancarias y perfil de inversionista.',
      'Datos de firma electrónica y de navegación necesarios para la seguridad de la Plataforma.',
      'Si nos dejas tus datos en el formulario de contacto de nuestra página web, recopilamos tu nombre, documento de identidad, celular, correo, moneda y monto referencial sobre el que deseas recibir información.',
      'Si antes te registraste en ese formulario y lo autorizaste, usaremos tu nombre, documento de identidad, celular y correo para completar automáticamente tu ficha. Podrás revisarlos y modificarlos.',
    ]],
    ['3. Finalidades necesarias', [
      'Contactarte por WhatsApp, teléfono o correo para brindarte la información que solicitaste en nuestra página web.',
      'Evaluar y gestionar tu registro y tu relación contractual como cliente.',
      'Permitirte actualizar tus datos y gestionar tus inversiones desde la Plataforma.',
      'Cumplir obligaciones legales de debida diligencia, prevención del lavado de activos y del financiamiento del terrorismo, e identificación de personas expuestas políticamente.',
      'Identificar y reportar beneficiarios finales ante la SUNAT y cumplir el intercambio automático de información financiera (CRS y FATCA).',
      'Gestionar la firma electrónica de tu ficha y de los documentos de tus inversiones.',
      'Atender tus consultas, reclamos y solicitudes.',
      'Estas finalidades son necesarias para la relación contigo, por lo que no requieren un consentimiento adicional.',
    ]],
    ['4. Finalidades adicionales (opcionales)', [
      'Solo si lo autorizas marcando la casilla correspondiente, usaremos tus datos de identificación y contacto para enviarte información comercial, publicidad, novedades y ofertas de productos y servicios de Global Funding y de las demás empresas del Grupo Global, al que pertenece Global Funding.',
      'Para esta finalidad, Global Funding podrá compartir esos datos con las empresas del Grupo Global, que los usarán solo para enviarte su información comercial. No compartiremos con ellas tus datos económicos, financieros ni tributarios.',
      'Puedes retirar esta autorización en cualquier momento desde "Actualizar mis datos" en la Plataforma o escribiendo al correo indicado en la sección 8, sin que afecte tu relación como cliente.',
    ]],
    ['5. Destinatarios y transferencias', [
      'Podremos compartir tus datos con autoridades competentes cuando la ley lo exija (por ejemplo, SUNAT o la Unidad de Inteligencia Financiera), y con proveedores que nos prestan servicios bajo contrato y deber de confidencialidad, como Supabase (alojamiento de datos en la nube), Keynua (firma electrónica) y WhatsApp, de Meta (mensajería para atender tus consultas).',
      'Si autorizaste las finalidades adicionales de la sección 4, también con las empresas del Grupo Global, solo para esa finalidad.',
      'Algunos de estos proveedores pueden almacenar datos fuera del Perú. En esos casos, Global Funding exigirá niveles de protección adecuados conforme a la normativa vigente.',
    ]],
    ['6. Plazo de conservación', [
      'Conservaremos tus datos mientras dure la relación contigo y, luego, durante el plazo que exijan las normas tributarias y de prevención del lavado de activos, que puede llegar a diez (10) años. Si tu registro no prospera, los conservaremos solo por el plazo legal aplicable.',
    ]],
    ['7. Seguridad', [
      'Aplicamos medidas técnicas, organizativas y legales para proteger tus datos, como cifrado en tránsito, control de acceso solo para personal autorizado y registro de actividad.',
    ]],
    ['8. Tus derechos', [
      `Puedes ejercer tus derechos de acceso, rectificación, cancelación, oposición e información escribiendo a ${ENTIDAD.correo}, adjuntando copia de tu documento de identidad. Responderemos en los plazos que establece la ley.`,
      'Si consideras que no hemos atendido tu solicitud, puedes acudir a la Autoridad Nacional de Protección de Datos Personales del Ministerio de Justicia y Derechos Humanos.',
    ]],
    ['9. Cambios a esta política', [
      'Podremos actualizar esta Política. La versión vigente estará publicada en la Plataforma con su fecha de actualización.',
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

export const DOCUMENTOS = { terminos: TERMINOS, privacidad: PRIVACIDAD, declaracion: DECLARACION };

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function htmlLegal(doc, { modal = false } = {}) {
  return `
    <article class="legal${modal ? ' legal-modal' : ''}">
      ${modal ? '' : '<a href="#/" class="volver">← Volver al registro</a>'}
      <h1>${esc(doc.titulo)}</h1>
      <div class="muted">${esc(doc.actualizado)}</div>
      <div class="borrador-legal">${esc(AVISO)}</div>
      ${doc.intro ? `<p>${esc(doc.intro)}</p>` : ''}
      ${doc.secciones.map(([t, ps]) => `<h2>${esc(t)}</h2>${ps.map((p) => `<p>${esc(p)}</p>`).join('')}`).join('')}
      ${(doc.cierre || []).map((p) => `<p>${esc(p)}</p>`).join('')}
    </article>`;
}
