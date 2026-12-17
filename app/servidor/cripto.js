// Cifrado de datos, huellas para buscar sin descifrar y contraseñas. Solo usa el módulo crypto de Node.
import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derivar = promisify(scrypt);
// Parámetros recomendados por OWASP para scrypt (128 MB por verificación).
const SCRYPT = { N: 2 ** 17, r: 8, p: 1, maxmem: 160 * 1024 * 1024 };

export function crearCripto(claveMaestra) {
  // Una clave distinta para cada uso, derivadas de la misma clave maestra.
  const sub = (uso) => Buffer.from(hkdfSync('sha256', claveMaestra, 'global-funding', uso, 32));
  const kDatos = sub('datos'), kHuella = sub('huella');

  // AES-256-GCM. `contexto` ata el texto cifrado a su fila: no se puede copiar a otro registro.
  const cifrarBytes = (bytes, contexto) => {
    const iv = randomBytes(12);
    const c = createCipheriv('aes-256-gcm', kDatos, iv).setAAD(Buffer.from(contexto));
    const cuerpo = Buffer.concat([c.update(bytes), c.final()]);
    return Buffer.concat([Buffer.from([1]), iv, c.getAuthTag(), cuerpo]);
  };
  const descifrarBytes = (blob, contexto) => {
    const b = Buffer.from(blob);
    if (b[0] !== 1) throw new Error('Versión de cifrado desconocida');
    const d = createDecipheriv('aes-256-gcm', kDatos, b.subarray(1, 13), { authTagLength: 16 }).setAAD(Buffer.from(contexto));
    d.setAuthTag(b.subarray(13, 29));
    return Buffer.concat([d.update(b.subarray(29)), d.final()]);
  };
  return {
    cifrarBytes,
    descifrarBytes,
    cifrar: (valor, contexto) => cifrarBytes(Buffer.from(JSON.stringify(valor)), contexto),
    descifrar: (blob, contexto) => JSON.parse(descifrarBytes(blob, contexto).toString()),
    // Huella con clave: permite comparar documentos o códigos sin guardarlos en claro.
    huella: (...partes) => createHmac('sha256', kHuella).update(JSON.stringify(partes)).digest('hex'),
  };
}

export const sha256 = (t) => createHash('sha256').update(t).digest('hex');
export const tokenNuevo = () => randomBytes(32).toString('base64url');
export const codigoNuevo = () => String(randomInt(0, 1_000_000)).padStart(6, '0');
export const iguales = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export async function protegerClave(clave) {
  const sal = randomBytes(16);
  const h = await derivar(clave.normalize('NFKC'), sal, 32, SCRYPT);
  return ['scrypt', SCRYPT.N, sal.toString('base64'), h.toString('base64')].join('$');
}
// Si el usuario no existe se calcula igual contra una clave ficticia, para que la demora no lo delate.
const FICTICIA = protegerClave(randomBytes(16).toString('hex'));
export async function verificarClave(clave, guardada) {
  const [, n, sal, h] = (guardada || await FICTICIA).split('$');
  const r = await derivar(clave.normalize('NFKC'), Buffer.from(sal, 'base64'), 32, { ...SCRYPT, N: Number(n) });
  return timingSafeEqual(r, Buffer.from(h, 'base64')) && Boolean(guardada);
}

const COMUNES = ['123456', 'password', 'contrasena', 'contraseña', 'qwerty', 'globalfunding', 'global', 'abcdef', '111111', 'iloveyou', 'admin'];
/** Devuelve el motivo por el que no se acepta la contraseña, o null. */
export function problemaClave(clave, email) {
  if (typeof clave !== 'string' || clave.length < 12) return 'Usa al menos 12 caracteres. Una frase corta es fácil de recordar.';
  if (clave.length > 128) return 'Usa como máximo 128 caracteres.';
  const c = clave.toLowerCase();
  if (new Set(c).size < 5) return 'Usa más caracteres distintos.';
  const usuario = String(email).split('@')[0].toLowerCase();
  if (usuario.length > 3 && c.includes(usuario)) return 'No incluyas tu correo en la contraseña.';
  // Una palabra común no aporta: se descuenta y lo que queda debe seguir siendo suficiente.
  if (COMUNES.reduce((t, x) => t.replaceAll(x, ''), c).length < 8) return 'Es una contraseña muy común. Elige otra.';
  return null;
}
