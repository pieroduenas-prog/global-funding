// Lo común a las dos aplicaciones, plataforma del cliente e intranet del equipo: sesión, navegación y errores.
import '../estilos/plataforma.css';
import { api } from '../comun/api.js';
import '../comun/aviso-prueba.js';
import '../comun/legal-dlg.js';
import { DOCUMENTOS, htmlLegal } from '../../compartido/legal.js';
import { estado } from './estado.js';
import { vigilarInactividad } from './inactividad.js';
import { aviso, crudo, html, marcoListo, marcoSimple } from './ui.js';
import { vistaIngreso } from './vistas/acceso.js';

const legal = (clave) => () => marcoSimple(html`<div class="legal-pagina">${crudo(htmlLegal(DOCUMENTOS[clave]))}</div>`, { titulo: DOCUMENTOS[clave].titulo });
export const LEGALES = { '/terminos': legal('terminos'), '/privacidad': legal('privacidad'), '/declaracion': legal('declaracion') };

/** elegirVista(ruta) devuelve la función que pinta esa ruta según la sesión. */
export function iniciar(elegirVista) {
  async function mostrar() {
    document.querySelector('dialog[open]')?.close();
    const ruta = location.hash.replace(/^#/, '') || '/';
    if (!ruta.startsWith('/')) return; // ancla dentro de la página
    try { await elegirVista(ruta)(); } catch (e) {
      if (e.status === 401) return; // ya lo atiende "sesion-terminada"
      console.error(e);
      marcoListo({ titulo: 'No pudimos abrir esta página', parrafos: [e.status === undefined ? 'Ocurrió un problema inesperado.' : e.message], acciones: html`<button type="button" class="boton" data-reintentar>Volver a intentar</button>` });
      document.querySelector('[data-reintentar]').onclick = async () => { await leerSesion().catch(() => {}); mostrar(); };
    }
  }
  async function leerSesion() { Object.assign(estado, await api.get('/acceso/sesion')); }

  async function salir(mensaje) {
    try { await api.post('/acceso/salir'); } catch { /* la sesión ya no existía */ }
    estado.usuario = null;
    history.replaceState(null, '', '#/ingresar');
    await mostrar();
    if (mensaje) aviso(mensaje, 'error');
  }

  window.addEventListener('hashchange', mostrar);
  window.addEventListener('sesion-iniciada', async () => { await leerSesion(); mostrar(); });
  window.addEventListener('sesion-terminada', () => {
    if (!estado.usuario) return;
    estado.usuario = null;
    vistaIngreso();
    aviso('Tu sesión terminó. Vuelve a ingresar.', 'error');
  });
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-salir]')) salir();
    if (e.target.closest('[data-saltar]')) { e.preventDefault(); document.querySelector('main h1')?.focus(); }
  });
  vigilarInactividad({ activo: () => Boolean(estado.usuario), alVencer: () => salir('Cerramos tu sesión por inactividad.') });

  // La versión anterior guardaba datos personales en el navegador: se borran si quedaron.
  try { Object.keys(localStorage).filter((k) => k.startsWith('gf_')).forEach((k) => localStorage.removeItem(k)); } catch { /* sin almacenamiento */ }

  leerSesion().then(mostrar, () => marcoListo({
    titulo: 'No pudimos conectarnos', parrafos: ['Revisa tu conexión a internet y vuelve a intentarlo en unos minutos.'], acciones: html`<a class="boton" href="${location.pathname}">Volver a intentar</a>`,
  }));
}
