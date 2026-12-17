// Aviso legal que el visitante acepta al entrar. El texto es el mismo del pie de página: vive en un solo lugar.
import { VERSION_LEGAL } from '../../compartido/legal.js';

const CLAVE = 'aviso_legal';
const leer = () => { try { return localStorage.getItem(CLAVE); } catch { return null; } };

function mostrar() {
  const dlg = document.createElement('dialog');
  dlg.className = 'modal modal--aviso';
  dlg.setAttribute('aria-labelledby', 'aviso-legal-titulo');
  const parrafos = [...document.querySelectorAll('.footer__legal > p')].slice(0, 2).map((p) => p.outerHTML).join('');
  dlg.innerHTML = `<div class="modal__head"><h2 id="aviso-legal-titulo">Aviso legal</h2></div><div class="modal__body legal" tabindex="0">${parrafos}</div>
    <div class="modal__foot"><button type="button" class="btn btn--primary">He leído y acepto</button></div>`;
  dlg.addEventListener('cancel', (e) => e.preventDefault()); // Escape no equivale a aceptar
  dlg.querySelector('button').addEventListener('click', () => {
    try { localStorage.setItem(CLAVE, VERSION_LEGAL); } catch { /* sin almacenamiento: se mostrará en la próxima visita */ }
    dlg.close();
    dlg.remove();
  });
  document.body.append(dlg);
  dlg.showModal();
}
// Se vuelve a mostrar cuando cambia el texto legal. Espera a que termine la pantalla de carga.
if (leer() !== VERSION_LEGAL) {
  const listo = () => !document.body.classList.contains('is-loading');
  if (listo()) mostrar();
  else { const o = new MutationObserver(() => { if (listo()) { o.disconnect(); mostrar(); } }); o.observe(document.body, { attributes: true, attributeFilter: ['class'] }); }
}
