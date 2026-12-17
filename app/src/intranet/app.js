// Intranet del equipo de Global Funding. Es una aplicación aparte: su código no llega al navegador de los clientes.
// Los permisos los decide el servidor; estas pantallas solo muestran lo que él entrega.
import { estado } from '../plataforma/estado.js';
import { LEGALES, iniciar } from '../plataforma/nucleo.js';
import '../estilos/intranet.css'; // después del común, para poder ajustarlo
import { html, marcoListo, usarMenuEquipo } from '../plataforma/ui.js';
import { vistaIngreso, vistaRecuperar } from '../plataforma/vistas/acceso.js';
import { vistaSeguridad } from '../plataforma/vistas/seguridad.js';
import { MENU_EQUIPO, refrescarPendientes } from './menu.js';
import { vistaEditarFicha, vistaExpediente } from './vistas/expediente.js';
import { vistaInicio } from './vistas/inicio.js';
import { vistaActualizaciones, vistaBitacora, vistaCuentas, vistaEquipo, vistaFichas, vistaProspectos, vistaReclamos, vistaSolicitudes } from './vistas/listas.js';
import { vistaOperaciones, vistaOperacionesCliente } from './vistas/operaciones.js';
import { vistaSimulador } from './vistas/simulador.js';

estado.intranet = true;
usarMenuEquipo(MENU_EQUIPO);
const PUBLICAS = { '/recuperar': vistaRecuperar, ...LEGALES };
const SECCIONES = {
  '': vistaInicio, fichas: vistaFichas, cuentas: vistaCuentas, actualizaciones: vistaActualizaciones, prospectos: vistaProspectos, reclamos: vistaReclamos,
  solicitudes: vistaSolicitudes, equipo: vistaEquipo, bitacora: vistaBitacora, simulador: vistaSimulador, nueva: () => vistaEditarFicha(null),
};
const ajena = () => marcoListo({
  titulo: 'Esta página es del equipo', parrafos: ['Iniciaste sesión con un usuario de cliente. Tus inversiones están en la plataforma del inversionista.'],
  acciones: html`<a class="boton" href="/plataforma/">Ir a mi plataforma</a><button type="button" class="boton boton--linea" data-salir>Cerrar sesión</button>`,
});

iniciar((ruta) => {
  if (Object.hasOwn(PUBLICAS, ruta)) return PUBLICAS[ruta];
  if (!estado.usuario) return vistaIngreso;
  if (estado.usuario.rol !== 'interno') return ajena;
  const [, raiz, seccion = '', detalle, extra] = ruta.split('/');
  const vista = () => {
    if (raiz === 'seguridad') return vistaSeguridad();
    if (raiz !== 'admin') return vistaInicio();
    if (seccion === 'operaciones') return detalle ? vistaOperacionesCliente(decodeURIComponent(detalle)) : vistaOperaciones();
    if (Object.hasOwn(SECCIONES, seccion)) return SECCIONES[seccion](detalle && decodeURIComponent(detalle));
    const id = encodeURIComponent(decodeURIComponent(seccion));
    return detalle === 'editar' ? vistaEditarFicha(id, extra) : vistaExpediente(id);
  };
  return async () => { await vista(); refrescarPendientes(); };
});
