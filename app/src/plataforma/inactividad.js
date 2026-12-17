// Cierra la sesión si nadie usa la página. El servidor la vence a los 15 minutos; aquí se avisa antes para no perder el trabajo.
import { api } from '../comun/api.js';
import { $, html, pintar } from './ui.js';

const MINUTO = 60_000;
const AVISAR = 13 * MINUTO, CERRAR = 15 * MINUTO, RENOVAR = 4 * MINUTO;

export function vigilarInactividad({ activo, alVencer }) {
  let ultimo = Date.now(); let renovado = Date.now(); let dlg = null;
  const cerrar = () => { dlg?.remove(); dlg = null; };
  const usar = () => {
    if (dlg) return; // con el aviso abierto hay que responder
    ultimo = Date.now();
    // Quien solo lee o escribe no hace peticiones: se le avisa al servidor que sigue ahí
    if (activo() && ultimo - renovado > RENOVAR) { renovado = ultimo; api.get('/acceso/sesion').catch(() => {}); }
  };
  ['pointerdown', 'keydown', 'scroll'].forEach((e) => window.addEventListener(e, usar, { passive: true, capture: true }));

  setInterval(() => {
    const quieto = Date.now() - ultimo;
    if (!activo()) { cerrar(); ultimo = Date.now(); return; }
    if (quieto >= CERRAR) { cerrar(); alVencer(); return; }
    if (quieto >= AVISAR && !dlg) {
      dlg = document.createElement('dialog');
      dlg.className = 'dialogo';
      pintar(dlg, html`<h2>¿Sigues ahí?</h2><p>Por seguridad, cerraremos tu sesión en 2 minutos.</p><div class="dialogo__pie"><button type="button" class="boton">Seguir conectado</button></div>`);
      const seguir = () => { cerrar(); renovado = 0; usar(); };
      $('button', dlg).onclick = seguir;
      dlg.oncancel = seguir;
      document.body.append(dlg);
      dlg.showModal();
    }
  }, 10_000);
}
