// Envío de la ficha aprobada a Keynua para la firma digital. Las llaves viven en el servidor y nunca llegan al navegador.
// El formato del pedido es el que dejó Piero (supabase/functions/keynua-enviar). FALTA PROBARLO con las llaves de Keynua.
// Todavía no se recibe el aviso de "firmada": hay que confirmar con Keynua su formato y cómo comprobar que es auténtico.
// Mientras tanto, el equipo marca la ficha como firmada desde la intranet.
import { Falla } from './errores.js';

const ESPERA = 20_000;
const MAXIMO_PDF = 4.5 * 1024 * 1024;
const DIAS_PARA_FIRMAR = 7;

export function crearKeynua({ config, registro }, pedir = fetch) {
  const { url, llave, token, plantilla } = config.keynua;
  const activo = Boolean(llave && token);

  return {
    activo,
    /** Devuelve el identificador del contrato en Keynua. */
    async enviar({ ficha, pdfBase64 }) {
      if (!activo) throw new Falla(409, 'La firma con Keynua todavía no está conectada: faltan sus llaves.');
      const pdf = Buffer.from(typeof pdfBase64 === 'string' ? pdfBase64 : '', 'base64');
      if (pdf.subarray(0, 5).toString() !== '%PDF-') throw new Falla(400, 'No recibimos el PDF de la ficha.');
      if (pdf.length > MAXIMO_PDF) throw new Falla(400, 'El PDF supera los 4.5 MB que admite Keynua.');
      const celular = String(ficha.datos.celular || '').replace(/[^\d+]/g, '');
      let r;
      try {
        r = await pedir(`${url}/contracts/v1`, {
          method: 'PUT',
          signal: AbortSignal.timeout(ESPERA),
          headers: { 'content-type': 'application/json', 'x-api-key': llave, authorization: token },
          body: JSON.stringify({
            title: `Ficha de registro de ${ficha.nombre_completo}`,
            language: 'es',
            templateId: plantilla,
            reference: ficha.id,
            documents: [{ name: `Ficha_Registro_${ficha.folio}.pdf`, base64: pdf.toString('base64') }],
            users: [{ name: ficha.nombre_completo, email: ficha.email, ...(celular.startsWith('+') ? { phone: celular } : {}), groups: ['signers'] }],
            flags: { chosenNotificationOptions: ['email'] },
            expirationInHours: 24 * DIAS_PARA_FIRMAR,
          }),
        });
      } catch (e) {
        registro.error({ causa: e.message }, 'Keynua no respondió');
        throw new Falla(502, 'Keynua no respondió. Inténtalo de nuevo en unos minutos.');
      }
      const respuesta = await r.json().catch(() => ({}));
      const contrato = respuesta.id ?? respuesta.contractId;
      if (!r.ok || !contrato) {
        registro.error({ estado: r.status }, 'Keynua rechazó la ficha'); // sin el cuerpo: puede traer datos del cliente
        throw new Falla(502, `Keynua no aceptó la ficha (respuesta ${r.status}).`);
      }
      return String(contrato);
    },
  };
}
