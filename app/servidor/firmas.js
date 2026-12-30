// Envíos a firma: qué documentos fueron, quién los envió, cuántos van en el mes y en qué quedaron.
// Un envío pasa a "firmado" por el aviso de Keynua o en la revisión de cada hora (por si un aviso se pierde), y entonces se guarda su PDF.
import { randomUUID } from 'node:crypto';
import { DIAS_PARA_FIRMAR, DOCUMENTOS_FIRMA, nombreDocumento } from '../compartido/documentos.js';
import { Falla } from './errores.js';
import { simulador } from './simulador-firma.js';

const DIA = 86_400_000;
const TOPE_SIMULADO = 200; // no gasta saldo: solo evita que se llene la demostración
const PENDIENTES = "('sin_respuesta', 'en_firma')";
const haceDias = (n) => new Date(Date.now() - n * DIA).toISOString();
/** Primer instante del mes en Lima (UTC-5 todo el año). */
export const inicioDeMes = (ahora = Date.now()) => `${new Date(ahora - 5 * 3_600_000).toISOString().slice(0, 7)}-01T05:00:00.000Z`;

export function crearFirmas({ bd, bitacora, clientes, keynua, config }, registro) {
  const guardando = new Set(); // un aviso repetido no descarga dos veces
  const modo = keynua.activo ? 'real' : config.demo ? 'simulado' : null;
  const simulado = modo === 'simulado' ? 1 : 0;
  const prueba = modo === 'real' && config.keynua.prueba === true; // ambiente de pruebas de Keynua: sin validez legal
  const tiposDe = (e) => e.documentos.split(',');
  const vencio = (e) => ['sin_respuesta', 'en_firma'].includes(e.estado) && e.created_at < haceDias(DIAS_PARA_FIRMAR);

  /** Lo que ya se usó del tope del mes. Cuenta también lo anulado y lo que quedó sin respuesta, porque Keynua pudo haberlo cobrado. */
  const consumo = () => ({
    modo, prueba, tope: simulado ? TOPE_SIMULADO : config.keynua.topeMes,
    usados: bd.una("SELECT count(*) AS n FROM envios_firma WHERE simulado = ? AND created_at >= ? AND estado <> 'rechazado'", simulado, inicioDeMes()).n,
  });

  const ver = (e) => ({
    id: e.id, ficha_id: e.ficha_id, documentos: tiposDe(e), estado: vencio(e) ? 'vencido' : e.estado, simulado: Boolean(e.simulado),
    enviado_por: e.email, created_at: e.created_at, firmado_at: e.firmado_at, archivo: e.archivo_id,
  });
  const leer = 'SELECT e.*, u.email FROM envios_firma e JOIN usuarios u ON u.id = e.actor';
  const uno = (id) => {
    const e = bd.una('SELECT * FROM envios_firma WHERE id = ?', id);
    if (!e) throw new Falla(404, 'No encontramos ese envío.');
    return e;
  };

  /** Aparta el lugar antes de llamar a Keynua: así dos clics seguidos no envían ni cobran dos veces. */
  const apartar = (ficha, tipos, actor) => bd.transaccion(() => {
    const { estado } = bd.una('SELECT estado FROM fichas WHERE id = ?', ficha.id);
    if (tipos.includes('ficha') ? estado !== 'aprobada' : !['aprobada', 'en_firma', 'firmada'].includes(estado)) throw new Falla(409, 'Solo se envía a firma una ficha aprobada.');
    const abiertos = bd.todas(`SELECT documentos FROM envios_firma WHERE ficha_id = ? AND estado IN ${PENDIENTES} AND created_at >= ?`, ficha.id, haceDias(DIAS_PARA_FIRMAR)).flatMap(tiposDe);
    const repetido = tipos.find((t) => abiertos.includes(t));
    if (repetido) throw new Falla(409, `${nombreDocumento(repetido)} ya está en firma. Anula ese envío antes de mandarlo otra vez.`);
    const { usados, tope } = consumo();
    if (usados >= tope) throw new Falla(409, `Se llegó al tope de ${tope} envíos a firma de este mes. Para enviar más, hay que ampliarlo en el servidor.`);
    const id = randomUUID();
    bd.correr("INSERT INTO envios_firma (id, ficha_id, documentos, estado, simulado, actor, created_at) VALUES (?,?,?,'sin_respuesta',?,?,?)", id, ficha.id, tipos.join(), simulado, actor, new Date().toISOString());
    return id;
  });

  /** El envío ya quedó firmado: si el PDF falla, se reintenta en la próxima hora. */
  async function guardarPdf(id) {
    const buscar = () => bd.una("SELECT e.*, f.user_id, f.folio FROM envios_firma e JOIN fichas f ON f.id = e.ficha_id WHERE e.id = ? AND e.estado = 'firmado' AND e.archivo_id IS NULL", id);
    const e = !guardando.has(id) && buscar();
    if (!e) return;
    guardando.add(id);
    try {
      const pdf = e.simulado ? simulador.documentoFirmado(e.folio, tiposDe(e)) : await keynua.descargarFirmado(e.contrato);
      // El archivo es del cliente; si no tiene usuario, de quien lo envió a firmar
      const archivo = await clientes.subirArchivo(e.user_id || e.actor, `${e.simulado || prueba ? 'PRUEBA_' : ''}Documentos_firmados_${e.folio || e.ficha_id}.pdf`, pdf, { porDia: Infinity });
      bd.correr('UPDATE envios_firma SET archivo_id = ? WHERE id = ?', archivo.id, id);
      bitacora.anotar({ accion: 'pdf_firmado_guardado', objeto: e.ficha_id });
    } catch (err) {
      registro.error({ causa: err.message }, 'No se guardó el PDF firmado; se reintenta en una hora');
    } finally { guardando.delete(id); }
  }

  async function completar(id, anotacion) {
    const listo = bd.transaccion(() => {
      const e = bd.una("SELECT * FROM envios_firma WHERE id = ? AND estado = 'en_firma'", id); // pudo cambiar mientras respondía Keynua
      if (!e) return false;
      const ahora = new Date().toISOString();
      bd.correr("UPDATE envios_firma SET estado = 'firmado', firmado_at = ? WHERE id = ?", ahora, id);
      // La ficha queda firmada con el envío que la incluye; los contratos sueltos no cambian su estado
      if (tiposDe(e).includes('ficha')) bd.correr("UPDATE fichas SET estado = 'firmada', updated_at = ? WHERE id = ? AND estado = 'en_firma'", ahora, e.ficha_id);
      bitacora.anotar({ ...anotacion, objeto: e.ficha_id });
      return true;
    });
    if (listo) await guardarPdf(id);
    return listo;
  }

  async function comprobar(contrato) {
    const e = typeof contrato === 'string' && bd.una("SELECT id FROM envios_firma WHERE contrato = ? AND estado = 'en_firma' AND simulado = 0", contrato);
    if (!e || !await keynua.firmado(contrato)) return false;
    return completar(e.id, { accion: 'firmada_en_keynua', detalle: `Keynua${prueba ? ' (pruebas)' : ''} ${contrato}` });
  }

  return {
    consumo, comprobar,
    deFicha: (id) => bd.todas(`${leer} WHERE e.ficha_id = ? ORDER BY e.created_at DESC LIMIT 100`, id).map(ver),
    ultimos: () => bd.todas(`${leer} ORDER BY e.created_at DESC LIMIT 200`).map(ver),

    /** Un envío a firma. `documentos`: { ficha: base64, contrato_marco: base64… }, solo los que van en este envío. */
    async enviar({ ficha, documentos, permisoMigraciones, actor, ip }) {
      if (!modo) throw new Falla(409, 'La firma con Keynua todavía no está conectada: faltan sus llaves.');
      const pedidos = documentos && typeof documentos === 'object' ? Object.keys(documentos) : [];
      const tipos = DOCUMENTOS_FIRMA.filter((t) => pedidos.includes(t));
      if (!tipos.length || tipos.length !== pedidos.length) throw new Falla(400, 'Elige qué documentos se enviarán a firmar.');
      const id = apartar(ficha, tipos, actor);
      let contrato;
      try {
        contrato = await (simulado ? simulador : keynua).enviar({ ficha, permisoMigraciones, documentos: tipos.map((t) => ({ nombre: nombreDocumento(t), base64: documentos[t] })) });
      } catch (e) {
        // Lo que no salió de aquí se descarta; lo que Keynua rechazó queda registrado sin contar; sin respuesta clara, queda apartado
        if (e.rechazado) bd.correr("UPDATE envios_firma SET estado = 'rechazado' WHERE id = ?", id);
        else if (!e.incierto) bd.correr('DELETE FROM envios_firma WHERE id = ?', id);
        if (e.rechazado || e.incierto) bitacora.anotar({ actor, ip, accion: 'envio_firma_fallido', objeto: ficha.id, detalle: `${tipos.map(nombreDocumento).join(', ')}: ${e.rechazado ? 'no aceptado' : 'sin respuesta'}` });
        throw e;
      }
      bd.transaccion(() => {
        bd.correr("UPDATE envios_firma SET estado = 'en_firma', contrato = ? WHERE id = ?", contrato, id);
        if (tipos.includes('ficha')) bd.correr("UPDATE fichas SET estado = 'en_firma', updated_at = ? WHERE id = ?", new Date().toISOString(), ficha.id);
        bitacora.anotar({ actor, ip, accion: 'enviada_a_firma', objeto: ficha.id, detalle: `${simulado ? 'Simulado' : `Keynua${prueba ? ' (pruebas)' : ''} ${contrato}`}: ${tipos.map(nombreDocumento).join(', ')}${ficha.datos.tipo_documento === 'PAS' ? '; el equipo confirmó el permiso de Migraciones' : ''}` });
      });
      return { id };
    },

    /** Deja sin efecto un envío que nadie firmó. La ficha vuelve a "aprobada" para poder corregirla y enviarla de nuevo. */
    async anular(id, { actor, ip }) {
      const e = uno(id);
      if (!['sin_respuesta', 'en_firma'].includes(e.estado)) throw new Falla(409, 'Ese envío ya terminó: no se puede anular.');
      // Lo vencido ya no se puede firmar, y de lo que quedó sin respuesta no se conoce su número en Keynua
      if (e.contrato && !e.simulado && !vencio(e)) await keynua.anular(e.contrato);
      bd.transaccion(() => {
        if (!bd.correr(`UPDATE envios_firma SET estado = 'anulado' WHERE id = ? AND estado IN ${PENDIENTES}`, id).changes) throw new Falla(409, 'Ese envío ya terminó: no se puede anular.');
        if (tiposDe(e).includes('ficha')) bd.correr("UPDATE fichas SET estado = 'aprobada', updated_at = ? WHERE id = ? AND estado = 'en_firma'", new Date().toISOString(), e.ficha_id);
        bitacora.anotar({ actor, ip, accion: 'envio_firma_anulado', objeto: e.ficha_id, detalle: tiposDe(e).map(nombreDocumento).join(', ') });
      });
    },

    /** Solo en la demostración y solo para envíos simulados: hace de cuenta que el cliente firmó. */
    async simularFirma(id, { actor, ip }) {
      const e = uno(id);
      if (!config.demo || !e.simulado) throw new Falla(404, 'No encontramos ese envío.');
      if (vencio(e) || !await completar(id, { actor, ip, accion: 'firma_simulada', detalle: tiposDe(e).map(nombreDocumento).join(', ') })) throw new Falla(409, 'Ese envío ya no está en firma.');
    },

    /** `dias`: qué tan atrás mira. Lo reciente se revisa cada minuto; todo lo pendiente, cada hora. */
    async revisar(dias = 30) {
      if (!keynua.activo) return;
      const pendientes = (condicion) => bd.todas(`SELECT id, contrato FROM envios_firma WHERE simulado = 0 AND ${condicion} ORDER BY created_at DESC LIMIT 100`);
      for (const { contrato } of pendientes(`estado = 'en_firma' AND created_at >= '${haceDias(dias)}'`)) {
        try { await comprobar(contrato); } catch { /* ya quedó en el registro; se reintenta en la próxima hora */ }
      }
      for (const { id } of pendientes("estado = 'firmado' AND archivo_id IS NULL")) await guardarPdf(id);
    },
  };
}
