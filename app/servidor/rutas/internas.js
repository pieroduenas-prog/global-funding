// Panel del equipo de Global Funding. Cada consulta o cambio sobre datos de un cliente queda en la bitácora.
import { randomBytes, randomUUID } from 'node:crypto';
import { COLUMNAS_CRS, COLUMNAS_UBO, csv, filasCRS, filasUBO } from '../../compartido/reportes.js';
import { ESTADOS_SOLICITUD } from '../../compartido/derechos.js';
import { ESTADOS_PROSPECTO, etapaProspecto, textoRango } from '../../compartido/prospectos.js';
import { protegerClave } from '../cripto.js';
import { EQUIPO } from '../ejemplo.js';
import { Falla } from '../errores.js';
import { inversionesDelEquipo } from '../inversiones.js';
import { contarPendientes } from '../resumen.js';
import { correoValido, leerCampos } from '../validacion.js';
import { exigirSesion } from './acceso.js';

const REPORTES = { crs: [COLUMNAS_CRS, filasCRS], ubo: [COLUMNAS_UBO, filasUBO] };
const ESTADOS_RECLAMO = ['recibido', 'en_atencion', 'respondido'];
const nombreArchivo = (que) => `attachment; filename="${que}_${new Date().toISOString().slice(0, 10)}.csv"`;

