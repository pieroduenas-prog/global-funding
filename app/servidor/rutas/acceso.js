// Registro, inicio de sesión en dos pasos y seguridad de la cuenta.
import { Falla } from '../errores.js';
import { correoValido } from '../validacion.js';

export const contexto = (req) => ({ ip: req.ip, agente: req.headers['user-agent'] });

/** Exige una sesión que ya pasó los dos pasos. */
export async function exigirSesion(req) {
  if (!req.sesion?.completa) throw new Falla(401, 'Tu sesión terminó. Vuelve a ingresar.');
}

const codigoValido = (v) => {
  const c = typeof v === 'string' ? v.replace(/\s/g, '') : '';
  if (!/^\d{6}$/.test(c)) throw new Falla(400, 'Ingresa los 6 dígitos del código.');
  return c;
};

export async function rutasAcceso(app) {
  const { acceso, bitacora, bd, clientes, config } = app.servicios;
  // Estas rutas prueban contraseñas y códigos: límite más bajo que el resto
  const limitada = { config: { rateLimit: { max: config.limites.acceso, timeWindow: 60_000 } } };

  app.get('/sesion', async (req) => ({
    usuario: req.sesion?.completa ? { id: req.sesion.usuario_id, email: req.sesion.email, rol: req.sesion.rol, acepto_textos: clientes.aceptoTextos(req.sesion.usuario_id) } : null,
    demo: config.demo,
  }));

  app.post('/registro', limitada, async (req) => acceso.registrar(correoValido(req.body?.email), req.body?.clave, req.body, contexto(req)));
  app.post('/registro/reenviar', limitada, async (req) => acceso.reenviarRegistro(correoValido(req.body?.email)));
  app.post('/registro/confirmar', limitada, async (req, reply) => {
    reply.abrirCookie(acceso.confirmarRegistro(correoValido(req.body?.email), codigoValido(req.body?.codigo), contexto(req)));
    return { ok: true };
  });

  app.post('/ingreso', limitada, async (req, reply) => {
    const { token, ...resto } = await acceso.ingresar(correoValido(req.body?.email), req.body?.clave, contexto(req));
    reply.abrirCookie(token);
    return resto;
  });
  const exigirPendiente = async (req) => { if (!req.sesion || req.sesion.completa) throw new Falla(401, 'El inicio de sesión venció. Vuelve a escribir tu contraseña.'); };
  app.post('/ingreso/codigo', { ...limitada, preHandler: exigirPendiente }, async (req, reply) => {
    reply.abrirCookie(acceso.completarIngreso(req.sesion, codigoValido(req.body?.codigo), contexto(req)));
    return { ok: true };
  });
  app.post('/ingreso/reenviar', { ...limitada, preHandler: exigirPendiente }, async (req) => acceso.reenviarIngreso(req.sesion));

  app.post('/clave/codigo', limitada, async (req) => acceso.pedirCambioClave(correoValido(req.body?.email)));
  app.post('/clave', limitada, async (req, reply) => {
    await acceso.cambiarClave(correoValido(req.body?.email), codigoValido(req.body?.codigo), req.body?.clave, contexto(req));
    reply.cerrarCookie();
    return { ok: true };
  });

  app.post('/salir', async (req, reply) => {
    if (req.sesion) {
      acceso.cerrarSesion(req.sesion);
      bitacora.anotar({ actor: req.sesion.usuario_id, accion: 'salida', ip: req.ip });
    }
    reply.cerrarCookie();
    return { ok: true };
  });

  // Código para confirmar una operación (abrir, aceptar o cambiar datos)
  app.post('/confirmacion', { ...limitada, preHandler: exigirSesion }, async (req) => acceso.pedirConfirmacion(req.sesion));
  app.post('/confirmacion/codigo', { ...limitada, preHandler: exigirSesion }, async (req) => { acceso.confirmar(req.sesion, codigoValido(req.body?.codigo)); return { ok: true }; });

  app.get('/sesiones', { preHandler: exigirSesion }, async (req) => ({
    sesiones: acceso.sesionesDe(req.sesion),
    actividad: bd.todas(`SELECT created_at, accion, ip FROM bitacora WHERE actor = ? AND accion IN ('acceso','acceso_fallido','acceso_bloqueado','clave_cambiada','sesiones_cerradas')
      ORDER BY id DESC LIMIT 10`, req.sesion.usuario_id),
  }));
  app.post('/sesiones/cerrar-otras', { preHandler: exigirSesion }, async (req) => {
    const cerradas = acceso.cerrarOtras(req.sesion);
    bitacora.anotar({ actor: req.sesion.usuario_id, accion: 'sesiones_cerradas', ip: req.ip });
    return { cerradas };
  });
}
