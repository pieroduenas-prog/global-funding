// Pruebas de la API: cada una intenta algo que un atacante o un cliente curioso intentaría.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { crearApp } from '../app.js';
import { crearKeynua } from '../keynua.js';
import { leerConfig } from '../config.js';

const carpeta = mkdtempSync(join(tmpdir(), 'gf-pruebas-'));
const base = leerConfig({ GF_DATOS: carpeta });
const SIN_LIMITE = { general: 1e6, acceso: 1e6, publico: 1e6 };
const app = await crearApp({ ...base, limites: SIN_LIMITE });
after(() => app.close());
const { bd, bitacora } = app.servicios;

const CLAVE = 'tres gatos en la azotea';
const ORIGEN = { origin: base.origen, 'x-gf': '1' };

const ACEPTA = { acepta_terminos: true, acepta_privacidad: true, acepta_declaracion: true };
/** Navegador de mentira: guarda su cookie entre peticiones. */
function navegador(destino = app) {
  let cookie = '';
  const pedir = async (method, url, payload, headers = {}) => {
    const r = await destino.inject({ method, url: `/api${url}`, payload, headers: { ...ORIGEN, ...(cookie ? { cookie } : {}), ...headers } });
    const c = r.cookies.find((x) => x.name === 'gf');
    if (c) cookie = c.value ? `gf=${c.value}` : '';
    return { status: r.statusCode, cuerpo: r.headers['content-type']?.includes('json') ? r.json() : r.body, headers: r.headers };
  };
  return { get: (u, h) => pedir('GET', u, undefined, h), post: (u, p = {}, h) => pedir('POST', u, p, h), put: (u, p, h) => pedir('PUT', u, p, h), borrar: (u) => pedir('DELETE', u), cookie: () => cookie, usar: (c) => { cookie = c; } };
}
async function registrado(email) {
  const n = navegador();
  const { cuerpo } = await n.post('/acceso/registro', { email, clave: CLAVE, ...ACEPTA });
  assert.equal((await n.post('/acceso/registro/confirmar', { email, codigo: cuerpo.codigo_demo })).status, 200);
  return n;
}
async function demo(quien) { const n = navegador(); await n.post('/demo/entrar', { quien }); return n; }
async function confirmar(n) {
  const { cuerpo } = await n.post('/acceso/confirmacion');
  assert.equal((await n.post('/acceso/confirmacion/codigo', { codigo: cuerpo.codigo_demo })).status, 200);
}
const otroCodigo = (c) => (c === '000000' ? '111111' : '000000');

test('sin sesión no se lee ni se escribe nada privado', async () => {
  const n = navegador();
  for (const u of ['/plataforma', '/ficha', '/mis-datos', '/acceso/sesiones', '/borradores/ficha', '/interno/fichas', '/interno/reportes/crs', '/interno/actividad']) assert.equal((await n.get(u)).status, 401, u);
  assert.equal((await n.post('/ficha', { datos: {} })).status, 401);
});

test('rechaza cambios que no vienen de nuestra página (CSRF)', async () => {
  const n = await demo('ana');
  assert.equal((await n.post('/acceso/salir', {}, { origin: 'https://sitio-malo.com' })).status, 403);
  assert.equal((await n.post('/acceso/salir', {}, { 'x-gf': '' })).status, 403);
  assert.equal((await n.get('/ficha')).status, 200);
});

test('el registro no revela si un correo ya es cliente y exige una contraseña fuerte', async () => {
  await registrado('repetido@ejemplo.pe');
  const r = await navegador().post('/acceso/registro', { email: 'repetido@ejemplo.pe', clave: CLAVE, ...ACEPTA });
  assert.equal(r.status, 200);
  assert.deepEqual(r.cuerpo, {});
  for (const clave of ['corta', 'aaaaaaaaaaaaaaaa', 'password123456', 'nuevo1 nuevo1 nuevo1', undefined, 5]) {
    assert.equal((await navegador().post('/acceso/registro', { email: 'nuevo1@ejemplo.pe', clave, ...ACEPTA })).status, 400, String(clave));
  }
  for (const acepta_privacidad of [undefined, false, 'true']) assert.equal((await navegador().post('/acceso/registro', { email: 'nuevo1@ejemplo.pe', clave: CLAVE, ...ACEPTA, acepta_privacidad })).status, 400, 'sin aceptar la Política no hay usuario');
  assert.match(bd.una("SELECT privacidad FROM usuarios WHERE email = 'repetido@ejemplo.pe'").privacidad, /version/);
});

