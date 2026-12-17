// Usuarios, sesiones y códigos de un solo uso.
import { randomUUID } from 'node:crypto';
import { codigoNuevo, iguales, problemaClave, protegerClave, sha256, tokenNuevo, verificarClave } from './cripto.js';
import { VERSION_LEGAL } from '../compartido/legal.js';
import { Falla } from './errores.js';

const CREDENCIALES = 'El correo o la contraseña no son correctos. Después de varios intentos fallidos, el acceso se bloquea por 15 minutos.';
const CODIGO = 'El código no es correcto o ya venció.';
const SOPORTE = 'inversionista@globalfunding.com.pe';
const ASUNTOS = {
  registro: 'Confirma tu correo', acceso: 'Tu código para iniciar sesión', clave: 'Tu código para cambiar la contraseña', confirmar: 'Tu código para confirmar una operación',
};

export function crearAcceso({ bd, cripto, config, correo, bitacora }) {
  const porCorreo = (email) => bd.una('SELECT * FROM usuarios WHERE email = ?', email);
  const disponible = (u) => (u?.activo && u.confirmado_at ? u : null);

  function enviarCodigo(usuario, uso) {
    const ahora = Date.now();
    const { n } = bd.una('SELECT count(*) AS n FROM codigos WHERE usuario_id = ? AND creado > ?', usuario.id, ahora - 3_600_000);
    // Para los pasos sin sesión no se avisa del límite: revelaría que el correo tiene usuario.
    if (n >= config.codigo.maximoPorHora) {
      if (uso === 'confirmar' || uso === 'acceso') throw new Falla(429, 'Pediste demasiados códigos. Inténtalo de nuevo en una hora.');
      return {};
    }
    const codigo = codigoNuevo();
    bd.transaccion(() => {
      bd.correr('UPDATE codigos SET cerrado = 1 WHERE usuario_id = ? AND uso = ?', usuario.id, uso);
      bd.correr('INSERT INTO codigos (usuario_id, uso, huella, creado) VALUES (?,?,?,?)', usuario.id, uso, cripto.huella('codigo', usuario.id, uso, codigo), ahora);
    });
    // Sin esperar el envío: la demora del correo tampoco debe revelar si el usuario existe.
    correo(usuario.email, `${ASUNTOS[uso]} - Global Funding`, `Tu código es ${codigo}. Vence en 10 minutos.\n\nNadie de Global Funding te lo pedirá por teléfono ni por WhatsApp. Si no lo solicitaste, escríbenos a ${SOPORTE}.`);
    return config.demo ? { codigo_demo: codigo } : {};
  }

  function usarCodigo(usuario, uso, codigo) {
    const c = usuario && bd.una('SELECT * FROM codigos WHERE usuario_id = ? AND uso = ? AND cerrado = 0 ORDER BY id DESC LIMIT 1', usuario.id, uso);
    if (!c || Date.now() - c.creado > config.codigo.vigencia || c.intentos >= config.codigo.intentos) throw new Falla(400, CODIGO);
    bd.correr('UPDATE codigos SET intentos = intentos + 1 WHERE id = ?', c.id);
    if (!iguales(c.huella, cripto.huella('codigo', usuario.id, uso, String(codigo)))) throw new Falla(400, CODIGO);
    bd.correr('UPDATE codigos SET cerrado = 1 WHERE id = ?', c.id);
  }

  function abrirSesion(usuario, completa, { ip, agente }) {
    const token = tokenNuevo(); const ahora = Date.now();
    bd.correr('INSERT INTO sesiones (id, token, usuario_id, completa, creada, ultima, ip, agente) VALUES (?,?,?,?,?,?,?,?)',
      randomUUID(), sha256(token), usuario.id, completa ? 1 : 0, ahora, ahora, ip, String(agente || '').slice(0, 200));
    return token;
  }

  function vencer(s) {
    bd.correr('DELETE FROM sesiones WHERE id = ?', s.id);
    if (s.completa) bitacora.anotar({ actor: s.usuario_id, accion: 'sesion_vencida', ip: s.ip });
  }

  return {
    abrirSesion,
    pedirConfirmacion: (s) => enviarCodigo({ id: s.usuario_id, email: s.email }, 'confirmar'),
    reenviarIngreso: (s) => enviarCodigo({ id: s.usuario_id, email: s.email }, 'acceso'),

    /** Responde lo mismo exista o no el correo, para no revelar quién es cliente. */
    async registrar(email, clave, acepta, ctx) {
      if (![acepta?.acepta_terminos, acepta?.acepta_privacidad, acepta?.acepta_declaracion].every((x) => x === true)) throw new Falla(400, 'Para crear tu usuario, acepta los Términos, la Política de privacidad y la Declaración.');
      const problema = problemaClave(clave, email);
      if (problema) throw new Falla(400, problema);
      const protegida = await protegerClave(clave);
      const privacidad = JSON.stringify({ textos: ['terminos', 'privacidad', 'declaracion'], version: VERSION_LEGAL, fecha: new Date().toISOString(), ip: ctx.ip });
      const previo = porCorreo(email);
      if (previo?.confirmado_at) {
        correo(email, 'Ya tienes un usuario en Global Funding', 'Alguien intentó crear un usuario con tu correo. Si fuiste tú, inicia sesión o recupera tu contraseña. Si no, no tienes que hacer nada.');
        bitacora.anotar({ actor: previo.id, accion: 'registro_repetido', ip: ctx.ip });
        return {};
      }
      if (previo) bd.correr('UPDATE usuarios SET clave = ?, privacidad = ? WHERE id = ?', protegida, privacidad, previo.id);
      else bd.correr('INSERT INTO usuarios (id, email, clave, privacidad, created_at) VALUES (?,?,?,?,?)', randomUUID(), email, protegida, privacidad, new Date().toISOString());
      return enviarCodigo(porCorreo(email), 'registro');
    },

    reenviarRegistro(email) {
      const u = porCorreo(email);
      return u && !u.confirmado_at ? enviarCodigo(u, 'registro') : {};
    },

    confirmarRegistro(email, codigo, ctx) {
      const u = porCorreo(email);
      usarCodigo(u && !u.confirmado_at ? u : null, 'registro', codigo);
      bd.correr('UPDATE usuarios SET confirmado_at = ? WHERE id = ?', new Date().toISOString(), u.id);
      bitacora.anotar({ actor: u.id, accion: 'usuario_creado', ip: ctx.ip });
      return abrirSesion(u, true, ctx);
    },

    /** Primer paso: contraseña. Entrega una sesión que solo sirve para escribir el código. */
    async ingresar(email, clave, ctx) {
      const u = porCorreo(email);
      const habilitado = disponible(u) && u.bloqueado_hasta < Date.now();
      const correcta = await verificarClave(String(clave ?? '').slice(0, 128), habilitado ? u.clave : null);
      if (!correcta) {
        if (habilitado) {
          // Suma en la base, no con el valor leído antes: varios intentos a la vez cuentan todos.
          const { fallos } = bd.una('UPDATE usuarios SET fallos = fallos + 1 WHERE id = ? RETURNING fallos', u.id);
          if (fallos >= config.bloqueo.intentos) {
            bd.correr('UPDATE usuarios SET fallos = 0, bloqueado_hasta = ? WHERE id = ?', Date.now() + config.bloqueo.duracion, u.id);
            correo(email, 'Bloqueamos tu acceso por 15 minutos', 'Hubo varios intentos fallidos de entrar a tu cuenta. Si no fuiste tú, cambia tu contraseña cuando vuelvas a entrar.');
            bitacora.anotar({ actor: u.id, accion: 'acceso_bloqueado', ip: ctx.ip });
          }
        }
        bitacora.anotar({ actor: u?.id, accion: 'acceso_fallido', ip: ctx.ip });
        throw new Falla(401, CREDENCIALES);
      }
      const extra = enviarCodigo(u, 'acceso');
      return { token: abrirSesion(u, false, ctx), ...extra };
    },

    /** Segundo paso: código. Cambia la sesión por una nueva, con otro identificador. */
    completarIngreso(sesion, codigo, ctx) {
      const u = bd.una('SELECT * FROM usuarios WHERE id = ?', sesion.usuario_id);
      usarCodigo(u, 'acceso', codigo);
      bd.correr('DELETE FROM sesiones WHERE id = ?', sesion.id);
      bd.correr('UPDATE usuarios SET fallos = 0 WHERE id = ?', u.id);
      bitacora.anotar({ actor: u.id, accion: 'acceso', ip: ctx.ip });
      return abrirSesion(u, true, ctx);
    },

    pedirCambioClave(email) {
      const u = disponible(porCorreo(email));
      return u ? enviarCodigo(u, 'clave') : {};
    },

    async cambiarClave(email, codigo, clave, ctx) {
      const problema = problemaClave(clave, email);
      if (problema) throw new Falla(400, problema);
      const u = disponible(porCorreo(email));
      usarCodigo(u, 'clave', codigo);
      const protegida = await protegerClave(clave);
      bd.transaccion(() => {
        bd.correr('UPDATE usuarios SET clave = ?, fallos = 0, bloqueado_hasta = 0 WHERE id = ?', protegida, u.id);
        bd.correr('DELETE FROM sesiones WHERE usuario_id = ?', u.id); // cierra todos los dispositivos
      });
      correo(email, 'Cambiaste tu contraseña', `La contraseña de tu plataforma cambió y cerramos todas las sesiones. Si no fuiste tú, escríbenos de inmediato a ${SOPORTE}.`);
      bitacora.anotar({ actor: u.id, accion: 'clave_cambiada', ip: ctx.ip });
    },

    buscarSesion(token) {
      if (!token) return null;
      const s = bd.una('SELECT s.*, u.email, u.rol, u.activo FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id WHERE s.token = ?', sha256(token));
      if (!s) return null;
      const ahora = Date.now();
      const limite = s.completa ? config.sesion.maxima : config.sesion.pendiente;
      if (!s.activo || ahora - s.ultima > config.sesion.inactividad || ahora - s.creada > limite) {
        vencer(s);
        return null;
      }
      if (ahora - s.ultima > 20_000) bd.correr('UPDATE sesiones SET ultima = ? WHERE id = ?', ahora, s.id);
      return s;
    },

    cerrarSesion: (s) => bd.correr('DELETE FROM sesiones WHERE id = ?', s.id),
    cerrarOtras: (s) => Number(bd.correr('DELETE FROM sesiones WHERE usuario_id = ? AND id <> ?', s.usuario_id, s.id).changes),
    sesionesDe: (s) => bd.todas('SELECT id, creada, ultima, ip, agente FROM sesiones WHERE usuario_id = ? AND completa = 1 ORDER BY ultima DESC', s.usuario_id)
      .map((x) => ({ ...x, actual: x.id === s.id })),

    /** El código confirma una sola operación, dentro de los 5 minutos siguientes. */
    confirmar(s, codigo) {
      usarCodigo({ id: s.usuario_id }, 'confirmar', codigo);
      bd.correr('UPDATE sesiones SET confirmada = ? WHERE id = ?', Date.now(), s.id);
    },
    /** Se llama dentro de la transacción de la operación: si esta falla, la confirmación sigue disponible. */
    consumirConfirmacion(s, ip) {
      const confirmada = bd.una('SELECT confirmada FROM sesiones WHERE id = ?', s.id)?.confirmada;
      if (!confirmada || Date.now() - confirmada > config.confirmacion) throw new Falla(403, 'Confirma la operación con el código enviado a tu correo.');
      bd.correr('UPDATE sesiones SET confirmada = NULL WHERE id = ?', s.id);
      return { metodo: 'codigo_correo', email: s.email, codigo_verificado_at: new Date(confirmada).toISOString(), aceptado_at: new Date().toISOString(), ip };
    },

    limpiar() {
      const ahora = Date.now();
      bd.todas('SELECT * FROM sesiones WHERE ultima < ? OR creada < ?', ahora - config.sesion.inactividad, ahora - config.sesion.maxima).forEach(vencer);
      bd.correr('DELETE FROM codigos WHERE creado < ?', ahora - 24 * 3_600_000);
    },
  };
}
