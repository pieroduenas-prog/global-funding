// Pruebas de la API: cada una intenta algo que un atacante o un cliente curioso intentaría.
import { vencimientoDe } from '../../compartido/cronograma.js';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { crearApp } from '../app.js';
import { crearKeynua } from '../keynua.js';
import { leerConfig } from '../config.js';
import { inicioDeMes } from '../firmas.js';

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
  const mias = async (n) => (await n.get('/plataforma')).cuerpo.inversiones.filter((o) => !o.serie?.startsWith('Serie de ejemplo'));
  const individual = (await ana.get('/plataforma')).cuerpo.cuentas.find((c) => c.inicial);
  const datos = { instrumento: 'bonos_corporativos', fondo: 'Fondo Uno', serie: 'Serie A', fecha_emision: '2026-12-01', fecha_vencimiento: '2027-12-01', moneda: 'PEN', monto: 50000.5, tasa_anual: 8.25, periodicidad_pago: 'mensual', estado: 'vigente', notas: 'secreto del equipo' };
  assert.equal((await ana.post('/interno/operaciones', { cuenta_id: individual.id, datos })).status, 404);
  for (const malo of [{ monto: 0 }, { monto: 'x' }, { monto: 1.005 }, { instrumento: 'acciones' }, { fecha_emision: '2026-13-45' }, { fecha_vencimiento: '2026-01-01' }, { tasa_anual: -1 }, { numero_valores: 1.5 }, { moneda: { a: 1 } }, { instrumento: 'cuotas_participacion' }, { moneda: 'EUR' }, { periodicidad_pago: 'trimestral' }, { tasa_anual: '' }, { periodicidad_pago: null }, { fecha_vencimiento: '' }]) {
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

test('documentos de una inversión: los carga el equipo y los abre solo su titular mientras sigan vigentes', async () => {
  const ana = await demo('ana'); const luis = await demo('luis'); const equipo = await demo('equipo');
  const individual = (await ana.get('/plataforma')).cuerpo.cuentas.find((c) => c.inicial);
  const { cuerpo: { id } } = await equipo.post('/interno/operaciones', { cuenta_id: individual.id, datos: { instrumento: 'papeles_comerciales', serie: 'Con documentos', fecha_emision: '2027-01-18', fecha_vencimiento: '2028-01-13', tasa_anual: 10, periodicidad_pago: 'mensual', moneda: 'PEN', monto: 10, estado: 'vigente' } });
  const cargar = async (n, op, tipo, contenido) => {
    const b = 'x-limite'; const cuerpo = `--${b}\r\nContent-Disposition: form-data; name="archivo"; filename="a.pdf"\r\nContent-Type: application/pdf\r\n\r\n${contenido}\r\n--${b}--\r\n`;
    const r = await app.inject({ method: 'POST', url: `/api/interno/operaciones/${op}/documentos/${tipo}`, payload: cuerpo, headers: { 'content-type': `multipart/form-data; boundary=${b}`, origin: base.origen, 'x-gf': '1', cookie: n.cookie() } });
    return { status: r.statusCode, cuerpo: r.json() };
  };
  const PDF = '%PDF-1.4 prueba';
  const vistos = async () => (await ana.get('/plataforma')).cuerpo.inversiones.find((o) => o.id === id)?.documentos.map((d) => d.tipo);
  assert.deepEqual(await vistos(), [], 'sin cargar no se muestra nada');
  assert.equal((await cargar(ana, id, 'contrato_marco', PDF)).status, 404, 'el cliente no carga');
  assert.equal((await cargar(equipo, id, 'otro', PDF)).status, 400);
  assert.equal((await cargar(equipo, 'no-existe', 'contrato_marco', PDF)).status, 404);
  assert.equal((await cargar(equipo, id, 'contrato_marco', '<html>')).status, 400, 'solo PDF o Word, por su contenido');
  assert.equal((await cargar(equipo, id, 'contrato_marco', 'PK\x03\x04 word/document.xml vbaProject.bin')).status, 400, 'Word con macros no');
  assert.equal((await cargar(equipo, id, 'comunicacion_oferta', 'PK\x03\x04 word/document.xml')).status, 200);
  await equipo.borrar(`/interno/operaciones/${id}/documentos/comunicacion_oferta`);
  await cargar(equipo, id, 'orden_compra', PDF);
  const primero = (await cargar(equipo, id, 'contrato_marco', PDF)).cuerpo.id;
  assert.deepEqual(await vistos(), ['contrato_marco', 'orden_compra'], 'solo los cargados, en orden');
  const abre = async (n, x) => (await app.inject({ url: `/api/archivos/${x}`, headers: { cookie: n.cookie() } })).statusCode;
  assert.deepEqual([await abre(ana, primero), await abre(luis, primero), await abre(navegador(), primero)], [200, 404, 401]);
  const forma = async (n, x, q = '?ver=1') => (await app.inject({ url: `/api/archivos/${x}${q}`, headers: { cookie: n.cookie() } })).headers['content-disposition'].split(';')[0];
  assert.deepEqual([await forma(ana, primero), await forma(ana, primero, '')], ['inline', 'attachment'], 'se ve en el navegador solo si se pide');
  assert.equal(await abre(luis, `${primero}?ver=1`), 404);
  const segundo = (await cargar(equipo, id, 'contrato_marco', PDF)).cuerpo.id;
  assert.deepEqual([await abre(ana, primero), await abre(ana, segundo)], [404, 200], 'el reemplazado ya no se abre');
  assert.equal((await ana.borrar(`/interno/operaciones/${id}/documentos/contrato_marco`)).status, 404);
  assert.equal((await equipo.borrar(`/interno/operaciones/${id}/documentos/contrato_marco`)).status, 200);
  assert.deepEqual([await vistos(), await abre(ana, segundo)], [['orden_compra'], 404]);
  await equipo.borrar(`/interno/operaciones/${id}`);
  assert.equal(await vistos(), undefined);
});

test('pagos: los registra solo el equipo y deciden lo que ve el cliente', async () => {
  const ana = await demo('ana'); const equipo = await demo('equipo');
  const individual = (await ana.get('/plataforma')).cuerpo.cuentas.find((c) => c.inicial);
  const datos = { instrumento: 'papeles_comerciales', serie: 'Con pagos', fecha_emision: '2025-01-15', fecha_vencimiento: vencimientoDe('2025-01-15', '3'), periodicidad_pago: 'mensual', tasa_anual: 10, moneda: 'PEN', monto: 1000, estado: 'vigente' };
  const { cuerpo: { id } } = await equipo.post('/interno/operaciones', { cuenta_id: individual.id, datos });
  const vista = async () => { const o = (await ana.get('/plataforma')).cuerpo.inversiones.find((x) => x.id === id); assert.equal(o.pagos, undefined); return o.cronograma.filas.map((x) => x.situacion); };
  const pagar = (n, cupones, fecha) => n.post(`/interno/operaciones/${id}/pagos`, { cupones, fecha });
  assert.deepEqual(await vista(), ['proximo', 'pendiente', 'pendiente'], 'vencido y sin registrar no se da por pagado');
  assert.equal((await pagar(ana, [1], '2025-02-25')).status, 404);
  for (const [cupones, fecha] of [[[], '2025-02-25'], [[9], '2025-02-25'], [['1'], '2025-02-25'], [[1, 1], '2025-02-25'], [[1], '2999-01-01'], [[1], '2024-01-01'], [[1], '2025-02-31'], [[1], ''], [[1], 5]]) assert.equal((await pagar(equipo, cupones, fecha)).status, 400, JSON.stringify([cupones, fecha]));
  assert.equal((await pagar(equipo, [1])).status, 200);
  assert.equal((await pagar(equipo, [2], '2025-04-10')).status, 200);
  assert.deepEqual(await vista(), ['pagado', 'pagado', 'proximo']);
  assert.equal((await equipo.put(`/interno/operaciones/${id}`, { datos: { ...datos, monto: 2000 } })).status, 409, 'no se mueve un cronograma con pagos');
  assert.equal((await equipo.put(`/interno/operaciones/${id}`, { datos: { ...datos, notas: 'x' } })).status, 200);
  assert.equal((await ana.borrar(`/interno/operaciones/${id}/pagos/2`)).status, 404);
  assert.equal((await equipo.borrar(`/interno/operaciones/${id}/pagos/2`)).status, 200);
  assert.equal((await equipo.borrar(`/interno/operaciones/${id}/pagos/2`)).status, 404);
  assert.deepEqual(await vista(), ['pagado', 'proximo', 'pendiente']);
  await equipo.borrar(`/interno/operaciones/${id}`);
});

test('una mancomunada tiene un solo cronograma, igual para todos sus titulares', async () => {
  const de = async (quien) => (await (await demo(quien)).get('/plataforma')).cuerpo.inversiones.find((o) => o.serie === 'Serie de ejemplo M').cronograma;
  const [a, l] = [await de('ana'), await de('luis')];
  assert.deepEqual([a.filas.length, a.cuponBruto, a.tasaIR], [24, 583.33, 0.05]);
  assert.deepEqual(a, l);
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
  assert.equal((await equipo.post('/interno/operaciones', { cuenta_id: nueva.id, datos: { instrumento: 'papeles_comerciales', fecha_emision: '2026-12-01', fecha_vencimiento: '2027-11-26', tasa_anual: 10, periodicidad_pago: 'mensual', moneda: 'PEN', monto: 10, estado: 'vigente' } })).status, 409, 'sin código no admite títulos');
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
  bd.correr("INSERT INTO prospectos (id, estado, datos, created_at) VALUES ('viejo-cliente', 'inversion_activa', x'00', ?)", viejo);
  const antes = bd.una('SELECT count(*) AS n FROM prospectos').n;
  app.servicios.mantenimiento.depurar();
  assert.equal(bd.una("SELECT 1 FROM usuarios WHERE id = 'viejo'"), undefined);
  assert.equal(bd.una('SELECT count(*) AS n FROM prospectos').n, antes - 1, 'los recientes y quienes ya son clientes se quedan');
  bd.correr("DELETE FROM prospectos WHERE id = 'viejo-cliente'");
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
  const aviso = await pedir('POST', '/api/keynua/aviso', {}, { type: 'ContractFinished' });
  assert.deepEqual([aviso.statusCode, aviso.body], [200, 'KEYNUA'], 'Keynua no tiene la clave de la muestra');
  assert.equal((await pedir('GET', '/api/keynua/aviso')).statusCode, 401);
  // Abierta a cualquiera no usa las llaves reales de Keynua; con clave, sí
  const conLlaves = (abierta) => leerConfig({ NODE_ENV: 'production', GF_DEMO: '1', GF_DEMO_ABIERTA: abierta, GF_CLAVE_MUESTRA: clave, GF_ORIGEN: 'https://muestra.ejemplo.pe', GF_CLAVE_DATOS: Buffer.alloc(32, 7).toString('base64'), GF_DATOS: carpeta, KEYNUA_API_KEY: 'k', KEYNUA_TOKEN: 't' }).keynua;
  assert.deepEqual([conLlaves('1').llave, conLlaves('1').token, conLlaves('0').llave, conLlaves('0').token], ['', '', 'k', 't']);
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

const PDF = Buffer.from('%PDF-1.7 prueba').toString('base64');
const TODOS = { ficha: PDF, contrato_marco: PDF, contrato_complementario: PDF, orden_compra: PDF };

test('firma simulada: solo en la demostración, junta o por separado, sin repetir y con su registro', async () => {
  const equipo = await demo('equipo'); const ana = await demo('ana');
  const { cuerpo: lista } = await equipo.get('/interno/fichas'); const id = lista.find((f) => f.email === 'invitado@globalfunding.pe').id;
  const poner = (e) => bd.correr('UPDATE fichas SET estado = ? WHERE id = ?', e, id); const estado = () => bd.una('SELECT estado FROM fichas WHERE id = ?', id).estado;
  const enviar = (documentos, n = equipo) => n.post(`/interno/fichas/${id}/firma`, { documentos });
  const firma = async () => (await equipo.get(`/interno/fichas/${id}`)).cuerpo.firma;
  assert.equal((await enviar(TODOS, ana)).status, 404, 'un cliente no ve la ruta');
  poner('enviada'); assert.equal((await enviar(TODOS)).status, 409, 'no está aprobada'); assert.equal((await enviar({ orden_compra: PDF })).status, 409);
  poner('aprobada');
  for (const malo of [undefined, null, {}, [], 'ficha', { comunicacion_oferta: PDF }, { ficha: PDF, __proto__x: PDF }, { ficha: PDF, constructor: PDF }]) assert.equal((await enviar(malo)).status, 400, JSON.stringify(malo));
  assert.equal((await enviar({ ficha: 'bm8gZXMgcGRm' })).status, 400, 'no es un PDF');
  assert.deepEqual([(await firma()).envios.length, estado()], [0, 'aprobada'], 'lo que no se envió no deja rastro ni gasta');

  // Por separado: el contrato suelto no cambia la ficha; lo que está en firma no se manda dos veces
  assert.equal((await enviar({ contrato_marco: null })).status, 200, 'sin archivo, usa uno de prueba'); assert.equal(estado(), 'aprobada');
  assert.match((await enviar(TODOS)).cuerpo.error, /Contrato Marco ya está en firma/);
  const dos = await Promise.all([enviar({ ficha: PDF, orden_compra: PDF }), enviar({ ficha: PDF, orden_compra: PDF })]);
  assert.deepEqual(dos.map((x) => x.status).sort(), [200, 409], 'dos clics a la vez hacen un solo envío');
  assert.equal(estado(), 'en_firma');
  let f = await firma();
  assert.deepEqual([f.modo, f.usados, f.envios.length, f.envios[0].enviado_por, f.envios[0].simulado], ['simulado', 2, 2, 'equipo@globalfunding.pe', true]);
  const [conFicha, marco] = [f.envios.find((e) => e.documentos.includes('ficha')), f.envios.find((e) => !e.documentos.includes('ficha'))];

  // Anular devuelve la ficha a aprobada y permite mandarla otra vez, pero sigue contando
  for (const n of [ana, navegador()]) { assert.ok([401, 404].includes((await n.borrar(`/interno/firmas/${marco.id}`)).status)); assert.ok([401, 404].includes((await n.post(`/interno/firmas/${marco.id}/simular`)).status)); assert.ok([401, 404].includes((await n.get('/interno/firmas')).status)); }
  assert.equal((await equipo.borrar(`/interno/firmas/${conFicha.id}`)).status, 200); assert.equal(estado(), 'aprobada');
  assert.equal((await equipo.borrar(`/interno/firmas/${conFicha.id}`)).status, 409); assert.equal((await equipo.post(`/interno/firmas/${conFicha.id}/simular`)).status, 409); assert.equal((await equipo.borrar('/interno/firmas/nada')).status, 404);
  const { cuerpo: nuevo } = await enviar({ ficha: PDF }); assert.equal((await firma()).usados, 3);

  assert.equal((await equipo.post(`/interno/firmas/${marco.id}/simular`)).status, 200); assert.equal(estado(), 'en_firma', 'el contrato no firma la ficha');
  assert.equal((await equipo.post(`/interno/firmas/${nuevo.id}/simular`)).status, 200); assert.equal(estado(), 'firmada');
  assert.equal((await equipo.post(`/interno/firmas/${nuevo.id}/simular`)).status, 409);
  f = await firma(); const { archivo } = f.envios.find((e) => e.id === nuevo.id);
  const pdf = await equipo.get(`/archivos/${archivo}`); assert.match(pdf.cuerpo, /^%PDF-/); assert.match(pdf.cuerpo, /PRUEBA/);
  assert.match(pdf.headers['content-disposition'], /PRUEBA_/);
  const duena = await demo('ana'); const suyos = (await duena.get('/ficha')).cuerpo.ficha.firmados;
  assert.deepEqual([suyos.length, suyos.every((x) => x.simulado)], [2, true]); assert.equal((await duena.get(`/archivos/${archivo}`)).status, 200); assert.equal((await (await demo('luis')).get(`/archivos/${archivo}`)).status, 404);

  // Con la ficha firmada se pueden mandar contratos, pero no la ficha
  assert.equal((await enviar({ ficha: PDF })).status, 409); assert.equal((await enviar({ orden_compra: PDF })).status, 200);
  // Lo vencido ya no bloquea y se puede anular
  bd.correr("UPDATE envios_firma SET created_at = '2026-01-01T00:00:00.000Z' WHERE estado = 'en_firma'"); const vieja = (await firma()).envios.find((e) => e.estado === 'vencido');
  assert.ok(vieja); assert.equal((await equipo.post(`/interno/firmas/${vieja.id}/simular`)).status, 409); assert.equal((await enviar({ orden_compra: PDF })).status, 200); assert.equal((await equipo.borrar(`/interno/firmas/${vieja.id}`)).status, 200);
  const pagina = (await equipo.get('/interno/firmas')).cuerpo; assert.deepEqual([pagina.envios.length, Boolean(pagina.envios[0].cliente), pagina.consumo.modo], [5, true, 'simulado']);
  for (const [accion, n] of [['enviada_a_firma', 5], ['envio_firma_anulado', 2], ['firma_simulada', 2]]) assert.equal(bd.una('SELECT count(*) AS n FROM bitacora WHERE accion = ? AND actor IS NOT NULL', accion).n, n, accion);
  poner('enviada');
});

test('envíos reales: respetan el tope del mes y lo dudoso queda apartado para no pagar dos veces', async (t) => {
  let responder = () => new Response('{"id":"c-1"}'); const pedidos = [];
  t.mock.method(globalThis, 'fetch', async (url, o) => { pedidos.push([o.method, url]); return responder(); });
  const otra = await crearApp({ ...base, carpeta: mkdtempSync(join(tmpdir(), 'gf-tope-')), limites: SIN_LIMITE, keynua: { url: 'https://keynua.prueba', llave: 'k', token: 't', plantilla: 'p', plantillaPasaporte: 'a', soloCorreos: ['ana@prueba.pe'], topeMes: 3 } });
  t.after(() => otra.close());
  const b = otra.servicios.bd; const equipo = navegador(otra); await equipo.post('/demo/entrar', { quien: 'equipo' });
  const { id } = b.una("SELECT f.id FROM fichas f JOIN usuarios u ON u.id = f.user_id WHERE u.email = 'invitado@globalfunding.pe'"); b.correr("UPDATE fichas SET estado = 'aprobada' WHERE id = ?", id);
  const enviar = (documentos) => equipo.post(`/interno/fichas/${id}/firma`, { documentos });
  const firma = async () => (await equipo.get(`/interno/fichas/${id}`)).cuerpo.firma;
  assert.match((await enviar(TODOS)).cuerpo.error, /modo de prueba/); assert.deepEqual([pedidos.length, (await firma()).usados], [0, 0]);
  const datos = (await equipo.get(`/interno/fichas/${id}`)).cuerpo.ficha.datos;
  b.correr('UPDATE fichas SET datos = ? WHERE id = ?', otra.servicios.cripto.cifrar({ ...datos, email: 'ana@prueba.pe' }, `ficha:${id}`), id);

  assert.equal((await enviar({ contrato_marco: null })).status, 400, 'de verdad no se rellena con documentos de prueba'); assert.equal(pedidos.length, 0);
  responder = () => new Response('{"code":"BAD"}', { status: 400 }); assert.equal((await enviar({ ficha: PDF })).status, 502);
  assert.deepEqual([(await firma()).usados, (await firma()).envios[0].estado], [0, 'rechazado'], 'lo rechazado no cuenta');
  for (const duda of [() => { throw new Error('corte'); }, () => new Response('{}', { status: 500 }), () => new Response('{}', { status: 200 })]) {
    b.correr("DELETE FROM envios_firma WHERE estado = 'sin_respuesta'"); responder = duda; assert.equal((await enviar({ ficha: PDF })).status, 502);
    assert.equal((await firma()).envios.find((e) => e.estado === 'sin_respuesta').documentos[0], 'ficha');
  }
  const antes = pedidos.length; assert.match((await enviar({ ficha: PDF })).cuerpo.error, /ya está en firma/); assert.equal(pedidos.length, antes);
  const duda = (await firma()).envios.find((e) => e.estado === 'sin_respuesta'); assert.equal((await equipo.borrar(`/interno/firmas/${duda.id}`)).status, 200); assert.equal(pedidos.length, antes, 'sin número de contrato no hay a quién avisar');

  responder = () => new Response('{"id":"c-1"}'); const { cuerpo: uno } = await enviar({ ficha: PDF }); assert.equal((await equipo.post(`/interno/firmas/${uno.id}/simular`)).status, 404, 'un envío real no se simula');
  responder = () => new Response('{}', { status: 409 }); assert.equal((await equipo.borrar(`/interno/firmas/${uno.id}`)).status, 502); assert.equal((await firma()).envios.find((e) => e.id === uno.id).estado, 'en_firma', 'si Keynua no lo anula, sigue en firma');
  responder = () => new Response('{}'); assert.equal((await equipo.borrar(`/interno/firmas/${uno.id}`)).status, 200); assert.deepEqual(pedidos.at(-1), ['DELETE', 'https://keynua.prueba/contracts/v1/c-1']);
  responder = () => new Response('{"id":"c-2"}'); assert.equal((await enviar({ ficha: PDF })).status, 200);
  const cuantos = pedidos.length; assert.match((await enviar({ orden_compra: PDF })).cuerpo.error, /tope de 3/); assert.equal(pedidos.length, cuantos, 'pasado el tope no se llama a Keynua');
  b.correr("UPDATE envios_firma SET created_at = '2026-01-01T00:00:00.000Z'"); assert.equal((await firma()).usados, 0, 'cada mes empieza de cero');
  assert.deepEqual([inicioDeMes(Date.parse('2027-01-01T04:59:00Z')), inicioDeMes(Date.parse('2027-01-01T05:00:00Z'))], ['2026-12-01T05:00:00.000Z', '2027-01-01T05:00:00.000Z']);
  // El sistema real, sin llaves, no simula nada
  assert.throws(() => leerConfig({ GF_DATOS: carpeta, KEYNUA_TOPE_MES: 'muchos' }), /KEYNUA_TOPE_MES/); assert.equal(base.keynua.topeMes, 20);
  const real = await crearApp({ ...base, demo: false, carpeta: mkdtempSync(join(tmpdir(), 'gf-real-')), limites: SIN_LIMITE }); t.after(() => real.close());
  assert.equal(real.servicios.firmas.consumo().modo, null); await assert.rejects(real.servicios.firmas.enviar({ documentos: TODOS }), /no está conectada/);
});

test('el envío a Keynua: qué manda y qué rechaza antes de mandarlo', async () => {
  const pdf = PDF; const documentos = [{ nombre: 'Ficha de registro', base64: pdf }, { nombre: 'Contrato Marco', base64: pdf }];

  const pedidos = []; const config = { keynua: { url: 'https://keynua.prueba', llave: 'k', token: 't', plantilla: 'p', plantillaPasaporte: 'abierta' } }; const registro = { error() {} };
  const ficha = { id: 'x', folio: 'GF01000001', nombre_completo: 'Pérez Ana', email: 'a@b.pe', datos: { celular: '+51 999888777', tipo_documento: 'DNI' } };
  const keynua = crearKeynua({ config, registro }, async (url, o) => { pedidos.push([url, o]); return new Response('{"id":"c-1"}', { status: 200 }); });
  assert.equal(await keynua.enviar({ ficha, documentos }), 'c-1');
  const [url, o] = pedidos[0]; const cuerpo = JSON.parse(o.body);
  assert.deepEqual([url, o.method, o.headers['x-api-key'], cuerpo.users[0].phone, cuerpo.reference], ['https://keynua.prueba/contracts/v1', 'PUT', 'k', '+51999888777', 'x']);
  assert.deepEqual([cuerpo.templateId, cuerpo.documents.map((d) => d.name), cuerpo.flags.reviewEachDocument], ['p', ['Ficha_de_registro_GF01000001.pdf', 'Contrato_Marco_GF01000001.pdf'], true]);
  await assert.rejects(keynua.enviar({ ficha, documentos: [documentos[0], { nombre: 'Orden de Compra' }] }), /Falta el PDF de Orden de Compra/);
  await assert.rejects(keynua.enviar({ ficha, documentos: [{ nombre: 'x', base64: 'bm8gZXMgcGRm' }] }), /PDF/);
  const pesado = Buffer.concat([Buffer.from('%PDF-'), Buffer.alloc(2.5 * 1024 * 1024)]).toString('base64');
  await assert.rejects(keynua.enviar({ ficha, documentos: [{ nombre: 'a', base64: pesado }, { nombre: 'b', base64: pesado }] }), /4.5 MB/);
  const con = (tipo_documento) => ({ ...ficha, datos: { ...ficha.datos, tipo_documento } });
  for (const t of ['PTP', 'OTRO', 'constructor']) await assert.rejects(keynua.enviar({ ficha: con(t), documentos }), /DNI, carné/);
  await assert.rejects(keynua.enviar({ ficha: con('PAS'), documentos }), /Migraciones/);
  assert.equal(pedidos.length, 1, 'lo rechazado no llega a Keynua');
  await keynua.enviar({ ficha: con('PAS'), documentos, permisoMigraciones: true });
  assert.equal(JSON.parse(pedidos[1][1].body).templateId, 'abierta');
  // La demostración solo envía a los correos de prueba; sin lista, a nadie
  const demoCon = (soloCorreos) => crearKeynua({ config: { keynua: { ...config.keynua, soloCorreos } }, registro }, async () => new Response('{"id":"c-2"}'));
  for (const l of [[], ['otro@b.pe']]) await assert.rejects(demoCon(l).enviar({ ficha, documentos }), /modo de prueba/);
  assert.equal(await demoCon(['a@b.pe']).enviar({ ficha: { ...ficha, email: 'A@b.pe' }, documentos }), 'c-2');
  assert.deepEqual([leerConfig({ GF_DATOS: carpeta }).keynua.soloCorreos, leerConfig({ GF_DATOS: carpeta, KEYNUA_CORREOS_PRUEBA: 'A@b.pe, c@d.pe' }).keynua.soloCorreos], [[], ['a@b.pe', 'c@d.pe']]);
  // El sistema real con llaves de prueba también queda limitado a la lista; con las de producción, no
  const real = (mas) => leerConfig({ NODE_ENV: 'production', GF_DEMO: '0', GF_ORIGEN: 'https://real.ejemplo.pe', GF_CLAVE_DATOS: Buffer.alloc(32, 7).toString('base64'), GF_DATOS: carpeta, GRAPH_TENANT: 'a', GRAPH_CLIENTE: 'b', GRAPH_SECRETO: 'c', GRAPH_REMITENTE: 'd@e.pe', KEYNUA_API_KEY: 'k', KEYNUA_TOKEN: 't', ...mas }).keynua;
  assert.deepEqual([real({}), real({ KEYNUA_URL: 'https://api.stg.keynua.com/', KEYNUA_CORREOS_PRUEBA: 'a@b.pe' }), real({ KEYNUA_URL: 'https://api.keynua.com/' })].map((k) => [k.prueba, k.soloCorreos]), [[true, []], [true, ['a@b.pe']], [false, null]]);
  await assert.rejects(crearKeynua({ config, registro }, async () => new Response('{}', { status: 403 })).enviar({ ficha, documentos }), /403/);
  await assert.rejects(crearKeynua({ config, registro }, async () => { throw new Error('red'); }).enviar({ ficha, documentos }), /no respondió/);
});

test('el aviso de firma solo vale si lo envía Keynua y su propio servidor confirma que se firmó', async (t) => {
  const llamadas = []; let estadoKeynua = 'working'; let responde = 200; let pdf = 'no es un pdf';
  t.mock.method(globalThis, 'fetch', async (url, o) => {
    if (url === 'https://archivos.prueba/f.pdf') { assert.equal(o.headers, undefined, 'las llaves no salen de Keynua'); return new Response(pdf); }
    llamadas.push([url, o.method, o.headers['x-api-key']]);
    return new Response(JSON.stringify({ id: 'c-9', status: estadoKeynua, items: [{ type: 'image' }, { type: 'pdf', value: { url: 'https://archivos.prueba/f.pdf' } }] }), { status: responde });
  });
  const otra = await crearApp({ ...base, carpeta: mkdtempSync(join(tmpdir(), 'gf-firma-')), limites: SIN_LIMITE, keynua: { url: 'https://keynua.prueba', llave: 'k', token: 't', plantilla: 'p', secretoAviso: 'secreto' } });
  t.after(() => otra.close());
  const b = otra.servicios.bd; const equipo = navegador(otra); await equipo.post('/demo/entrar', { quien: 'equipo' });
  const { id } = b.una('SELECT id FROM fichas LIMIT 1');
  b.correr("INSERT INTO envios_firma (id, ficha_id, documentos, estado, simulado, contrato, actor, created_at) VALUES ('e-9', ?, 'ficha,contrato_marco', 'en_firma', 0, 'c-9', (SELECT id FROM usuarios WHERE rol = 'interno' LIMIT 1), ?)", id, new Date().toISOString());
  const poner = (e) => { b.correr('UPDATE fichas SET estado = ? WHERE id = ?', e, id); b.correr("UPDATE envios_firma SET estado = 'en_firma', firmado_at = NULL WHERE id = 'e-9'"); };
  const estado = () => b.una('SELECT estado FROM fichas WHERE id = ?', id).estado;
  const avisar = async ({ secreto = 'secreto', ts = Date.now(), cabeceras = {}, tipo = 'ContractFinished', contrato = 'c-9' } = {}) => {
    const sig = createHash('sha256').update(`vale${ts}${secreto}`).digest('hex');
    const r = await otra.inject({ method: 'POST', url: '/api/keynua/aviso', payload: { type: tipo, payload: { id: contrato, status: 'done' } }, headers: { 'x-keynua-webhook-token': 'vale', 'x-keynua-webhook-ts': String(ts), 'x-keynua-webhook-sigv2': sig, ...cabeceras } });
    return [r.statusCode, r.body];
  };
  poner('en_firma'); estadoKeynua = 'done';
  for (const falso of [{ secreto: 'otro' }, { ts: Date.now() - 25 * 3_600_000 }, { cabeceras: { 'x-keynua-webhook-sigv2': '' } }, { cabeceras: { 'x-keynua-webhook-sigv2': 'ñ'.repeat(64) } }, { cabeceras: { 'x-keynua-webhook-ts': String(Date.now() + 5) } }, { tipo: 'ContractStarted' }, { contrato: 'c-ajeno' }, { contrato: { $ne: 1 } }]) {
    assert.deepEqual(await avisar(falso), [200, 'KEYNUA']);
  }
  assert.equal(llamadas.length, 0, 'un aviso falso ni siquiera consulta a Keynua'); assert.equal(estado(), 'en_firma');

  estadoKeynua = 'working'; await avisar();
  assert.equal(estado(), 'en_firma', 'el aviso dice que terminó, pero Keynua no lo confirma');
  responde = 500; assert.equal((await avisar())[0], 502); assert.equal(estado(), 'en_firma');
  responde = 200; estadoKeynua = 'done'; assert.deepEqual(await avisar(), [200, 'KEYNUA']);
  assert.equal(estado(), 'firmada'); assert.deepEqual(llamadas.at(-2), ['https://keynua.prueba/contracts/v1/c-9?limit=1&values=false', 'GET', 'k']);
  assert.equal(b.una("SELECT count(*) AS n FROM bitacora WHERE accion = 'firmada_en_keynua'").n, 1);
  await avisar(); assert.equal(b.una("SELECT count(*) AS n FROM bitacora WHERE accion = 'firmada_en_keynua'").n, 1, 'repetir el aviso no hace nada');

  poner('observada'); await avisar(); assert.equal(estado(), 'observada', 'solo cambia una ficha que está en firma');
  poner('en_firma'); await otra.servicios.firmas.revisar(); assert.equal(estado(), 'firmada', 'la revisión de cada hora recoge un aviso perdido');
  // La de cada minuto mira solo lo reciente
  const creado = b.una("SELECT created_at AS c FROM envios_firma WHERE contrato = 'c-9'").c;
  const fechar = (c) => b.correr("UPDATE envios_firma SET created_at = ? WHERE contrato = 'c-9'", c);
  poner('en_firma'); fechar(new Date(Date.now() - 2 * 86_400_000).toISOString()); await otra.servicios.firmas.revisar(1); assert.equal(estado(), 'en_firma');
  fechar(creado); await otra.servicios.firmas.revisar(1); assert.equal(estado(), 'firmada');

  // El PDF firmado: lo que no es PDF no se guarda y se reintenta; una vez guardado no se repite
  const firmado = () => b.una("SELECT archivo_id FROM envios_firma WHERE id = 'e-9'").archivo_id;
  assert.equal(firmado(), null);
  pdf = '%PDF-1.7 firmado'; await Promise.all([otra.servicios.firmas.revisar(), otra.servicios.firmas.revisar()]);
  assert.ok(firmado()); assert.equal(b.una("SELECT count(*) AS n FROM bitacora WHERE accion = 'pdf_firmado_guardado'").n, 1);
  assert.equal((await equipo.get(`/interno/fichas/${id}`)).cuerpo.ficha.firmados[0].archivo, firmado());
  assert.match((await equipo.get(`/archivos/${firmado()}`)).cuerpo, /%PDF-1.7 firmado/);
  const abren = [];
  for (const quien of ['ana', 'luis', 'francisco', 'rosa', 'jorge', 'carlos']) {
    const n = navegador(otra); await n.post('/demo/entrar', { quien });
    const suya = (await n.get('/ficha')).cuerpo.ficha?.id === id;
    if (suya) abren.push(quien);
    assert.equal((await n.get(`/archivos/${firmado()}`)).status, suya ? 200 : 404, `${quien}: solo lo abre su dueño`);
  }
  assert.equal(abren.length, 1);
  const pedidos = llamadas.length; await otra.servicios.firmas.revisar(); assert.equal(llamadas.length, pedidos);

  // Sin secreto cargado contesta, para poder registrar la dirección en Keynua, pero no cambia nada
  const apagada = await app.inject({ method: 'POST', url: '/api/keynua/aviso', payload: { type: 'ContractFinished', payload: { id: 'c-9' } } });
  assert.deepEqual([apagada.statusCode, apagada.body], [200, 'KEYNUA']);
  for (const url of ['/api/keynua/aviso?x=1', '/api/keynua/otra', '/api/acceso/salir']) assert.equal((await otra.inject({ method: 'POST', url, payload: {} })).statusCode, 403, 'lo demás sigue protegido');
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
  const etapa = (estado, motivo) => equipo.put('/interno/prospectos/pr-1/estado', { estado, motivo });
  const guardado = async () => (await equipo.get('/interno/prospectos')).cuerpo.find((x) => x.id === 'pr-1');
  assert.equal((await etapa('cita_agendada')).status, 400); assert.equal((await etapa('descartado')).status, 400, 'se descarta con motivo');
  assert.equal((await etapa('descartado', 'Monto menor al mínimo')).status, 200);
  assert.match((await equipo.get('/interno/prospectos/exportar')).cuerpo, /Descartado.*Monto menor al mínimo/);
  assert.equal((await etapa('en_decision')).status, 200);
  assert.deepEqual([(await guardado()).estado, (await guardado()).motivo, (await guardado()).notas], ['en_decision', null, 'Llamar el lunes']);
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
  await Promise.all([demo('francisco'), demo('equipo'), demo('carlos')]);
  const equipo = await demo('equipo');
  const { cuerpo: inicio } = await equipo.get('/interno/inicio');
  for (const [quien, estado, titulos] of [['francisco', 'firmada', 7], ['rosa', 'aprobada', 0], ['jorge', 'revision', 0], ['carlos', 'observada', 0]]) {
    const { cuerpo } = await (await demo(quien)).get('/plataforma');
    assert.deepEqual([cuerpo.ficha.email, cuerpo.ficha.estado, cuerpo.inversiones.length], [`${quien}@globalfunding.pe`, estado, titulos]);
    assert.equal(inicio.fichas.filter((f) => f.email === cuerpo.ficha.email).length, 1);
    assert.ok(!JSON.stringify(cuerpo).includes('Asesor de ejemplo'), 'no ve el uso interno');
  }
  assert.equal(inicio.prospectos.filter((p) => p.id.startsWith('ejemplo-')).length, 3);
  assert.equal((await (await demo('__proto__')).get('/ficha')).cuerpo.ficha.email, 'invitado@globalfunding.pe');
});

test('donde ya existía María, pasa a ser Francisco con los montos nuevos y sin duplicarse', async () => {
  const francisco = await demo('francisco'); const antes = (await francisco.get('/plataforma')).cuerpo;
  const { cripto } = app.servicios; const u = bd.una("SELECT id FROM usuarios WHERE email = 'francisco@globalfunding.pe'");
  for (const i of antes.inversiones) { // por debajo de lo que se promueve no queda ninguna
    assert.ok(i.monto >= (i.moneda === 'USD' ? 15000 : 50000), i.serie);
  }
  // Se deja la base como en la 1.40
  const f = bd.una('SELECT id, datos FROM fichas WHERE user_id = ?', u.id); const t = bd.una('SELECT id, persona FROM titulares WHERE user_id = ?', u.id);
  const maria = { nombres: 'María', email: 'maria@globalfunding.pe' };
  bd.correr('UPDATE usuarios SET email = ? WHERE id = ?', maria.email, u.id);
  bd.correr('UPDATE fichas SET datos = ? WHERE id = ?', cripto.cifrar({ ...cripto.descifrar(f.datos, `ficha:${f.id}`), ...maria }, `ficha:${f.id}`), f.id);
  bd.correr('UPDATE titulares SET persona = ? WHERE id = ?', cripto.cifrar({ ...cripto.descifrar(t.persona, `titular:${t.id}`), nombre: 'Torres Quispe María', email: maria.email }, `titular:${t.id}`), t.id);
  const viejos = { 'Serie de ejemplo B': 40000, 'Serie de ejemplo C': 20000, 'Serie de ejemplo F': 35000, 'Serie de ejemplo H': 10000 };
  for (const o of bd.todas('SELECT id, datos FROM operaciones')) {
    const d = cripto.descifrar(o.datos, `operacion:${o.id}`);
    if (viejos[d.serie]) bd.correr('UPDATE operaciones SET datos = ? WHERE id = ?', cripto.cifrar({ ...d, monto: viejos[d.serie] }, `operacion:${o.id}`), o.id);
  }
  const otra = await crearApp({ ...base, limites: SIN_LIMITE }); after(() => otra.close());
  const n = navegador(otra); await n.post('/demo/entrar', { quien: 'francisco' });
  const ahora = (await n.get('/plataforma')).cuerpo;
  assert.equal(ahora.ficha.id, antes.ficha.id); assert.doesNotMatch(JSON.stringify(ahora), /mar[ií]a/i);
  const montos = (x) => x.inversiones.map((i) => [i.serie, i.monto]).sort();
  assert.deepEqual(montos(ahora), montos(antes));
  assert.equal(bd.una("SELECT count(*) AS n FROM usuarios WHERE email LIKE 'maria@%'").n, 0);
});