test('la contraseña sola no abre la sesión: falta el código, que se usa una vez', async () => {
  await registrado('dospasos@ejemplo.pe');
  const n = navegador();
  const { cuerpo } = await n.post('/acceso/ingreso', { email: 'dospasos@ejemplo.pe', clave: CLAVE });
  const pendiente = n.cookie();
  assert.equal((await n.get('/ficha')).status, 401);
  assert.equal((await n.post('/acceso/ingreso/codigo', { codigo: otroCodigo(cuerpo.codigo_demo) })).status, 400);
  assert.equal((await n.post('/acceso/ingreso/codigo', { codigo: cuerpo.codigo_demo })).status, 200);
  assert.notEqual(n.cookie(), pendiente, 'la sesión cambia de identificador');
  assert.equal((await n.get('/ficha')).status, 200);
  const viejo = navegador(); viejo.usar(pendiente);
  assert.equal((await viejo.post('/acceso/ingreso/codigo', { codigo: cuerpo.codigo_demo })).status, 401);
});

test('cinco contraseñas malas bloquean el acceso, aunque la sexta sea correcta', async () => {
  await registrado('bloqueo@ejemplo.pe');
  const n = navegador();
  await Promise.all(Array.from({ length: 5 }, () => n.post('/acceso/ingreso', { email: 'bloqueo@ejemplo.pe', clave: 'no es esta clave' })));
  assert.equal((await n.post('/acceso/ingreso', { email: 'bloqueo@ejemplo.pe', clave: CLAVE })).status, 401);
});

test('un código se agota a los cinco intentos', async () => {
  const n = navegador(); const email = 'intentos@ejemplo.pe';
  const { cuerpo: { codigo_demo: codigo } } = await n.post('/acceso/registro', { email, clave: CLAVE, ...ACEPTA });
  for (let i = 0; i < 5; i += 1) await n.post('/acceso/registro/confirmar', { email, codigo: otroCodigo(codigo) });
  assert.equal((await n.post('/acceso/registro/confirmar', { email, codigo })).status, 400);
});

test('cambiar la contraseña cierra todas las sesiones', async () => {
  const email = 'cambio@ejemplo.pe';
  const abierta = await registrado(email);
  const n = navegador();
  const { cuerpo } = await n.post('/acceso/clave/codigo', { email });
  assert.equal((await n.post('/acceso/clave', { email, codigo: cuerpo.codigo_demo, clave: 'otra frase mucho mejor' })).status, 200);
  assert.equal((await abierta.get('/ficha')).status, 401);
  assert.equal((await n.post('/acceso/ingreso', { email, clave: CLAVE })).status, 401);
  assert.deepEqual((await n.post('/acceso/clave/codigo', { email: 'noexiste@ejemplo.pe' })).cuerpo, {});
});

test('la sesión vence por inactividad', async () => {
  const n = await registrado('inactivo@ejemplo.pe');
  bd.correr('UPDATE sesiones SET ultima = ultima - ? WHERE usuario_id = (SELECT id FROM usuarios WHERE email = ?)', base.sesion.inactividad + 1000, 'inactivo@ejemplo.pe');
  assert.equal((await n.get('/ficha')).status, 401);
});

test('un cliente no ve ni toca lo de otro', async () => {
  const ana = await demo('ana');
  const extrano = await registrado('extrano@ejemplo.pe');
  const { cuerpo } = await ana.get('/plataforma');
  const cuenta = cuerpo.cuentas.find((c) => c.tipo === 'mancomunada');
  await confirmar(extrano);
  assert.equal((await extrano.post(`/cuentas/${cuenta.id}/aceptar`)).status, 404);
  assert.equal((await extrano.post(`/cuentas/${cuenta.id}/cambios`, { datos: cuenta.datos })).status, 404);
  assert.equal((await extrano.get('/plataforma')).cuerpo.ficha, null);
  for (const u of ['/interno/fichas', `/interno/fichas/${cuerpo.ficha.id}`, '/interno/reportes/ubo', '/interno/prospectos', '/interno/bitacora']) assert.equal((await ana.get(u)).status, 404, u);
  assert.equal((await ana.put(`/interno/cuentas/${cuenta.id}/estado`, { estado: 'activa' })).status, 404);
});

test('los adjuntos se validan por contenido y solo los abre su dueño', async () => {
  const ana = await demo('ana'); const luis = await demo('luis');
  const subir = (n, nombre, bytes) => n.post('/archivos', Buffer.concat([
    Buffer.from(`--x\r\nContent-Disposition: form-data; name="archivo"; filename="${nombre}"\r\nContent-Type: application/pdf\r\n\r\n`), bytes, Buffer.from('\r\n--x--\r\n'),
  ]), { 'content-type': 'multipart/form-data; boundary=x' });
  assert.equal((await subir(ana, 'poder.pdf', Buffer.from('<script>alert(1)</script>'))).status, 400);
  const { status, cuerpo } = await subir(ana, '../../poder.pdf', Buffer.from('%PDF-1.7 prueba de poder'));
  assert.equal(status, 200);
  assert.ok(!cuerpo.nombre.includes('/'));
  const r = await ana.get(`/archivos/${cuerpo.id}`);
  assert.match(r.headers['content-disposition'], /^attachment/);
  assert.equal((await luis.get(`/archivos/${cuerpo.id}`)).status, 404);
  assert.equal((await ana.get('/archivos/..%2Fplataforma.db')).status, 404);
  assert.ok(!readFileSync(join(carpeta, 'archivos', cuerpo.id)).includes('prueba de poder'), 'el archivo queda cifrado');
});

