// Arma la aplicación: protecciones comunes a todas las rutas y registro de cada grupo de rutas.
import { existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import cookie from '@fastify/cookie';
import helmet from '@fastify/helmet';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import estaticos from '@fastify/static';
import Fastify from 'fastify';
import { crearAcceso } from './acceso.js';
import { abrirBd } from './bd.js';
import { crearBitacora } from './bitacora.js';
import { crearClientes } from './clientes.js';
import { crearCorreo } from './correo.js';
import { crearCripto, iguales, sha256 } from './cripto.js';
import { crearCuentas } from './cuentas.js';
import { crearEjemplo } from './ejemplo.js';
import { Falla } from './errores.js';
import { crearFirmas } from './firmas.js';
import { crearKeynua } from './keynua.js';
import { crearMantenimiento } from './mantenimiento.js';
import { crearOperaciones } from './operaciones.js';
import { crearSolicitudes } from './solicitudes.js';
import { rutasAcceso } from './rutas/acceso.js';
import { rutasCliente } from './rutas/cliente.js';
import { rutasInternas } from './rutas/internas.js';
import { RUTA_AVISO, rutasKeynua } from './rutas/keynua.js';
import { rutasPublicas } from './rutas/publicas.js';

const MB = 1024 * 1024;
const MENSAJES = { 413: 'El archivo o el formulario es demasiado grande.', 415: 'Formato no admitido.', 429: 'Hiciste demasiados intentos. Espera un minuto y vuelve a probar.' };

export async function crearApp(config) {
  const app = Fastify({
    logger: { level: config.produccion ? 'info' : 'error', redact: ['req.headers.cookie', 'req.headers.authorization'] },
    trustProxy: config.proxies || false,
    bodyLimit: MB / 4,
    requestTimeout: 30_000,
  });

  mkdirSync(config.carpeta, { recursive: true });
  const s = { config, bd: abrirBd(join(config.carpeta, 'plataforma.db')), cripto: crearCripto(config.clave) };
  s.correo = crearCorreo(config, app.log);
  s.bitacora = crearBitacora(s.bd, s.cripto);
  s.acceso = crearAcceso(s);
  s.cuentas = crearCuentas(s);
  s.clientes = crearClientes(s);
  s.operaciones = crearOperaciones(s);
  s.solicitudes = crearSolicitudes(s);
  s.keynua = crearKeynua({ config, registro: app.log });
  s.firmas = crearFirmas(s, app.log);
  s.mantenimiento = crearMantenimiento(s);
  app.decorate('servicios', s);

  await app.register(helmet, {
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'none'"], scriptSrc: ["'self'"], styleSrc: ["'self'"], imgSrc: ["'self'", 'data:'], fontSrc: ["'self'"], connectSrc: ["'self'"],
        formAction: ["'self'"], baseUri: ["'none'"], frameAncestors: ["'none'"], ...(config.produccion ? { upgradeInsecureRequests: [] } : {}),
      },
    },
    strictTransportSecurity: config.produccion ? { maxAge: 31_536_000, includeSubDomains: true } : false,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  });
  await app.register(cookie);
  await app.register(multipart, { limits: { fileSize: 5 * MB, files: 1, fields: 0 } });
  await app.register(rateLimit, { max: config.limites.general, timeWindow: 60_000 });

  // El prefijo __Host- impide que otro subdominio escriba la cookie; exige HTTPS, así que solo se usa en producción.
  const COOKIE = config.produccion ? '__Host-gf' : 'gf';
  const opciones = { path: '/', httpOnly: true, sameSite: 'strict', secure: config.produccion };
  app.decorateReply('abrirCookie', function abrir(token) { return this.setCookie(COOKIE, token, opciones); });
  app.decorateReply('cerrarCookie', function cerrar() { return this.clearCookie(COOKIE, opciones); });
  app.decorateRequest('sesion', null);

  app.addHook('onRequest', async (req, reply) => {
    if (config.ocultaABuscadores) reply.header('X-Robots-Tag', 'noindex, nofollow');
    const avisoDeFirma = req.method === 'POST' && req.url === RUTA_AVISO; // no viene de nuestra página ni usa sesión: lleva la firma de Keynua
    if (config.claveMuestra && req.url !== '/api/salud' && !avisoDeFirma) {
      const [, dada = ''] = /^Basic ([A-Za-z0-9+/=]+)$/.exec(req.headers.authorization || '') || [];
      const clave = Buffer.from(dada, 'base64').toString().split(':').slice(1).join(':');
      if (!iguales(sha256(clave), sha256(config.claveMuestra))) {
        reply.header('WWW-Authenticate', 'Basic realm="Global Funding, version de prueba", charset="UTF-8"');
        throw new Falla(401, 'Esta versión de prueba necesita una clave.');
      }
    }
    reply.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
    if (!req.url.startsWith('/api/')) return;
    reply.header('Cache-Control', 'no-store');
    if (avisoDeFirma) return;
    // Contra CSRF: además de la cookie SameSite, todo cambio debe venir de nuestra propia página.
    if (req.method !== 'GET' && req.method !== 'HEAD' && (req.headers.origin !== config.origen || req.headers['x-gf'] !== '1')) {
      throw new Falla(403, 'La solicitud no viene de nuestra página.');
    }
    req.sesion = s.acceso.buscarSesion(req.cookies[COOKIE]);
  });

  app.setErrorHandler((e, req, reply) => {
    if (e instanceof Falla) return reply.code(e.status).send({ error: e.message, ...e.extra });
    const status = e.statusCode >= 400 && e.statusCode < 500 ? e.statusCode : 500;
    if (status === 500) req.log.error({ causa: e.message, pila: e.stack }, 'Error no previsto');
    return reply.code(status).send({ error: MENSAJES[status] || (status === 500 ? 'Tuvimos un problema. Inténtalo de nuevo en unos minutos.' : 'La solicitud no es válida.') });
  });
  app.setNotFoundHandler((req, reply) => reply.code(404).send({ error: 'No encontramos lo que buscas.' }));

  app.get('/api/salud', async () => ({ ok: true }));
  await app.register(rutasPublicas, { prefix: '/api' });
  await app.register(rutasAcceso, { prefix: '/api/acceso' });
  await app.register(rutasCliente, { prefix: '/api' });
  await app.register(rutasInternas, { prefix: '/api/interno' });
  await app.register(rutasKeynua);
  if (config.demo) {
    const ejemplo = crearEjemplo(s);
    app.post('/api/demo/entrar', async (req, reply) => {
      reply.abrirCookie(await ejemplo.entrar(req.body?.quien, { ip: req.ip, agente: req.headers['user-agent'] }));
      return { ok: true };
    });
  }

  const dist = resolve(config.web || 'dist');
  if (config.servirWeb && existsSync(dist)) {
    // Las páginas se revalidan siempre: si el navegador las guardara, tras publicar se seguiría viendo la versión anterior.
    await app.register(estaticos, { root: dist, maxAge: '1h', redirect: true, setHeaders: (reply, ruta) => { if (ruta.endsWith('.html')) reply.header('Cache-Control', 'no-cache'); } });
  }

  const limpieza = setInterval(() => s.acceso.limpiar(), 600_000);
  limpieza.unref();
  // El aviso de Keynua puede tardar o perderse: lo enviado en el último día se consulta cada minuto, sin encimar revisiones
  let revisando = false;
  const revisionReciente = setInterval(async () => {
    if (revisando) return;
    revisando = true;
    try { await s.firmas.revisar(1); } catch (e) { app.log.error({ causa: e.message }, 'Falló la revisión de firmas'); } finally { revisando = false; }
  }, 60_000);
  const revisionFirmas = setInterval(() => s.firmas.revisar().catch((e) => app.log.error({ causa: e.message }, 'Falló la revisión de firmas')), 3_600_000);
  revisionFirmas.unref(); revisionReciente.unref();
  const diario = async () => {
    try { s.mantenimiento.depurar(); await s.mantenimiento.respaldar(); } catch (e) { app.log.error({ causa: e.message }, 'Falló el mantenimiento diario'); }
  };
  const mantenimiento = setInterval(diario, 86_400_000);
  mantenimiento.unref();
  if (config.produccion) app.addHook('onReady', diario);
  app.addHook('onClose', async () => { clearInterval(limpieza); clearInterval(mantenimiento); clearInterval(revisionFirmas); clearInterval(revisionReciente); s.bd.cerrar(); });
  return app;
}
