// Rutas del inversionista. Ninguna recibe el identificador del usuario: siempre sale de la sesión.
import { Falla } from '../errores.js';
import { inversionesDe } from '../inversiones.js';
import { leerCampos } from '../validacion.js';
import { exigirSesion } from './acceso.js';

export async function rutasCliente(app) {
  const { clientes, cuentas, operaciones, solicitudes, bitacora } = app.servicios;
  app.addHook('preHandler', exigirSesion);
  const uid = (req) => req.sesion.usuario_id;

  app.get('/ficha', async (req) => ({ ficha: clientes.deUsuario(uid(req)), acepto_textos: clientes.aceptoTextos(uid(req)) }));
  app.post('/ficha', async (req) => {
    const r = clientes.enviar(req.sesion, req.body?.datos, req.ip);
    cuentas.vincularInvitaciones(clientes.deUsuario(uid(req)));
    return r;
  });
  app.post('/ficha/actualizacion', async (req) => clientes.actualizar(req.sesion, req.body?.datos, req.ip));

  // Todo lo que muestra el inicio, en una sola consulta
  app.get('/plataforma', async (req) => {
    const ficha = clientes.deUsuario(uid(req));
    if (!ficha) return { ficha: null };
    cuentas.vincularInvitaciones(ficha);
    const mias = cuentas.deUsuario(uid(req));
    return {
      ficha,
      cuentas: mias,
      cambios: cuentas.cambiosDe(uid(req)),
      actualizaciones: clientes.actualizaciones({ user_id: uid(req) }),
      solicitudes: solicitudes.deUsuario(uid(req)),
      inversiones: inversionesDe(mias, operaciones, clientes),
    };
  });

  app.post('/cuentas', async (req) => cuentas.abrir(req.sesion, clientes.deUsuario(uid(req)), req.body?.datos, req.ip, clientes.vincularArchivos));
  app.post('/cuentas/:id/aceptar', async (req) => cuentas.aceptar(req.sesion, req.params.id, req.ip));
  app.delete('/cuentas/:id', async (req) => { cuentas.eliminarPendiente(req.sesion, req.params.id, req.ip); return { ok: true }; });
  app.post('/cuentas/:id/cambios', async (req) => cuentas.proponerCambio(req.sesion, req.params.id, req.body?.datos, req.ip, clientes.vincularArchivos));
  app.post('/cambios/:id/aceptar', async (req) => cuentas.aceptarCambio(req.sesion, req.params.id, req.ip));
  app.post('/cambios/:id/rechazar', async (req) => cuentas.rechazarCambio(req.sesion, req.params.id, req.ip));

  app.get('/borradores/:clave', async (req) => ({ datos: clientes.borrador(uid(req), req.params.clave) }));
  app.put('/borradores/:clave', async (req) => { clientes.guardarBorrador(uid(req), req.params.clave, req.body?.datos); return { ok: true }; });
  app.delete('/borradores/:clave', async (req) => { clientes.borrarBorrador(uid(req), req.params.clave); return { ok: true }; });

  app.post('/archivos', async (req) => {
    const f = await req.file();
    if (!f) throw new Falla(400, 'Elige un archivo.');
    return clientes.subirArchivo(uid(req), f.filename, await f.toBuffer());
  });
  app.get('/archivos/:id', async (req, reply) => {
    const a = await clientes.abrirArchivo(req.sesion, req.params.id);
    if (req.sesion.rol === 'interno') bitacora.anotar({ actor: uid(req), accion: 'archivo_visto', objeto: req.params.id, ip: req.ip });
    // Lo que sube un cliente es siempre descarga. Solo los PDF que cargó el equipo se pueden ver en el navegador (?ver=1)
    const forma = req.query.ver === '1' && a.delEquipo && a.tipo === 'application/pdf' ? 'inline' : 'attachment';
    return reply.type(a.tipo).header('Content-Disposition', `${forma}; filename*=UTF-8''${encodeURIComponent(a.nombre)}`).send(a.bytes);
  });

  // Retirar o dar el permiso de publicidad, sin código: debe ser tan simple como darlo (arts. 10 y 26.5)
  app.put('/comunicaciones', async (req) => {
    const acepta = req.body?.acepta === true;
    clientes.permitirPublicidad(uid(req), acepta);
    bitacora.anotar({ actor: uid(req), accion: 'publicidad', detalle: acepta ? 'autorizada' : 'retirada', ip: req.ip });
    return { ok: true };
  });
  app.post('/mis-solicitudes', async (req) => {
    const f = clientes.deUsuario(uid(req));
    if (!f) throw new Falla(409, 'Primero envía tu ficha de cliente.');
    const { tipo, detalle } = leerCampos(req.body, { tipo: [true, 20], detalle: [true, 3000] });
    return solicitudes.registrar({ tipo, detalle, nombre: f.nombre_completo, tipo_documento: f.tipo_documento, numero_documento: f.numero_documento, email: req.sesion.email }, { user_id: uid(req), ip: req.ip });
  });

  // Derecho de acceso (Ley N.° 29733): el cliente descarga todo lo que tenemos de él
  app.get('/mis-datos', async (req, reply) => {
    bitacora.anotar({ actor: uid(req), accion: 'datos_descargados', ip: req.ip });
    reply.header('Content-Disposition', 'attachment; filename="mis-datos-global-funding.json"');
    return { generado: new Date().toISOString(), correo: req.sesion.email, ficha: clientes.deUsuario(uid(req)), cuentas: cuentas.deUsuario(uid(req)), inversiones: inversionesDe(cuentas.deUsuario(uid(req)), operaciones, clientes), actualizaciones: clientes.actualizaciones({ user_id: uid(req) }) };
  });
}
