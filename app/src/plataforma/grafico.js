// Columnas con las distribuciones recibidas. Una sola serie y un solo color; el detalle sale al pasar el cursor o con el teclado.
// Las alturas se ponen desde el código porque la política de seguridad no admite estilos dentro del HTML.
import { $, $$, dinero, fecha, html, pintar } from './ui.js';

/** puntos: [{ fecha, total, partes: [{ nombre, monto }] }], en orden de fecha. */
export function columnas(caja, puntos, moneda) {
  const mayor = Math.max(...puntos.map((p) => p.total));
  // Con pocas columnas se rotulan todas; con muchas, solo la mayor y la última
  const rotular = (p, i) => puntos.length <= 4 || p.total === mayor || i === puntos.length - 1;
  pintar(caja, html`<ul class="columnas">${puntos.map((p, i) => html`<li tabindex="0" aria-label="${fecha(p.fecha)}: ${dinero(p.total, moneda)}">
      <span class="columnas__zona" aria-hidden="true"><b>${rotular(p, i) ? dinero(p.total, moneda) : ''}</b><i data-alto="${p.total / mayor}"></i></span><span class="columnas__fecha" aria-hidden="true">${fecha(p.fecha).replace(/^\d+ /, '')}</span>
      <span class="columnas__detalle" aria-hidden="true"><strong>${dinero(p.total, moneda)}</strong><small>${fecha(p.fecha)}</small>${p.partes.length > 1 ? p.partes.map((x) => html`<small>${x.nombre}: ${dinero(x.monto, moneda)}</small>`) : html`<small>${p.partes[0].nombre}</small>`}</span></li>`)}</ul>`);
  $$('[data-alto]', caja).forEach((e) => { e.style.height = `${Math.max(2, e.dataset.alto * 130)}px`; });
  return $('.columnas', caja);
}
