// Plataforma del inversionista: registro, ficha e inversiones. El equipo entra por /intranet/.
import { estado } from './estado.js';
import { LEGALES, iniciar } from './nucleo.js';
import { vistaCrearUsuario, vistaIngreso, vistaRecuperar } from './vistas/acceso.js';
import { vistaCuenta, vistaInversion, vistaMisDatos, vistaResumen, vistaTitularidad } from './vistas/cliente.js';
import { vistaActualizar, vistaModificarMancomunada, vistaNuevaMancomunada, vistaRegistro } from './vistas/formularios.js';
import { vistaSeguridad } from './vistas/seguridad.js';

const PUBLICAS = { '/ingresar': vistaIngreso, '/registrate': vistaCrearUsuario, '/crear-cuenta': vistaCrearUsuario, '/recuperar': vistaRecuperar, ...LEGALES };
const SOLO_VISITANTES = [vistaIngreso, vistaCrearUsuario];
// Las partes que empiezan con ":" se pasan a la vista
const CLIENTE = [
  ['/', vistaResumen], ['/inversiones/:codigo', vistaInversion], ['/titularidad', vistaTitularidad], ['/titularidad/:id/modificar', vistaModificarMancomunada], ['/titularidad/:id', vistaCuenta],
  ['/cuentas/nueva', vistaNuevaMancomunada], ['/mis-datos', vistaMisDatos], ['/mis-datos/editar', vistaActualizar], ['/registro', vistaRegistro], ['/seguridad', vistaSeguridad],
];
function buscar(ruta) {
  const partes = ruta.split('/');
  for (const [patron, vista] of CLIENTE) {
    const p = patron.split('/');
    if (p.length === partes.length && p.every((x, i) => x.startsWith(':') || x === partes[i])) return () => vista(...partes.filter((_, i) => p[i].startsWith(':')).map(decodeURIComponent));
  }
  return null;
}
const aLaIntranet = (hash) => () => location.replace(`/intranet/${hash}`);

iniciar((ruta) => {
  if (ruta.startsWith('/admin')) return aLaIntranet(location.hash); // enlaces guardados del panel anterior
  const publica = Object.hasOwn(PUBLICAS, ruta) && PUBLICAS[ruta];
  if (publica && !(estado.usuario && SOLO_VISITANTES.includes(publica))) return publica;
  if (!estado.usuario) return vistaIngreso;
  if (estado.usuario.rol === 'interno') return aLaIntranet('#/admin');
  return buscar(ruta) || vistaResumen;
});
