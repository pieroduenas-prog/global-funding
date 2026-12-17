// Inversión individual y mancomunadas: titulares, aceptaciones con código y cambios que aprueban todos los titulares.
import { randomUUID } from 'node:crypto';
import { cambiosCuenta } from '../compartido/cambios.js';
import { correlativo } from './bd.js';
import { Falla } from './errores.js';
import { revisarFormulario } from './validacion.js';

const ESTADOS = ['pendiente_cotitulares', 'por_revisar', 'activa', 'observada'];
// Datos de la cuenta que viajan en la ficha; en una mancomunada son los únicos que se pueden modificar.
const esDatoDeCuenta = (k) => ['tiene_apoderado', 'moneda_inversion', 'monto_pen', 'monto_usd', 'cuentas_bancarias'].includes(k) || k.startsWith('apoderado_');
const filtrar = (d, fn) => Object.fromEntries(Object.entries(d || {}).filter(([k]) => fn(k)));
const ahora = () => new Date().toISOString();
const NO_ENCONTRADA = 'No encontramos esa inversión.';

export function crearCuentas({ bd, cripto, acceso, bitacora, correo, config }) {
  const huellaDocumento = (t, n) => cripto.huella('documento', t, String(n).trim().toUpperCase());
  const huellaCorreo = (e) => cripto.huella('correo', String(e).trim().toLowerCase());
  const cifrar = (id, d) => cripto.cifrar(d, `cuenta:${id}`);

  function leer(c, { interno = false } = {}) {
    if (!c) return null;
    return {
      id: c.id, numero: c.numero, codigo: c.codigo, ficha_id: c.ficha_id, abierta_por: c.abierta_por, tipo: c.tipo, forma: c.forma, estado: c.estado,
      inicial: Boolean(c.inicial), ejemplo: Boolean(c.ejemplo), created_at: c.created_at, datos: cripto.descifrar(c.datos, `cuenta:${c.id}`),
      titulares: bd.todas('SELECT * FROM titulares WHERE cuenta_id = ? ORDER BY orden', c.id).map((t) => ({
        rol: t.rol, ...cripto.descifrar(t.persona, `titular:${t.id}`), porcentaje: t.porcentaje, user_id: t.user_id, ficha_id: t.ficha_id, aceptado_at: t.aceptado_at,
        constancia: visible(t.constancia && JSON.parse(t.constancia), interno),
      })),
    };
  }
  // La IP de cada aceptación es evidencia interna: los demás titulares no la ven.
  const visible = (constancia, interno) => { if (!constancia || interno) return constancia; const { ip, ...resto } = constancia; return resto; };
  const porId = (id, o) => leer(bd.una('SELECT * FROM cuentas WHERE id = ?', id), o);

  function deTitular(uid, id) {
    const c = porId(id);
    const t = c?.titulares.find((x) => x.user_id === uid);
    if (!t) throw new Falla(404, NO_ENCONTRADA);
    return { c, t };
  }

  function agregarTitular(cuentaId, orden, { rol, persona, porcentaje, user_id = null, ficha_id = null, constancia = null }) {
    const id = randomUUID();
    bd.correr('INSERT INTO titulares (id, cuenta_id, orden, rol, documento, correo, persona, porcentaje, user_id, ficha_id, aceptado_at, constancia) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
      id, cuentaId, orden, rol, huellaDocumento(persona.tipo_documento, persona.numero_documento), huellaCorreo(persona.email), cripto.cifrar(persona, `titular:${id}`),
      porcentaje ?? null, user_id, ficha_id, constancia?.aceptado_at || null, constancia && JSON.stringify(constancia));
  }
  const siguienteNumero = () => Number(correlativo(bd, 'N').slice(1)); // un número eliminado no se reutiliza
  const personaDe = (f) => ({ tipo_documento: f.tipo_documento, numero_documento: f.numero_documento, nombre: f.nombre_completo, email: f.email });

  function leerCambio(x, interno = false) {
    const k = cripto.descifrar(x.contenido, `cambio:${x.id}`);
    return { id: x.id, cuenta_id: x.cuenta_id, propuesto_por: x.propuesto_por, estado: x.estado, created_at: x.created_at, ...k, aceptaciones: k.aceptaciones.map((a) => visible(a, interno)) };
  }
  const guardarCambio = (id, contenido, estado) => bd.correr('UPDATE cambios_cuenta SET contenido = ?, estado = ? WHERE id = ?', cripto.cifrar(contenido, `cambio:${id}`), estado, id);

  function cambioPendiente(s, id) {
    const x = bd.una("SELECT * FROM cambios_cuenta WHERE id = ? AND estado = 'pendiente'", id);
    if (!x) throw new Falla(409, 'Ese cambio ya no está pendiente.');
    const { c, t } = deTitular(s.usuario_id, x.cuenta_id);
    return { x, c, t, contenido: cripto.descifrar(x.contenido, `cambio:${x.id}`) };
  }

  return {
    porId,
    agregarTitular, // la usa el ejemplo de demostración
    siguienteNumero,
    cifrar,

    /** La ficha abre la inversión individual y sus datos mandan sobre ella. */
    sincronizarIndividual(f) {
      const datos = { ...filtrar(f.datos, esDatoDeCuenta), tipo_titularidad: 'individual' };
      const previa = bd.una('SELECT id FROM cuentas WHERE ficha_id = ? AND inicial = 1', f.id);
      if (previa) { bd.correr('UPDATE cuentas SET datos = ? WHERE id = ?', cifrar(previa.id, datos), previa.id); return; }
      const id = randomUUID();
      bd.correr("INSERT INTO cuentas (id, numero, codigo, ficha_id, abierta_por, tipo, estado, inicial, datos, created_at) VALUES (?,?,?,?,?,'individual','por_revisar',1,?,?)",
        id, siguienteNumero(), f.folio, f.id, f.user_id, cifrar(id, datos), ahora());
      agregarTitular(id, 0, { rol: 'titular', persona: personaDe(f), porcentaje: 100, user_id: f.user_id, ficha_id: f.id, constancia: { metodo: 'ficha_cliente', email: f.email, aceptado_at: ahora() } });
    },

    /** Enlaza las invitaciones hechas al documento Y al correo (ya confirmado) de este cliente. */
    vincularInvitaciones(f) {
      bd.correr("UPDATE titulares SET user_id = ?, ficha_id = ? WHERE user_id IS NULL AND rol = 'cotitular' AND documento = ? AND correo = ?",
        f.user_id, f.id, huellaDocumento(f.tipo_documento, f.numero_documento), huellaCorreo(f.email));
    },

    deUsuario: (uid) => bd.todas('SELECT DISTINCT c.* FROM cuentas c JOIN titulares t ON t.cuenta_id = c.id WHERE t.user_id = ? ORDER BY c.numero', uid).map((c) => leer(c)),
    todas: () => bd.todas('SELECT * FROM cuentas ORDER BY numero DESC').map((c) => leer(c, { interno: true })),

    abrir(s, ficha, bruto, ip, vincularArchivos) {
      if (!ficha) throw new Falla(409, 'Primero envía tu ficha de cliente.');
      const datos = revisarFormulario({ ...bruto, tipo_titularidad: 'mancomunada' }, { grupo: 'cuenta' });
      const yo = huellaDocumento(ficha.tipo_documento, ficha.numero_documento);
      if (datos.cotitulares.some((c) => huellaDocumento(c.tipo_documento, c.numero_documento) === yo || huellaCorreo(c.email) === huellaCorreo(s.email))) {
        throw new Falla(400, 'No puedes agregarte a ti como cotitular.');
      }
      const r = bd.transaccion(() => {
        vincularArchivos(datos, s.usuario_id);
        const constancia = acceso.consumirConfirmacion(s, ip);
        const id = randomUUID(); const numero = siguienteNumero();
        bd.correr("INSERT INTO cuentas (id, numero, ficha_id, abierta_por, tipo, forma, estado, datos, created_at) VALUES (?,?,?,?,'mancomunada',?,'pendiente_cotitulares',?,?)",
          id, numero, ficha.id, s.usuario_id, datos.tipo_mancomunada ?? null, cifrar(id, datos), constancia.aceptado_at);
        agregarTitular(id, 0, { rol: 'titular', persona: personaDe(ficha), porcentaje: datos.porcentaje_titular, user_id: s.usuario_id, ficha_id: ficha.id, constancia });
        datos.cotitulares.forEach(({ porcentaje, ...persona }, i) => agregarTitular(id, i + 1, { rol: 'cotitular', persona, porcentaje }));
        bd.correr("DELETE FROM borradores WHERE user_id = ? AND clave = 'cuenta'", s.usuario_id);
        bitacora.anotar({ actor: s.usuario_id, accion: 'mancomunada_abierta', objeto: id, ip });
        return { id, numero, estado: 'pendiente_cotitulares' };
      });
      for (const c of datos.cotitulares) {
        correo(c.email, 'Te invitaron a una inversión mancomunada - Global Funding',
          `${ficha.nombre_completo} te agregó como cotitular de una inversión mancomunada.\n\nPara revisarla, entra a ${config.origen}/plataforma/ con este correo. Si aún no eres cliente, primero crea tu usuario y llena tu ficha. Si no reconoces esta invitación, no tienes que hacer nada.`);
      }
      return r;
    },

    aceptar(s, id, ip) {
      return bd.transaccion(() => {
        const { c, t } = deTitular(s.usuario_id, id);
        if (t.aceptado_at) throw new Falla(409, 'Ya aceptaste esta inversión.');
        const constancia = acceso.consumirConfirmacion(s, ip);
        bd.correr('UPDATE titulares SET aceptado_at = ?, constancia = ? WHERE cuenta_id = ? AND user_id = ?', constancia.aceptado_at, JSON.stringify(constancia), id, s.usuario_id);
        // Recibe su código recién cuando todos los titulares aceptaron
        if (c.estado === 'pendiente_cotitulares' && porId(id).titulares.every((x) => x.aceptado_at)) {
          bd.correr("UPDATE cuentas SET estado = 'por_revisar', codigo = ? WHERE id = ?", correlativo(bd, 'GF02'), id);
        }
        bitacora.anotar({ actor: s.usuario_id, accion: 'mancomunada_aceptada', objeto: id, ip });
        return { estado: porId(id).estado };
      });
    },

    /** Quien la agregó puede eliminarla mientras no tenga código, es decir, mientras falte que alguien la acepte. */
    eliminarPendiente(s, id, ip) {
      bd.transaccion(() => {
        const { c } = deTitular(s.usuario_id, id);
        if (c.tipo !== 'mancomunada' || c.codigo || c.abierta_por !== s.usuario_id) throw new Falla(409, 'Solo puedes eliminar una inversión mancomunada que agregaste y que aún no aceptaron todos.');
        bd.correr('DELETE FROM titulares WHERE cuenta_id = ?', id);
        bd.correr('DELETE FROM cuentas WHERE id = ?', id);
        bitacora.anotar({ actor: s.usuario_id, accion: 'mancomunada_eliminada', objeto: id, ip });
      });
    },

    cambiarEstado(id, estado) {
      if (!ESTADOS.includes(estado)) throw new Falla(400, 'Ese estado no existe.');
      const c = porId(id);
      if (!c) throw new Falla(404, NO_ENCONTRADA);
      const completa = c.titulares.every((t) => t.aceptado_at);
      if (!completa && estado !== 'pendiente_cotitulares') throw new Falla(409, 'Todavía falta que todos los titulares acepten esta inversión.');
      if (completa && estado === 'pendiente_cotitulares') throw new Falla(409, 'Todos los titulares ya aceptaron esta inversión.');
      bd.correr('UPDATE cuentas SET estado = ? WHERE id = ?', estado, id);
    },

    // ---- Cambios de una mancomunada: se aplican cuando todos los titulares los aceptan ----
    cambiosDe: (uid) => bd.todas('SELECT DISTINCT x.* FROM cambios_cuenta x JOIN titulares t ON t.cuenta_id = x.cuenta_id WHERE t.user_id = ? ORDER BY x.created_at DESC', uid).map((x) => leerCambio(x)),
    todosLosCambios: () => bd.todas('SELECT * FROM cambios_cuenta ORDER BY created_at DESC LIMIT 500').map((x) => leerCambio(x, true)),

    proponerCambio(s, cuentaId, bruto, ip, vincularArchivos) {
      return bd.transaccion(() => {
        const { c, t } = deTitular(s.usuario_id, cuentaId);
        if (c.tipo !== 'mancomunada' || !c.codigo) throw new Falla(409, 'Solo se modifica una inversión mancomunada que ya aceptaron todos sus titulares.');
        if (bd.una("SELECT 1 FROM cambios_cuenta WHERE cuenta_id = ? AND estado = 'pendiente'", cuentaId)) throw new Falla(409, 'Esta inversión ya tiene un cambio pendiente.');
        const nuevos = revisarFormulario({ ...filtrar(bruto, esDatoDeCuenta), ...filtrar(c.datos, (k) => !esDatoDeCuenta(k)), acepta_anexo: true }, { grupo: 'cuenta' });
        vincularArchivos(nuevos, s.usuario_id, c.datos);
        const cambios = cambiosCuenta(c.datos, nuevos);
        if (!cambios.length) throw new Falla(400, 'No cambiaste ningún dato.');
        const constancia = acceso.consumirConfirmacion(s, ip);
        const id = randomUUID();
        bd.correr("INSERT INTO cambios_cuenta VALUES (?,?,?,'pendiente',?,?)", id, cuentaId, s.usuario_id, cripto.cifrar({
          propuesto_por_nombre: t.nombre, datos_anteriores: c.datos, datos_nuevos: nuevos, cambios, aceptaciones: [{ user_id: s.usuario_id, nombre: t.nombre, ...constancia }],
        }, `cambio:${id}`), constancia.aceptado_at);
        bd.correr('DELETE FROM borradores WHERE user_id = ? AND clave = ?', s.usuario_id, `cambio:${cuentaId}`);
        bitacora.anotar({ actor: s.usuario_id, accion: 'cambio_propuesto', objeto: cuentaId, ip, detalle: cambios.map((x) => x.id).join(',') });
        return { id, estado: 'pendiente' };
      });
    },

    aceptarCambio(s, id, ip) {
      return bd.transaccion(() => {
        const { c, t, contenido } = cambioPendiente(s, id);
        if (contenido.aceptaciones.some((a) => a.user_id === s.usuario_id)) throw new Falla(409, 'Ya aceptaste este cambio.');
        contenido.aceptaciones.push({ user_id: s.usuario_id, nombre: t.nombre, ...acceso.consumirConfirmacion(s, ip) });
        const todos = c.titulares.every((x) => contenido.aceptaciones.some((a) => a.user_id === x.user_id));
        if (todos) {
          contenido.aplicado_at = ahora();
          bd.correr('UPDATE cuentas SET datos = ? WHERE id = ?', cifrar(c.id, contenido.datos_nuevos), c.id);
        }
        guardarCambio(id, contenido, todos ? 'aplicado' : 'pendiente');
        bitacora.anotar({ actor: s.usuario_id, accion: todos ? 'cambio_aplicado' : 'cambio_aceptado', objeto: c.id, ip });
        return { estado: todos ? 'aplicado' : 'pendiente' };
      });
    },

    rechazarCambio(s, id, ip) {
      return bd.transaccion(() => {
        const { c, t, contenido } = cambioPendiente(s, id);
        guardarCambio(id, { ...contenido, rechazado_por: s.usuario_id, rechazado_por_nombre: t.nombre, rechazado_at: ahora() }, 'rechazado');
        bitacora.anotar({ actor: s.usuario_id, accion: 'cambio_rechazado', objeto: c.id, ip });
        return { estado: 'rechazado' };
      });
    },
  };
}
