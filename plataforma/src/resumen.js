// Vista de solo lectura de una ficha o de los datos de una inversión, sección por sección.
import { seccionesDe, visible } from './schema.js';
import { textoValor } from './cambios.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const vacio = (v) => v == null || v === '' || (Array.isArray(v) && !v.length);
const OMITIR = new Set(['note', 'info', 'hidden']);

function filaRepetida(c, f, d) {
  const items = c.campos.filter((sc) => !OMITIR.has(sc.type) && visible(sc, d, f))
    .map((sc) => [sc.label, textoValor(sc, f[sc.id], d)]).filter(([, t]) => t);
  return `<dl class="rs-item">${items.map(([l, t]) => `<div><dt>${esc(l)}</dt><dd>${esc(t)}</dd></div>`).join('')}</dl>`;
}

function campoHtml(c, d) {
  if (OMITIR.has(c.type) || !visible(c, d)) return '';
  const v = d[c.id];
  if (c.type === 'repeater') {
    if (vacio(v)) return '';
    return `<div class="rs-ancho"><dt>${esc(c.label)}</dt><dd class="rs-lista">${v.map((f) => filaRepetida(c, f, d)).join('')}</dd></div>`;
  }
  if (c.type === 'checkbox') {
    if (!v) return '';
    return `<div class="rs-ancho rs-check"><dd><span class="rs-ok">✓</span> ${esc(c.label)}</dd></div>`;
  }
  const t = textoValor(c, v, d);
  if (!t) return '';
  return `<div${c.w >= 12 && t.length > 60 ? ' class="rs-ancho"' : ''}><dt>${esc(c.label)}</dt><dd>${esc(t)}</dd></div>`;
}

// grupo: 'cliente' (ficha completa) o 'cuenta' (datos de una inversión mancomunada).
export function htmlResumen(d, { grupo = 'cliente', omitir = [] } = {}) {
  return seccionesDe(grupo)
    .filter((s) => !s.interno && !omitir.includes(s.id) && visible(s, d))
    .map((s) => {
      const filas = s.campos.map((c) => campoHtml(c, d)).join('');
      return filas ? `<section class="rs-seccion"><h3>${esc(s.titulo)}</h3><dl class="rs-grid">${filas}</dl></section>` : '';
    }).join('');
}
