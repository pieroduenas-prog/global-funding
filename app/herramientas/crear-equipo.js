// Da acceso al panel interno:  node --no-warnings herramientas/crear-equipo.js persona@globalfunding.com.pe
// No se define una contraseña aquí: la persona la crea con "Olvidé mi contraseña", que confirma su correo con un código.
import { randomBytes, randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { abrirBd } from '../servidor/bd.js';
import { crearBitacora } from '../servidor/bitacora.js';
import { leerConfig } from '../servidor/config.js';
import { crearCripto, protegerClave } from '../servidor/cripto.js';
import { correoValido } from '../servidor/validacion.js';

const config = leerConfig();
const email = correoValido(process.argv[2]);
const bd = abrirBd(join(config.carpeta, 'plataforma.db'));
if (bd.una('SELECT 1 FROM usuarios WHERE email = ?', email)) {
  console.error('Ese correo ya tiene un usuario. Un cliente no puede ser también del equipo: usa otro correo.');
  process.exitCode = 1;
} else {
  const id = randomUUID(); const ahora = new Date().toISOString();
  bd.correr("INSERT INTO usuarios (id, email, clave, rol, confirmado_at, created_at) VALUES (?,?,?,'interno',?,?)", id, email, await protegerClave(randomBytes(32).toString('hex')), ahora, ahora);
  crearBitacora(bd, crearCripto(config.clave)).anotar({ accion: 'equipo_creado', objeto: id });
  console.log(`Listo. ${email} debe entrar a ${config.origen}/plataforma/#/recuperar y crear su contraseña.`);
}
bd.cerrar();
