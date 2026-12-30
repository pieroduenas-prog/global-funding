// Configuración del servidor. Todo lo sensible llega por variables de entorno (ver .env.example); nada se guarda en el código.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { join, resolve } from 'node:path';

const MINUTO = 60_000;

export function leerConfig(env = process.env) {
  const produccion = env.NODE_ENV === 'production';
  const carpeta = resolve(env.GF_DATOS || 'datos');
  const problemas = [];
  const exigir = (nombre) => { if (!env[nombre]) problemas.push(`Falta ${nombre}`); };

  let clave = env.GF_CLAVE_DATOS;
  if (!clave && produccion) problemas.push('Falta GF_CLAVE_DATOS (32 bytes en base64)');
  if (!clave && !produccion) clave = claveLocal(carpeta);
  if (clave && Buffer.from(clave, 'base64').length !== 32) problemas.push('GF_CLAVE_DATOS debe tener 32 bytes en base64');

  const demo = env.GF_DEMO ? env.GF_DEMO === '1' : !produccion;
  // Versión de muestra publicada: el modo demostración enseña los códigos en pantalla, así que toda la página exige una clave.
  // GF_DEMO_ABIERTA=1 la publica sin clave: cualquiera entra, también a la intranet. Solo para datos ficticios.
  const claveMuestra = env.GF_CLAVE_MUESTRA || '';
  const abierta = env.GF_DEMO_ABIERTA === '1';
  // Con la demostración abierta cualquiera entra a la intranet: ahí no se usan las llaves reales de Keynua
  const llaveKeynua = (nombre) => (demo && produccion && abierta ? '' : env[nombre] || '');
  if (abierta && !demo) problemas.push('GF_DEMO_ABIERTA solo vale en modo demostración: quítala del sistema real');
  if (demo && produccion && !abierta && claveMuestra.length < 16) problemas.push('GF_DEMO en un servidor publicado exige GF_CLAVE_MUESTRA, de 16 caracteres o más');

  // Sin KEYNUA_URL se usa su ambiente de pruebas. Todo lo que no sea la dirección de producción cuenta como prueba.
  const urlKeynua = (env.KEYNUA_URL || 'https://api.stg.keynua.com').replace(/\/$/, '');
  const keynuaDePrueba = urlKeynua !== 'https://api.keynua.com';

  // Cuántos envíos a firma se permiten por mes: cada uno descuenta saldo de Keynua
  const topeMes = Number(env.KEYNUA_TOPE_MES || 20);
  if (!Number.isInteger(topeMes) || topeMes < 0) problemas.push('KEYNUA_TOPE_MES debe ser un número entero');

  if (produccion) {
    exigir('GF_ORIGEN');
    if (!demo) ['GRAPH_TENANT', 'GRAPH_CLIENTE', 'GRAPH_SECRETO', 'GRAPH_REMITENTE'].forEach(exigir);
    if (env.GF_ORIGEN && !env.GF_ORIGEN.startsWith('https://')) problemas.push('GF_ORIGEN debe empezar con https://');
  }
  if (problemas.length) throw new Error(`Configuración incompleta:\n- ${problemas.join('\n- ')}`);

  return Object.freeze({
    produccion, demo, carpeta,
    claveMuestra: demo && produccion && !abierta ? claveMuestra : null,
    ocultaABuscadores: demo && produccion,
    // En desarrollo la web la entrega Vite; con GF_WEB=1 se puede probar la versión compilada en la PC
    servirWeb: produccion || env.GF_WEB === '1',
    origen: env.GF_ORIGEN || 'http://localhost:5180',
    clave: Buffer.from(clave, 'base64'),
    puerto: Number(env.GF_PUERTO || 5181),
    host: env.GF_HOST || (produccion ? '0.0.0.0' : '127.0.0.1'),
    // Cuántos proxies hay delante (Traefik = 1). Sin esto, cualquiera podría falsear su IP con X-Forwarded-For.
    proxies: Number(env.GF_PROXIES || 0),
    // Sin llaves, la firma se marca a mano; en la demostración, además, se puede simular. Por defecto apunta al ambiente de pruebas de Keynua.
    keynua: { url: urlKeynua, prueba: keynuaDePrueba, llave: llaveKeynua('KEYNUA_API_KEY'), token: llaveKeynua('KEYNUA_TOKEN'), plantilla: env.KEYNUA_PLANTILLA || 'keynua-peru-dni-ce-default', plantillaPasaporte: env.KEYNUA_PLANTILLA_PASAPORTE || 'keynua-open-default', secretoAviso: env.KEYNUA_SECRETO_AVISO || '', topeMes,
      // La demostración, con clientes inventados, y cualquier sistema con llaves de prueba solo envían a estos correos (separados por comas)
      soloCorreos: demo || keynuaDePrueba ? (env.KEYNUA_CORREOS_PRUEBA || '').toLowerCase().split(/[\s,]+/).filter(Boolean) : null },
    graph: { tenant: env.GRAPH_TENANT, cliente: env.GRAPH_CLIENTE, secreto: env.GRAPH_SECRETO, remitente: env.GRAPH_REMITENTE },
    sesion: { inactividad: 15 * MINUTO, maxima: 8 * 60 * MINUTO, pendiente: 10 * MINUTO },
    codigo: { vigencia: 10 * MINUTO, intentos: 5, maximoPorHora: 8 },
    bloqueo: { intentos: 5, duracion: 15 * MINUTO },
    confirmacion: 5 * MINUTO,
    // Días que se conserva lo que no llegó a ser cliente, y cuántos respaldos diarios se guardan
    conservacion: { sinConfirmar: 30, borradores: 180, prospectos: 365, respaldos: 14 },
    // Peticiones por minuto y por IP
    limites: { general: 300, acceso: 20, publico: 6 },
  });
}

// Solo en la PC de desarrollo: genera una clave la primera vez y la reutiliza.
function claveLocal(carpeta) {
  const ruta = join(carpeta, 'clave-local.key');
  if (existsSync(ruta)) return readFileSync(ruta, 'utf8').trim();
  mkdirSync(carpeta, { recursive: true });
  const nueva = randomBytes(32).toString('base64');
  writeFileSync(ruta, nueva, { mode: 0o600 });
  return nueva;
}