test('el servidor exige la ficha completa y descarta lo que no corresponde', async () => {
  const n = await registrado('ficha@ejemplo.pe');
  assert.equal((await n.post('/ficha', { datos: { nombres: 'Solo nombre' } })).status, 400);
  for (const datos of [null, 'x', [], { nombres: { $ne: 1 } }, { cotitulares: 5, nombres: [] }]) assert.equal((await n.post('/ficha', { datos })).status, 400);
  const { datos } = (await (await demo('ana')).get('/ficha')).cuerpo.ficha;
  const propia = { ...datos, numero_documento: '11223344', apoderado_poder_archivo: undefined, email: 'ajeno@ejemplo.pe', codigo_cliente: 'PIRATA', estado: 'aprobada', campo_inventado: 1 };
  const r = await n.post('/ficha', { datos: propia });
  assert.equal(r.status, 200, JSON.stringify(r.cuerpo));
  assert.equal((await n.post('/ficha', { datos: propia })).status, 409, 'solo se envía una vez');
  const equipo = await demo('equipo');
  const { ficha } = (await equipo.get(`/interno/fichas/${r.cuerpo.id}`)).cuerpo;
  assert.equal(ficha.estado, 'enviada');
  assert.equal(ficha.email, 'ficha@ejemplo.pe');
  assert.equal(ficha.datos.codigo_cliente, undefined);
  assert.equal(ficha.datos.campo_inventado, undefined);
  const copia = await registrado('copia@ejemplo.pe');
  assert.equal((await copia.post('/ficha', { datos: propia })).status, 409, 'no hay dos fichas con el mismo documento');
});

test('el cliente no ve los datos de uso interno', async () => {
  const equipo = await demo('equipo'); const ana = await demo('ana');
  const { id } = (await ana.get('/ficha')).cuerpo.ficha;
  const { ficha } = (await equipo.get(`/interno/fichas/${id}`)).cuerpo;
  assert.equal((await equipo.put(`/interno/fichas/${id}`, { estado: 'borrador', datos: { ...ficha.datos, codigo_cliente: 'C-77' } })).status, 200);
  assert.equal((await equipo.get(`/interno/fichas/${id}`)).cuerpo.ficha.datos.codigo_cliente, 'C-77');
  assert.ok(!JSON.stringify((await ana.get('/plataforma')).cuerpo).includes('C-77'));
  await equipo.put(`/interno/fichas/${id}`, { estado: 'borrador', datos: ficha.datos });
});

test('un cambio en la mancomunada necesita el código de cada titular', async () => {
  const ana = await demo('ana'); const luis = await demo('luis');
  const leer = async (n) => (await n.get('/plataforma')).cuerpo;
  const cuenta = (await leer(ana)).cuentas.find((c) => c.tipo === 'mancomunada');
  const datos = { ...cuenta.datos, monto_pen: 9000, porcentaje_titular: 99 };
  assert.equal((await ana.post(`/cuentas/${cuenta.id}/cambios`, { datos })).status, 403, 'sin código no se propone');
  await confirmar(ana);
  const r = await ana.post(`/cuentas/${cuenta.id}/cambios`, { datos });
  assert.equal(r.status, 200, JSON.stringify(r.cuerpo));
  assert.equal((await luis.post(`/cambios/${r.cuerpo.id}/aceptar`)).status, 403, 'sin código no se acepta');
  assert.equal((await ana.post(`/cambios/${r.cuerpo.id}/aceptar`)).status, 409, 'nadie acepta dos veces');
  assert.equal((await leer(luis)).cuentas.find((c) => c.id === cuenta.id).datos.monto_pen, 70000, 'sigue vigente lo anterior');
  await confirmar(luis);
  assert.equal((await luis.post(`/cambios/${r.cuerpo.id}/aceptar`)).cuerpo.estado, 'aplicado');
  const nueva = (await leer(ana)).cuentas.find((c) => c.id === cuenta.id);
  assert.equal(nueva.datos.monto_pen, 9000);
  assert.equal((await ana.post(`/cuentas/${cuenta.id}/cambios`, { datos: { ...datos, moneda_inversion: ['EUR'] } })).status, 400, 'solo soles o dólares');
  assert.equal(nueva.datos.porcentaje_titular, 60, 'la participación no se cambia por esta vía');
  assert.ok(!JSON.stringify(nueva).includes('"ip"'));
});