export async function rutasInternas(app) {
  const { bd, cripto, clientes, cuentas, operaciones, bitacora, firmas } = app.servicios;
  app.addHook('preHandler', exigirSesion);
  // Responde 404 y no 403: a un cliente no se le confirma que el panel existe
  app.addHook('preHandler', async (req) => { if (req.sesion.rol !== 'interno') throw new Falla(404, 'No encontramos lo que buscas.'); });
  const anotar = (req, accion, objeto, detalle) => bitacora.anotar({ actor: req.sesion.usuario_id, accion, objeto, detalle, ip: req.ip });

  // Ver datos personales también es un tratamiento: se registra (D.S. 016-2024-JUS, art. 46.3)
  const lista = (nombre, leer) => async (req) => { anotar(req, 'lista_vista', null, nombre); return leer(); };

  // Los contadores del menú no llevan datos personales; el inicio sí, por eso queda anotado
  app.get('/pendientes', async () => contarPendientes(bd));

  app.get('/fichas', lista('fichas', () => clientes.listar()));
  app.get('/fichas/:id', async (req) => {
    const ficha = clientes.porId(req.params.id, { interno: true });
    if (!ficha) throw new Falla(404, 'No encontramos esa ficha.');
    anotar(req, 'ficha_vista', ficha.id);
    const suyas = cuentas.todas().filter((c) => c.titulares.some((t) => t.ficha_id === ficha.id));
    return { ficha, firma: { ...firmas.consumo(), envios: firmas.deFicha(ficha.id) }, actualizaciones: clientes.actualizaciones({ ficha_id: ficha.id }), cuentas: suyas, operaciones: suyas.flatMap((c) => operaciones.deCuenta(c.id)) };
  });
  app.post('/fichas', async (req) => {
    const r = clientes.guardar(req.sesion, null, req.body?.datos, req.body?.estado);
    anotar(req, 'ficha_creada', r.id, req.body.estado);
    return r;
  });
  app.put('/fichas/:id', async (req) => {
    const r = clientes.guardar(req.sesion, req.params.id, req.body?.datos, req.body?.estado);
    anotar(req, 'ficha_editada', r.id, req.body.estado);
    return r;
  });

  // El PDF lo arma el navegador del equipo, que ya tiene el generador; por eso esta ruta admite un cuerpo más grande
  app.post('/fichas/:id/firma', { bodyLimit: 7 * 1024 * 1024, config: { rateLimit: { max: 30, timeWindow: 60_000 } } }, async (req) => {
    const ficha = clientes.porId(req.params.id, { interno: true });
    if (!ficha) throw new Falla(404, 'No encontramos esa ficha.');
    return firmas.enviar({ ficha, documentos: req.body?.documentos, permisoMigraciones: req.body?.permiso_migraciones, actor: req.sesion.usuario_id, ip: req.ip });
  });
  app.get('/firmas', lista('firmas', () => {
    const fichas = new Map(); // un cliente puede tener varios envíos
    const de = (id) => { if (!fichas.has(id)) { const f = clientes.porId(id); fichas.set(id, { cliente: f.nombre_completo, folio: f.folio }); } return fichas.get(id); };
    return { consumo: firmas.consumo(), envios: firmas.ultimos().map((e) => ({ ...e, ...de(e.ficha_id) })) };
  }));
  app.delete('/firmas/:id', async (req) => { await firmas.anular(req.params.id, { actor: req.sesion.usuario_id, ip: req.ip }); return { ok: true }; });
  app.post('/firmas/:id/simular', async (req) => { await firmas.simularFirma(req.params.id, { actor: req.sesion.usuario_id, ip: req.ip }); return { ok: true }; });

  app.get('/reportes/:tipo', async (req, reply) => {
    const r = Object.hasOwn(REPORTES, req.params.tipo) && REPORTES[req.params.tipo];
    if (!r) throw new Falla(404, 'No encontramos ese reporte.');
    const fichas = clientes.todasConDatos();
    anotar(req, 'reporte_exportado', null, `${req.params.tipo}: ${fichas.length} fichas`);
    return reply.type('text/csv; charset=utf-8').header('Content-Disposition', nombreArchivo(`Reporte_${req.params.tipo.toUpperCase()}`)).send(csv(r[0], r[1](fichas)));
  });

  app.get('/cuentas', lista('inversiones', () => ({ cuentas: cuentas.todas(), cambios: cuentas.todosLosCambios() })));
  app.put('/cuentas/:id/estado', async (req) => {
    cuentas.cambiarEstado(req.params.id, req.body?.estado);
    anotar(req, 'cuenta_estado', req.params.id, req.body.estado);
    return { ok: true };
  });

  app.get('/operaciones', async () => inversionesDelEquipo(operaciones.todas(), cuentas, clientes));
  app.post('/operaciones/:id/pagos', async (req) => {
    const [o] = inversionesDelEquipo([operaciones.una(req.params.id)], cuentas, clientes);
    anotar(req, 'pago_registrado', o.id, operaciones.registrarPagos(o.id, o.cronograma?.filas, req.body?.cupones, req.body?.fecha));
    return inversionesDelEquipo([operaciones.una(o.id)], cuentas, clientes)[0];
  });
  app.delete('/operaciones/:id/pagos/:cupon', async (req) => {
    anotar(req, 'pago_quitado', req.params.id, operaciones.quitarPago(req.params.id, req.params.cupon));
    return inversionesDelEquipo([operaciones.una(req.params.id)], cuentas, clientes)[0];
  });
  app.post('/operaciones', async (req) => {
    const r = operaciones.crear(req.body?.cuenta_id, req.body?.datos);
    anotar(req, 'titulo_vinculado', r.id);
    return r;
  });
  app.put('/operaciones/:id', async (req) => {
    const campos = operaciones.editar(req.params.id, req.body?.datos);
    anotar(req, 'titulo_editado', req.params.id, campos.join(','));
    return { ok: true };
  });
  app.delete('/operaciones/:id', async (req) => {
    operaciones.retirar(req.params.id);
    anotar(req, 'titulo_retirado', req.params.id);
    return { ok: true };
  });

  app.post('/operaciones/:id/documentos/:tipo', async (req) => {
    const { id, tipo } = req.params;
    operaciones.admiteDocumento(id, tipo);
    const f = await req.file();
    if (!f) throw new Falla(400, 'Elige un archivo.');
    const archivo = await clientes.subirArchivo(req.sesion.usuario_id, f.filename, await f.toBuffer(), { documento: true, porDia: 300 });
    operaciones.adjuntar(id, tipo, archivo.id);
    anotar(req, 'documento_cargado', id, tipo);
    return { id: archivo.id };
  });
  app.delete('/operaciones/:id/documentos/:tipo', async (req) => {
    operaciones.quitarDocumento(req.params.id, req.params.tipo);
    anotar(req, 'documento_quitado', req.params.id, req.params.tipo);
    return { ok: true };
  });

  app.get('/actualizaciones', lista('actualizaciones', () => clientes.actualizaciones()));
  app.put('/actualizaciones/:id/estado', async (req) => {
    clientes.marcarActualizacion(req.params.id, req.body?.estado);
    anotar(req, 'actualizacion_estado', req.params.id, req.body.estado);
    return { ok: true };
  });

  const listaDe = (tabla, clave) => bd.todas(`SELECT * FROM ${tabla} ORDER BY created_at DESC LIMIT 500`)
    .map((f) => ({ ...cripto.descifrar(f.datos, `${tabla}:${f[clave]}`), [clave]: f[clave], estado: f.estado, created_at: f.created_at, ...(f.vence ? { vence: f.vence } : {}) }));
  const cambiarEstado = (tabla, clave, estados) => async (req) => {
    if (!estados.includes(req.body?.estado)) throw new Falla(400, 'Ese estado no existe.');
    if (!bd.correr(`UPDATE ${tabla} SET estado = ? WHERE ${clave} = ?`, req.body.estado, req.params.id).changes) throw new Falla(404, 'No encontramos ese registro.');
    anotar(req, `${tabla}_estado`, req.params.id, req.body.estado);
    return { ok: true };
  };
  /** Agrega datos del equipo (notas, respuesta) a lo que dejó el visitante, sin tocar lo demás. */
  const completar = (tabla, clave, id, extra, estado) => {
    const f = bd.una(`SELECT datos, estado FROM ${tabla} WHERE ${clave} = ?`, id);
    if (!f) throw new Falla(404, 'No encontramos ese registro.');
    const contexto = `${tabla}:${id}`;
    bd.correr(`UPDATE ${tabla} SET datos = ?, estado = ? WHERE ${clave} = ?`, cripto.cifrar({ ...cripto.descifrar(f.datos, contexto), ...extra }, contexto), estado || f.estado, id);
  };
  app.get('/prospectos', lista('prospectos', () => listaDe('prospectos', 'id')));
  app.put('/prospectos/:id/estado', async (req) => {
    const { estado, motivo } = leerCampos(req.body, { estado: [true, 30], motivo: [false, 300] });
    if (!ESTADOS_PROSPECTO.some(([v]) => v === estado)) throw new Falla(400, 'Esa etapa no existe.');
    if (estado === 'descartado' && !motivo) throw new Falla(400, 'Escribe por qué se descarta.');
    completar('prospectos', 'id', req.params.id, { motivo: estado === 'descartado' ? motivo : null }, estado);
    anotar(req, 'prospectos_estado', req.params.id, estado);
    return { ok: true };
  });
  app.put('/prospectos/:id/notas', async (req) => {
    const { notas } = leerCampos(req.body, { notas: [false, 1000] });
    completar('prospectos', 'id', req.params.id, { notas });
    anotar(req, 'prospecto_nota', req.params.id);
    return { ok: true };
  });
  app.get('/prospectos/exportar', async (req, reply) => {
    const l = listaDe('prospectos', 'id');
    anotar(req, 'reporte_exportado', null, `prospectos: ${l.length}`);
    const filas = l.map((p) => [new Date(p.created_at).toLocaleString('es-PE', { timeZone: 'America/Lima' }), p.nombre, p.tipo_documento, p.numero_documento, p.celular, p.email, p.moneda || String(p.monto_rango || '').slice(0, 3), textoRango(p.monto_rango), etapaProspecto(p.estado), p.motivo, p.notas]);
    return reply.type('text/csv; charset=utf-8').header('Content-Disposition', nombreArchivo('Prospectos'))
      .send(csv(['Fecha', 'Nombre', 'Tipo de documento', 'N° de documento', 'Celular', 'Correo', 'Moneda', 'Monto referencial', 'Etapa', 'Motivo de descarte', 'Notas'], filas));
  });
  app.get('/reclamaciones', lista('reclamos', () => listaDe('reclamaciones', 'codigo')));
  app.put('/reclamaciones/:id', async (req) => {
    const r = leerCampos(req.body, { estado: [true, 20], respuesta: [false, 4000], fecha_respuesta: [false, 10, /^\d{4}-\d{2}-\d{2}$/] });
    if (!ESTADOS_RECLAMO.includes(r.estado)) throw new Falla(400, 'Ese estado no existe.');
    if (r.estado === 'respondido' && !(r.respuesta && r.fecha_respuesta)) throw new Falla(400, 'Escribe la respuesta y su fecha antes de marcarlo como respondido.');
    completar('reclamaciones', 'codigo', req.params.id, { respuesta: r.respuesta, fecha_respuesta: r.fecha_respuesta }, r.estado);
    anotar(req, 'reclamaciones_estado', req.params.id, r.estado);
    return { ok: true };
  });

  app.get('/solicitudes', lista('solicitudes de datos', () => listaDe('solicitudes', 'codigo')));
  app.put('/solicitudes/:id/estado', cambiarEstado('solicitudes', 'codigo', ESTADOS_SOLICITUD.map(([v]) => v)));

  const ultimaRevision = () => bd.una("SELECT max(created_at) AS f FROM bitacora WHERE accion = 'permisos_revisados'").f;
  // Todo lo que muestra el inicio, en una consulta y con una sola anotación
  app.get('/inicio', lista('inicio', () => ({
    fichas: clientes.listar(), cuentas: cuentas.todas(), ops: operaciones.todas(), acts: clientes.actualizaciones(),
    prospectos: listaDe('prospectos', 'id'), reclamos: listaDe('reclamaciones', 'codigo'), solicitudes: listaDe('solicitudes', 'codigo'), revision: ultimaRevision(),
  })));

  // Personas con acceso al panel. Los permisos se revisan al menos cada seis meses (art. 46.1.c).
  app.get('/equipo', async (req) => ({
    yo: req.sesion.usuario_id,
    personas: bd.todas(`SELECT u.id, u.email, u.nombre, u.activo, u.created_at, (SELECT max(created_at) FROM bitacora b WHERE b.actor = u.id AND b.accion = 'acceso') AS ultimo_acceso
      FROM usuarios u WHERE u.rol = 'interno' ORDER BY u.activo DESC, u.email`),
    ultima_revision: ultimaRevision(),
  }));
  // La persona crea su propia contraseña con "¿Olvidaste tu contraseña?", que confirma su correo con un código
  app.post('/equipo', async (req) => {
    const email = correoValido(req.body?.email); const { nombre } = leerCampos(req.body, { nombre: [false, 100] });
    const previo = bd.una('SELECT id, rol, activo FROM usuarios WHERE email = ?', email);
    if (previo?.rol === 'interno' && !previo.activo) { // se le había retirado: se le devuelve
      bd.correr('UPDATE usuarios SET activo = 1, nombre = coalesce(?, nombre) WHERE id = ?', nombre, previo.id);
      anotar(req, 'acceso_devuelto', previo.id);
      return { ok: true };
    }
    if (previo) throw new Falla(409, 'Ese correo ya tiene un usuario. Un cliente no puede ser también del equipo: usa otro correo.');
    const id = randomUUID(); const ahora = new Date().toISOString();
    bd.correr("INSERT INTO usuarios (id, email, nombre, clave, rol, confirmado_at, created_at) VALUES (?,?,?,?,'interno',?,?)", id, email, nombre, await protegerClave(randomBytes(32).toString('hex')), ahora, ahora);
    anotar(req, 'equipo_creado', id);
    return { ok: true };
  });
  app.put('/equipo/:id', async (req) => {
    if (req.params.id === req.sesion.usuario_id) throw new Falla(409, 'No puedes quitarte el acceso a ti.');
    const activo = req.body?.activo === true;
    if (!activo && bd.una('SELECT 1 FROM usuarios WHERE id = ? AND email = ?', req.params.id, EQUIPO)) throw new Falla(409, 'El usuario de demostración no se puede retirar.');
    if (!bd.correr("UPDATE usuarios SET activo = ? WHERE id = ? AND rol = 'interno'", activo ? 1 : 0, req.params.id).changes) throw new Falla(404, 'No encontramos a esa persona.');
    if (!activo) bd.correr('DELETE FROM sesiones WHERE usuario_id = ?', req.params.id);
    anotar(req, activo ? 'acceso_devuelto' : 'acceso_retirado', req.params.id);
    return { ok: true };
  });
  app.post('/equipo/revision', async (req) => { anotar(req, 'permisos_revisados'); return { ok: true }; });

  // Lo que ocurre dentro del navegador y el servidor no puede ver. Solo estas acciones y solo un código como detalle.
  app.post('/actividad', async (req) => {
    const { accion, detalle } = leerCampos(req.body, { accion: [true, 30, /^(pdf_descargado|reclamo_visto)$/], detalle: [false, 30, /^(GF\d{8}|LR-\d{4}-[0-9A-F]{6,12})$/] });
    anotar(req, accion, null, detalle);
    return { ok: true };
  });
  // Registro de actividad del equipo. `alterado` avisa si alguien modificó la base por fuera del sistema.
  app.get('/actividad', async () => ({
    alterado: bitacora.revisar(),
    registros: bd.todas(`SELECT b.id, b.created_at, b.accion, b.detalle, u.email, coalesce(f.folio, c.codigo, p.email) AS referencia FROM bitacora b
      JOIN usuarios u ON u.id = b.actor LEFT JOIN fichas f ON f.id = b.objeto LEFT JOIN cuentas c ON c.id = b.objeto LEFT JOIN usuarios p ON p.id = b.objeto
      WHERE u.rol = 'interno' ORDER BY b.id DESC LIMIT 300`),
  }));
}
