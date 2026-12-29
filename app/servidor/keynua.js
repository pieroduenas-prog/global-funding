// Firma digital con Keynua: envía la ficha y sus contratos, y comprueba si ya se firmó. Las llaves viven en el servidor y nunca llegan al navegador.
// Referencia: https://keynua.github.io/slate. FALTA PROBARLO con las llaves de la cuenta.
import { DIAS_PARA_FIRMAR, MAXIMO_ENVIO } from '../compartido/documentos.js';
import { iguales, sha256 } from './cripto.js';
import { Falla } from './errores.js';

const ESPERA = 20_000;
const MAXIMO_FIRMADO = 25 * 1024 * 1024; // Keynua agrega al final las constancias de firma
const VIGENCIA_AVISO = 24 * 3_600_000;

/** No se sabe si llegó a Keynua: quien lo envió debe verificar antes de repetirlo, porque pudo cobrarse. */
const incierta = (mensaje) => Object.assign(new Falla(502, mensaje), { incierto: true });

/** Lo que se revisa antes de cualquier envío, real o simulado. Devuelve los PDF listos. */
export function prepararEnvio({ ficha, documentos, permisoMigraciones = false }) {
  const identidad = ficha.datos.tipo_documento;
  if (!['DNI', 'CE', 'PAS'].includes(identidad)) throw new Falla(409, 'Solo se puede firmar con DNI, carné de extranjería o pasaporte. Actualiza el documento del cliente en su ficha.');
  if (identidad === 'PAS' && permisoMigraciones !== true) throw new Falla(409, 'Para firmar con pasaporte, confirma que el cliente tiene el permiso especial de Migraciones para firmar contratos.');
  const archivos = documentos.map(({ nombre, base64 }) => {
    const pdf = Buffer.from(typeof base64 === 'string' ? base64 : '', 'base64');
    if (pdf.subarray(0, 5).toString() !== '%PDF-') throw new Falla(400, `Falta el PDF de ${nombre}, o el archivo no es un PDF.`);
    return { nombre, pdf };
  });
  if (archivos.reduce((n, a) => n + a.pdf.length, 0) > MAXIMO_ENVIO) throw new Falla(400, 'Los documentos juntos superan los 4.5 MB que admite Keynua.');
  return archivos;
}