test('solo el equipo registra títulos valor y cada cliente ve los suyos, sin las notas', async () => {
  const ana = await demo('ana'); const luis = await demo('luis'); const equipo = await demo('equipo');
  const mias = async (n) => (await n.get('/plataforma')).cuerpo.inversiones;
  const individual = (await ana.get('/plataforma')).cuerpo.cuentas.find((c) => c.inicial);
  const datos = { instrumento: 'bonos_corporativos', fondo: 'Fondo Uno', serie: 'Serie A', fecha_emision: '2026-12-01', fecha_vencimiento: '2027-12-01', moneda: 'PEN', monto: 50000.5, tasa_anual: 8.25, periodicidad_pago: 'trimestral', estado: 'vigente', notas: 'secreto del equipo' };
  assert.equal((await ana.post('/interno/operaciones', { cuenta_id: individual.id, datos })).status, 404);
  for (const malo of [{ monto: 0 }, { monto: 'x' }, { monto: 1.005 }, { instrumento: 'acciones' }, { fecha_emision: '2026-13-45' }, { fecha_vencimiento: '2026-01-01' }, { tasa_anual: -1 }, { numero_valores: 1.5 }, { moneda: { a: 1 } }, { instrumento: 'cuotas_participacion' }, { moneda: 'EUR' }]) {
    assert.equal((await equipo.post('/interno/operaciones', { cuenta_id: individual.id, datos: { ...datos, ...malo } })).status, 400, JSON.stringify(malo));
  }
  assert.equal((await equipo.post('/interno/operaciones', { cuenta_id: 'no-existe', datos })).status, 404);
  const { cuerpo: { id } } = await equipo.post('/interno/operaciones', { cuenta_id: individual.id, datos });
  const [vista] = await mias(ana);
  assert.equal(vista.monto, 50000.5);
  assert.ok(!JSON.stringify(vista).includes('secreto'));
  assert.deepEqual(await mias(luis), []);
  assert.equal((await ana.put(`/interno/operaciones/${id}`, { datos: { ...datos, monto: 1 } })).status, 404);
  assert.equal((await equipo.put(`/interno/operaciones/${id}`, { datos: { ...datos, estado: 'pagada' } })).status, 200);
  assert.equal((await mias(ana))[0].estado, 'pagada');
  assert.equal((await equipo.borrar(`/interno/operaciones/${id}`)).status, 200);
  assert.deepEqual(await mias(ana), []);
  assert.ok(bd.una('SELECT 1 FROM operaciones WHERE id = ? AND retirada_at IS NOT NULL', id), 'queda el registro');
  assert.equal(bd.una("SELECT detalle FROM bitacora WHERE accion = 'titulo_editado'").detalle, 'estado');
});

test('una mancomunada se elimina solo si falta aceptarla, y solo quien la agregó', async () => {
  const ana = await demo('ana'); const luis = await demo('luis'); const equipo = await demo('equipo');
  const cuentas = async (n) => (await n.get('/plataforma')).cuerpo.cuentas;
  const activa = (await cuentas(ana)).find((c) => c.tipo === 'mancomunada');
  assert.equal((await ana.borrar(`/cuentas/${activa.id}`)).status, 409);
  assert.equal((await ana.borrar(`/cuentas/${(await cuentas(ana)).find((c) => c.inicial).id}`)).status, 409);
  await confirmar(ana);
  const { cuerpo: nueva } = await ana.post('/cuentas', { datos: { ...activa.datos, porcentaje_titular: undefined, cotitulares: activa.datos.cotitulares.map(({ porcentaje, ...c }) => c) } });
  assert.ok((await cuentas(luis)).some((c) => c.id === nueva.id), 'le llega la invitación');
  assert.equal((await equipo.post('/interno/operaciones', { cuenta_id: nueva.id, datos: { instrumento: 'cuotas_participacion', fecha_emision: '2026-12-01', moneda: 'PEN', monto: 10, estado: 'vigente' } })).status, 409, 'sin código no admite títulos');
  assert.equal((await luis.borrar(`/cuentas/${nueva.id}`)).status, 409);
  assert.equal((await ana.borrar(`/cuentas/${nueva.id}`)).status, 200);
  assert.ok(!(await cuentas(luis)).some((c) => c.id === nueva.id));
});

test('una confirmación sirve para una sola operación', async () => {
  const ana = await demo('ana');
  const { ficha } = (await ana.get('/plataforma')).cuerpo;
  await confirmar(ana);
  const cambio = (celular) => ana.post('/ficha/actualizacion', { datos: { ...ficha.datos, celular, nombres: 'Otra Persona' } });
  const r = await cambio('911222333');
  assert.equal(r.status, 200, JSON.stringify(r.cuerpo));
  assert.deepEqual(r.cuerpo.cambios.map((c) => c.id), ['celular'], 'el nombre no se puede cambiar');
  assert.equal((await cambio('944555666')).status, 403);
});

