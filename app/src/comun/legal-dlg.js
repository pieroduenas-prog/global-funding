import { DOCUMENTOS, htmlLegal } from '../../compartido/legal.js';

// Los textos legales son los mismos de la plataforma: una sola fuente para toda la web.
let dlg;
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-legal]');
  if (!a) return;
  e.preventDefault();
  if (!dlg) {
    dlg = document.createElement('dialog');
    dlg.className = 'legal-dlg';
    dlg.addEventListener('click', (ev) => { if (ev.target === dlg || ev.target.closest('[data-cerrar]')) dlg.close(); });
    document.body.append(dlg);
  }
  dlg.innerHTML = `<div class="legal-dlg__cuerpo" tabindex="0">${htmlLegal(DOCUMENTOS[a.dataset.legal], { modal: true })}</div>
    <div class="legal-dlg__pie"><button type="button" class="boton" data-cerrar>Cerrar</button></div>`;
  dlg.showModal();
});
document.querySelectorAll('[data-anio]').forEach((x) => { x.textContent = new Date().getFullYear(); });