export function crearKeynua({ config, registro }, pedir = fetch) {
  const { url, llave, token, plantilla, plantillaPasaporte, secretoAviso, soloCorreos } = config.keynua;
  // Con qué proceso firma cada documento de identidad (Legal, 24/12/2026)
  const PROCESOS = { DNI: plantilla, CE: plantilla, PAS: plantillaPasaporte };
  const activo = Boolean(llave && token);
  const cabeceras = { 'content-type': 'application/json', 'x-api-key': llave, authorization: token };

  async function llamar(ruta, opciones = {}) {
    try {
      const r = await pedir(`${url}/contracts/v1${ruta}`, { ...opciones, signal: AbortSignal.timeout(ESPERA), headers: cabeceras });
      return { r, respuesta: await r.json().catch(() => ({})) };
    } catch (e) {
      registro.error({ causa: e.message }, 'Keynua no respondió');
      throw incierta(opciones.method === 'PUT' ? 'Keynua no respondió. Verifica en su plataforma si el envío se creó antes de repetirlo.' : 'Keynua no respondió. Inténtalo de nuevo en unos minutos.');
    }
  }

  return {
    activo,
    recibeAvisos: Boolean(activo && secretoAviso),
    /** Manda los documentos en un solo envío. `documentos`: [{ nombre, base64 }]. Devuelve el identificador en Keynua. */
    async enviar({ ficha, documentos, permisoMigraciones = false }) {
      if (!activo) throw new Falla(409, 'La firma con Keynua todavía no está conectada: faltan sus llaves.');
      const identidad = ficha.datos.tipo_documento;
      const archivos = prepararEnvio({ ficha, documentos, permisoMigraciones });
      if (soloCorreos && !soloCorreos.includes(String(ficha.email).toLowerCase())) throw new Falla(409, 'Esta es la versión de prueba: solo se envía a firmar a los correos autorizados para probar.');
      const celular = String(ficha.datos.celular || '').replace(/[^\d+]/g, '');
      const { r, respuesta } = await llamar('', {
        method: 'PUT',
        body: JSON.stringify({
          title: `${archivos.length === 1 ? archivos[0].nombre : 'Documentos'} de ${ficha.nombre_completo}`,
          language: 'es',
          templateId: PROCESOS[identidad],
          reference: ficha.id,
          documents: archivos.map(({ nombre, pdf }) => ({ name: `${nombre.replaceAll(' ', '_')}_${ficha.folio}.pdf`, base64: pdf.toString('base64') })),
          users: [{ name: ficha.nombre_completo, email: ficha.email, ...(celular.startsWith('+') ? { phone: celular } : {}), groups: ['signers'] }],
          flags: { chosenNotificationOptions: ['email'], reviewEachDocument: true }, // debe abrir cada documento antes de firmar
          expirationInHours: 24 * DIAS_PARA_FIRMAR,
        }),
      });
      if (!r.ok || !respuesta.id) {
        // Solo el código del error: el resto del cuerpo puede traer datos del cliente
        const codigo = [respuesta.code, respuesta.error].find((c) => /^\w{1,60}$/.test(c));
        registro.error({ estado: r.status, codigo }, 'Keynua rechazó el envío');
        const motivo = `respuesta ${r.status}${codigo ? `, ${codigo}` : ''}`;
        // Solo un 4xx asegura que no se creó nada
        if (r.status < 400 || r.status >= 500) throw incierta(`Keynua no confirmó el envío (${motivo}). Verifica en su plataforma si se creó antes de repetirlo.`);
        throw Object.assign(new Falla(502, `Keynua no aceptó el envío (${motivo}).`), { rechazado: true });
      }
      return String(respuesta.id);
    },

    /** Anula un envío que nadie terminó de firmar. Si Keynua ya no lo tiene, da lo mismo. */
    async anular(contrato) {
      const { r } = await llamar(`/${encodeURIComponent(contrato)}`, { method: 'DELETE' });
      if (r.ok || r.status === 404) return;
      registro.error({ estado: r.status }, 'Keynua no anuló el contrato');
      throw new Falla(502, `Keynua no permitió anular el envío (respuesta ${r.status}). Si el cliente ya firmó, no se puede anular.`);
    },

    /** Pregunta a Keynua si todos firmaron. Es la única fuente que se acepta para dar una ficha por firmada. */
    async firmado(contrato) {
      const { r, respuesta } = await llamar(`/${encodeURIComponent(contrato)}?limit=1&values=false`, { method: 'GET' });
      if (!r.ok) {
        registro.error({ estado: r.status }, 'Keynua no informó el estado del contrato');
        throw new Falla(502, `Keynua no informó el estado del contrato (respuesta ${r.status}).`);
      }
      return respuesta.id === contrato && respuesta.status === 'done';
    },

    /** Descarga el PDF firmado. El enlace vence a las 12 horas, por eso se pide cada vez. */
    async descargarFirmado(contrato) {
      const { r, respuesta } = await llamar(`/${encodeURIComponent(contrato)}?limit=200`, { method: 'GET' });
      const enlace = r.ok && Array.isArray(respuesta.items) && respuesta.items.find((i) => i?.type === 'pdf' && i.value?.url)?.value.url;
      if (!enlace || !String(enlace).startsWith('https://')) throw new Falla(502, 'Keynua todavía no entrega el PDF firmado.');
      // El archivo está en otro servidor: no se le mandan nuestras llaves
      const pdf = await pedir(enlace, { signal: AbortSignal.timeout(ESPERA) }).catch(() => null);
      if (!pdf?.ok || Number(pdf.headers.get('content-length')) > MAXIMO_FIRMADO) throw new Falla(502, 'No se pudo descargar el PDF firmado.');
      const bytes = Buffer.from(await pdf.arrayBuffer());
      if (bytes.length > MAXIMO_FIRMADO || bytes.subarray(0, 5).toString() !== '%PDF-') throw new Falla(502, 'Keynua no entregó un PDF.');
      return bytes;
    },

    /** Comprueba que el aviso lo envió Keynua y que es reciente. No prueba su contenido: por eso después se consulta `firmado`. */
    esAutentico(cabecera, ahora = Date.now()) {
      const [firma, vale, momento] = ['x-keynua-webhook-sigv2', 'x-keynua-webhook-token', 'x-keynua-webhook-ts'].map((n) => String(cabecera[n] || ''));
      if (!secretoAviso || !vale || !/^\d{13}$/.test(momento) || !/^[0-9a-f]{64}$/i.test(firma)) return false;
      return Math.abs(ahora - Number(momento)) <= VIGENCIA_AVISO && iguales(firma.toLowerCase(), sha256(vale + momento + secretoAviso));
    },
  };
}