test('los formularios públicos validan, ignoran robots y no se pueden leer', async () => {
  const n = navegador();
  const p = { nombre: 'Rosa Díaz', celular: '999888777', tipo_documento: 'DNI', numero_documento: '44556677', moneda: 'PEN', monto_rango: 'PEN_100K_MAS', acepta_terminos: true, acepta_declaracion: true };
  assert.equal((await n.post('/prospectos', p)).status, 200);
  assert.equal((await n.post('/prospectos', { ...p, nombre: 'Rosa Dólares', moneda: 'USD', monto_rango: 'USD_10K_30K' })).status, 200);
  assert.equal((await n.post('/prospectos', { ...p, nombre: 'Robot', sitio_web: 'http://spam' })).status, 200);
  for (const malo of [{ numero_documento: '1' }, { monto_rango: 'USD_30K_MAS' }, { moneda: 'EUR' }, { moneda: '' }, { acepta_terminos: 'true' }, { nombre: { a: 1 } }, { email: 'x' }, { monto_rango: '__proto__' }]) {
    assert.equal((await n.post('/prospectos', { ...p, ...malo })).status, 400, JSON.stringify(malo));
  }
  const lista = (await (await demo('equipo')).get('/interno/prospectos')).cuerpo;
  assert.deepEqual(lista.filter((x) => !x.id.startsWith('ejemplo-')).map((x) => x.nombre).sort(), ['Rosa Dólares', 'Rosa Díaz'].sort());
});

test('derechos sobre los datos: plazos, privacidad y retiro de la publicidad', async () => {
  const n = navegador();
  const pedido = { tipo: 'cancelacion', nombre: 'Persona Externa', tipo_documento: 'DNI', numero_documento: '55667788', email: 'externa@ejemplo.pe', detalle: 'Borren mis datos' };
  const r = await n.post('/solicitudes', pedido);
  assert.match(r.cuerpo.codigo, /^DP-/);
  assert.equal(r.cuerpo.dias, 10);
  for (const malo of [{ tipo: 'inventado' }, { numero_documento: '1' }, { email: 'x' }, { detalle: '' }]) assert.equal((await n.post('/solicitudes', { ...pedido, ...malo })).status, 400, JSON.stringify(malo));
  const ana = await demo('ana'); const luis = await demo('luis'); const equipo = await demo('equipo');
  assert.equal((await ana.post('/mis-solicitudes', { tipo: 'acceso', detalle: 'Quiero mis datos', nombre: 'Otra' })).cuerpo.dias, 20);
  assert.equal((await ana.get('/plataforma')).cuerpo.solicitudes.length, 1);
  assert.equal((await luis.get('/plataforma')).cuerpo.solicitudes.length, 0);
  const lista = (await equipo.get('/interno/solicitudes')).cuerpo;
  assert.ok(lista.some((x) => x.nombre === 'Pérez Rojas Ana' && x.vence), 'la identidad sale de la ficha, no del formulario');
  assert.equal((await equipo.put(`/interno/solicitudes/${r.cuerpo.codigo}/estado`, { estado: 'atendida' })).status, 200);
  assert.equal((await ana.put('/comunicaciones', { acepta: false })).status, 200);
  assert.equal((await ana.get('/ficha')).cuerpo.ficha.datos.autoriza_comercial, false);
});

test('retirar el acceso a una persona del equipo cierra sus sesiones', async () => {
  const equipo = await demo('equipo');
  bd.correr("INSERT INTO usuarios (id, email, clave, rol, confirmado_at, created_at) VALUES ('otra', 'otra@globalfunding.pe', 'x', 'interno', '2026-01-01', '2026-01-01')");
  const otra = navegador(); otra.usar(`gf=${app.servicios.acceso.abrirSesion({ id: 'otra' }, true, { ip: '1.1.1.1' })}`);
  assert.equal((await otra.get('/interno/fichas')).status, 200);
  assert.equal((await equipo.put('/interno/equipo/otra', { activo: false })).status, 200);
  assert.equal((await otra.get('/interno/fichas')).status, 401);
  const yo = (await equipo.get('/interno/equipo')).cuerpo.personas.find((p) => p.email.startsWith('equipo'));
  assert.equal((await equipo.put(`/interno/equipo/${yo.id}`, { activo: false })).status, 409);
  assert.ok(bd.una("SELECT 1 FROM bitacora WHERE accion = 'lista_vista'"), 'queda registro de las consultas');
});

test('no registra a menores de edad', async () => {
  const n = await registrado('menor@ejemplo.pe');
  const { datos } = (await (await demo('luis')).get('/ficha')).cuerpo.ficha;
  const r = await n.post('/ficha', { datos: { ...datos, numero_documento: '70707070', fecha_nacimiento: '2012-05-05' } });
  assert.equal(r.status, 400);
  assert.match(JSON.stringify(r.cuerpo.errores), /mayor de 18/);
});

test('borra lo vencido y deja un respaldo verificado', async () => {
  const viejo = new Date(Date.now() - 400 * 86_400_000).toISOString();
  bd.correr("INSERT INTO usuarios (id, email, clave, created_at) VALUES ('viejo', 'viejo@ejemplo.pe', 'x', ?)", viejo);
  bd.correr("INSERT INTO prospectos (id, datos, created_at) VALUES ('viejo', x'00', ?)", viejo);
  const antes = bd.una('SELECT count(*) AS n FROM prospectos').n;
  app.servicios.mantenimiento.depurar();
  assert.equal(bd.una("SELECT 1 FROM usuarios WHERE id = 'viejo'"), undefined);
  assert.equal(bd.una('SELECT count(*) AS n FROM prospectos').n, antes - 1, 'los recientes se quedan');
  assert.equal(await app.servicios.mantenimiento.respaldar(), true);
  assert.equal(readdirSync(join(carpeta, 'respaldos')).filter((f) => f.endsWith('.db')).length, 1);
});

test('los datos personales no quedan legibles en la base', async () => {
  bd.correr('PRAGMA wal_checkpoint(TRUNCATE)');
  const bytes = Buffer.concat(readdirSync(carpeta).filter((f) => f.startsWith('plataforma.db')).map((f) => readFileSync(join(carpeta, f))));
  for (const t of ['Rosa Díaz', '44556677', '12345678', 'Banco Andino', '00219311234567801256', CLAVE]) assert.ok(!bytes.includes(t), t);
});

test('la bitácora registra las consultas del equipo y no se puede alterar', async () => {
  assert.ok(bd.una("SELECT 1 FROM bitacora WHERE accion = 'ficha_vista'"));
  assert.equal(bitacora.revisar(), null);
  assert.throws(() => bd.correr("UPDATE bitacora SET accion = 'x' WHERE id = 2"), /no se modifica/);
  assert.throws(() => bd.correr('DELETE FROM bitacora WHERE id = 2'), /no se borra/);
  bd.correr('DROP TRIGGER bitacora_fija_u');
  bd.correr("UPDATE bitacora SET accion = 'x' WHERE id = 2");
  assert.equal(bitacora.revisar(), 2, 'detecta la alteración aunque quiten el candado');
});

test('limita los intentos por IP', async () => {
  const aparte = await crearApp({ ...base, carpeta: mkdtempSync(join(tmpdir(), 'gf-limite-')) });
  const n = navegador(aparte);
  let r;
  for (let i = 0; i <= base.limites.publico; i += 1) r = await n.post('/prospectos', {});
  assert.equal(r.status, 429);
  await aparte.close();
});

test('en producción no arranca con una configuración insegura', () => {
  assert.throws(() => leerConfig({ NODE_ENV: 'production', GF_DATOS: carpeta }), /GF_CLAVE_DATOS/);
  assert.throws(() => leerConfig({ NODE_ENV: 'production', GF_DEMO: '1', GF_DATOS: carpeta }), /GF_CLAVE_MUESTRA/);
  assert.throws(() => leerConfig({ NODE_ENV: 'production', GF_DEMO: '1', GF_CLAVE_MUESTRA: 'corta', GF_DATOS: carpeta }), /GF_CLAVE_MUESTRA/);
  assert.throws(() => leerConfig({ NODE_ENV: 'production', GF_CLAVE_MUESTRA: 'x'.repeat(20), GF_DATOS: carpeta }), /GRAPH_SECRETO/);
  assert.throws(() => leerConfig({ NODE_ENV: 'production', GF_ORIGEN: 'http://x.pe', GF_DATOS: carpeta }), /https/);
});

test('la versión de muestra publicada no entrega nada sin su clave', async () => {
  const clave = 'clave-de-muestra-larga';
  const config = leerConfig({ NODE_ENV: 'production', GF_DEMO: '1', GF_CLAVE_MUESTRA: clave, GF_ORIGEN: 'https://muestra.ejemplo.pe', GF_CLAVE_DATOS: Buffer.alloc(32, 7).toString('base64'), GF_DATOS: mkdtempSync(join(tmpdir(), 'gf-muestra-')) });
  const muestra = await crearApp({ ...config });
  const pedir = (method, url, headers = {}, payload) => muestra.inject({ method, url, headers, payload });
  const basica = (c) => ({ authorization: `Basic ${Buffer.from(`globalfunding:${c}`).toString('base64')}` });
  const propia = { origin: 'https://muestra.ejemplo.pe', 'x-gf': '1' };
  for (const url of ['/', '/plataforma/', '/api/acceso/sesion', '/api/interno/fichas', '/no-existe']) {
    const r = await pedir('GET', url);
    assert.equal(r.statusCode, 401, url);
    assert.match(r.headers['www-authenticate'], /^Basic/);
  }
  assert.equal((await pedir('POST', '/api/demo/entrar', propia, { quien: 'equipo' })).statusCode, 401);
  assert.equal((await pedir('GET', '/api/acceso/sesion', basica('otra-clave'))).statusCode, 401);
  assert.equal((await pedir('GET', '/api/acceso/sesion', basica(clave))).json().demo, true);
  const entrada = await pedir('POST', '/api/demo/entrar', { ...propia, ...basica(clave) }, { quien: 'ana' });
  assert.match(entrada.headers['set-cookie'], /^__Host-gf=.*HttpOnly; Secure; SameSite=Strict/);
  assert.equal((await pedir('GET', '/api/salud')).statusCode, 200, 'el servidor puede revisar que está viva');
  await muestra.close();
});

test('los contadores y el inicio de la intranet son solo del equipo', async () => {
  const ana = await demo('ana'); const equipo = await demo('equipo');
  for (const ruta of ['/interno/pendientes', '/interno/inicio']) {
    assert.equal((await navegador().get(ruta)).status, 401, ruta);
    assert.equal((await ana.get(ruta)).status, 404, ruta);
    assert.equal((await equipo.get(ruta)).status, 200, ruta);
  }
  const { cuerpo: inicio } = await equipo.get('/interno/inicio'); const { cuerpo: n } = await equipo.get('/interno/pendientes');
  assert.equal(n.reclamos, inicio.reclamos.filter((x) => x.estado !== 'respondido').length);
  assert.ok(inicio.fichas.every((f) => !f.datos), 'la lista no lleva la ficha completa');
});

test('quien aceptó los textos al crear su usuario no los repite en la ficha', async () => {
  const n = await registrado('acepto@ejemplo.pe');
  assert.equal((await n.get('/ficha')).cuerpo.acepto_textos, true);
  bd.correr("UPDATE usuarios SET privacidad = ? WHERE email = 'acepto@ejemplo.pe'", JSON.stringify({ version: 'anterior' }));
  assert.equal((await n.get('/ficha')).cuerpo.acepto_textos, false, 'un usuario anterior solo había aceptado la Política');
});

test('la versión de muestra solo se abre a propósito, y nunca en el sistema real', async () => {
  const base = { NODE_ENV: 'production', GF_DEMO_ABIERTA: '1', GF_ORIGEN: 'https://muestra.ejemplo.pe', GF_CLAVE_DATOS: Buffer.alloc(32, 7).toString('base64'), GF_DATOS: mkdtempSync(join(tmpdir(), 'gf-abierta-')) };
  assert.throws(() => leerConfig(base), /GF_DEMO_ABIERTA/);
  const abierta = await crearApp(leerConfig({ ...base, GF_DEMO: '1' }));
  const r = await abierta.inject({ method: 'GET', url: '/api/acceso/sesion' });
  assert.deepEqual([r.statusCode, r.headers['x-robots-tag']], [200, 'noindex, nofollow']);
  assert.equal((await abierta.inject({ method: 'GET', url: '/api/interno/fichas' })).statusCode, 401, 'la intranet sigue pidiendo sesión');
  await abierta.close();
});

test('la firma con Keynua: apagada sin llaves, y con ellas solo para fichas aprobadas', async () => {
  const equipo = await demo('equipo'); const ana = await demo('ana');
  const { cuerpo: lista } = await equipo.get('/interno/fichas'); const id = lista.find((f) => f.email === 'invitado@globalfunding.pe').id;
  const firma = { pdfBase64: Buffer.from('%PDF-1.7 prueba').toString('base64') };
  const estado = (e) => bd.correr('UPDATE fichas SET estado = ? WHERE id = ?', e, id);
  assert.equal((await ana.post(`/interno/fichas/${id}/firma`, firma)).status, 404, 'un cliente no ve la ruta');
  estado('enviada');
  assert.equal((await equipo.post(`/interno/fichas/${id}/firma`, firma)).status, 409, 'no está aprobada');
  estado('aprobada');
  assert.equal((await equipo.post(`/interno/fichas/${id}/firma`, firma)).status, 409, 'sin llaves');
  assert.equal(bd.una('SELECT estado FROM fichas WHERE id = ?', id).estado, 'aprobada');
  estado('enviada');

  const pedidos = []; const config = { keynua: { url: 'https://keynua.prueba', llave: 'k', token: 't', plantilla: 'p' } }; const registro = { error() {} };
  const ficha = { id: 'x', folio: 'GF01000001', nombre_completo: 'Pérez Ana', email: 'a@b.pe', datos: { celular: '+51 999888777' } };
  const keynua = crearKeynua({ config, registro }, async (url, o) => { pedidos.push([url, o]); return new Response('{"id":"c-1"}', { status: 200 }); });
  assert.equal(await keynua.enviar({ ficha, ...firma }), 'c-1');
  const [url, o] = pedidos[0]; const cuerpo = JSON.parse(o.body);
  assert.deepEqual([url, o.method, o.headers['x-api-key'], cuerpo.users[0].phone, cuerpo.reference], ['https://keynua.prueba/contracts/v1', 'PUT', 'k', '+51999888777', 'x']);
  await assert.rejects(keynua.enviar({ ficha, pdfBase64: 'bm8gZXMgcGRm' }), /PDF/);
  await assert.rejects(crearKeynua({ config, registro }, async () => new Response('{}', { status: 403 })).enviar({ ficha, ...firma }), /403/);
  await assert.rejects(crearKeynua({ config, registro }, async () => { throw new Error('red'); }).enviar({ ficha, ...firma }), /no respondió/);
});

test('el equipo anota prospectos, responde reclamos y da acceso; todo queda cifrado y anotado', async () => {
  const equipo = await demo('equipo'); const ana = await demo('ana');
  const { cripto } = app.servicios;
  bd.correr('INSERT INTO prospectos (id, datos, created_at) VALUES (?,?,?)', 'pr-1', cripto.cifrar({ nombre: '=Rosa', celular: '987654321' }, 'prospectos:pr-1'), '2026-12-01T00:00:00Z');
  bd.correr('INSERT INTO reclamaciones (codigo, datos, created_at) VALUES (?,?,?)', 'LR-1', cripto.cifrar({ nombres: 'Rosa', detalle: 'x' }, 'reclamaciones:LR-1'), '2026-12-01T00:00:00Z');
  for (const [m, u, d] of [['put', '/prospectos/pr-1/notas', { notas: 'x' }], ['put', '/reclamaciones/LR-1', { estado: 'recibido' }], ['post', '/equipo', { email: 'a@b.pe' }], ['get', '/prospectos/exportar']]) assert.equal((await ana[m](`/interno${u}`, d)).status, 404, u);

  assert.equal((await equipo.put('/interno/prospectos/pr-1/notas', { notas: 'Llamar el lunes' })).status, 200);
  const p = (await equipo.get('/interno/prospectos')).cuerpo.find((x) => x.id === 'pr-1');
  assert.equal(p.notas, 'Llamar el lunes'); assert.equal(p.nombre, '=Rosa');
  const exportado = (await equipo.get('/interno/prospectos/exportar')).cuerpo;
  assert.match(exportado, /Llamar el lunes/);
  assert.doesNotMatch(exportado, /[,;"\n]=Rosa/, 'una fórmula no se ejecuta al abrir el archivo en Excel');

  assert.equal((await equipo.put('/interno/reclamaciones/LR-1', { estado: 'respondido' })).status, 400, 'sin respuesta no se cierra');
  assert.equal((await equipo.put('/interno/reclamaciones/LR-1', { estado: 'respondido', respuesta: 'Se atendió', fecha_respuesta: '2026-12-10' })).status, 200);
  const r = (await equipo.get('/interno/reclamaciones')).cuerpo.find((x) => x.codigo === 'LR-1');
  assert.deepEqual([r.estado, r.respuesta, r.detalle], ['respondido', 'Se atendió', 'x']);

  assert.equal((await equipo.post('/interno/equipo', { email: 'nueva@globalfunding.pe', nombre: 'Nueva' })).status, 200);
  assert.equal((await equipo.post('/interno/equipo', { email: 'nueva@globalfunding.pe' })).status, 409);
  const nueva = navegador(); nueva.usar(`gf=${app.servicios.acceso.abrirSesion({ id: bd.una("SELECT id FROM usuarios WHERE email = 'nueva@globalfunding.pe'").id }, true, { ip: '1.1.1.1' })}`);
  const deDemostracion = (await nueva.get('/interno/equipo')).cuerpo.personas.find((x) => x.email === 'equipo@globalfunding.pe');
  assert.equal((await nueva.put(`/interno/equipo/${deDemostracion.id}`, { activo: false })).status, 409, 'nadie deja sin acceso a la demostración');
});

test('los usuarios de ejemplo cubren cada etapa y no se duplican al entrar a la vez', async () => {
  await Promise.all([demo('maria'), demo('equipo'), demo('carlos')]);
  const equipo = await demo('equipo');
  const { cuerpo: inicio } = await equipo.get('/interno/inicio');
  for (const [quien, estado, titulos] of [['maria', 'firmada', 3], ['rosa', 'aprobada', 0], ['jorge', 'revision', 0], ['carlos', 'observada', 0]]) {
    const { cuerpo } = await (await demo(quien)).get('/plataforma');
    assert.deepEqual([cuerpo.ficha.email, cuerpo.ficha.estado, cuerpo.inversiones.length], [`${quien}@globalfunding.pe`, estado, titulos]);
    assert.equal(inicio.fichas.filter((f) => f.email === cuerpo.ficha.email).length, 1);
    assert.ok(!JSON.stringify(cuerpo).includes('Asesor de ejemplo'), 'no ve el uso interno');
  }
  assert.equal(inicio.prospectos.filter((p) => p.id.startsWith('ejemplo-')).length, 3);
  assert.equal((await (await demo('__proto__')).get('/ficha')).cuerpo.ficha.email, 'invitado@globalfunding.pe');
});
