// Lista del panel: búsqueda, filtro por estado, orden por columna y páginas. Trabaja sobre los datos ya cargados.
import { $, $$, html, icono, pintar, sinTildes } from '../plataforma/ui.js';

// Al volver de un detalle, la lista conserva su búsqueda, filtro, orden y página. Solo en memoria: se pierde al cerrar la pestaña.
const memoria = new Map();
const MAX_PESTANAS = 8;

const comparar = (a, b) => {
  if (a == null || a === '') return b == null || b === '' ? 0 : 1; // sin dato, siempre al final
  if (b == null || b === '') return -1;
  return typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), 'es', { numeric: true, sensitivity: 'base' });
};
const vacioDe = (nombre, texto) => html`<div class="sin-datos">${icono(nombre)}<p>${texto}</p></div>`;

/**
 * columnas: [{ t: título, c: (fila) => celda, v: (fila) => valor para ordenar (opcional), clase }]
 * buscar: (fila) => texto donde se busca; filtro: { t: título, v: (fila) => clave, opciones: [[clave, texto, tono]] }
 * Hasta 8 opciones, el filtro se muestra como pestañas con su cantidad; si son más, como lista desplegable.
 * alPintar se llama cada vez que cambian las filas en pantalla, para conectar sus botones.
 */
export function tablaViva(caja, { columnas, datos, unidad, buscar, ayuda, filtro, filtroInicial, vacio, porPagina = 25, alPintar }) {
  if (!datos.length) { pintar(caja, html`<section class="lista">${vacioDe('inbox', vacio)}</section>`); return; }
  const sitio = location.hash;
  const previo = memoria.get(sitio) || {};
  let { orden = null, pagina = 0 } = previo;
  let elegido = previo.elegido ?? filtroInicial ?? '';
  const conPestanas = filtro && filtro.opciones.length <= MAX_PESTANAS;
  const cuantos = (v) => datos.filter((f) => filtro.v(f) === v).length;
  const pestanas = () => html`<button type="button" data-filtrar="" aria-pressed="${String(!elegido)}">Todos <b>${datos.length}</b></button>${filtro.opciones.map(([v, t, tono = 'neutro']) => { const n = cuantos(v); return n || v === elegido ? html`<button type="button" data-filtrar="${v}" data-tono="${tono}" aria-pressed="${String(v === elegido)}">${t} <b>${n}</b></button>` : ''; })}`;
  const opcionesFiltro = () => html`<option value="">Todos (${datos.length})</option>${filtro.opciones.map(([v, t, tono = 'neutro']) => { const n = cuantos(v); return n ? html`<option value="${v}" data-tono="${tono}">${t} (${n})</option>` : ''; })}`;
  pintar(caja, html`<section class="lista">
    ${conPestanas ? html`<div class="lista__pestanas" role="group" aria-label="Filtrar por ${filtro.t.toLowerCase()}"></div>` : ''}
    ${buscar || (filtro && !conPestanas) ? html`<div class="lista__barra">
      ${buscar ? html`<label class="lista__buscar"><span class="solo-lector">${ayuda}</span><input type="search" placeholder="${ayuda}" data-buscar></label>` : ''}
      ${filtro && !conPestanas ? html`<label class="lista__filtro"><span>${filtro.t}</span><select data-filtro>${opcionesFiltro()}</select></label>` : ''}</div>` : ''}
    <div data-filas></div><div class="lista__pie"><p role="status"></p><div class="lista__paginas" hidden>
      <button type="button" class="boton-icono" data-pagina="-1" aria-label="Página anterior">${icono('chevron-left')}</button><span></span><button type="button" class="boton-icono" data-pagina="1" aria-label="Página siguiente">${icono('chevron-right')}</button></div></div></section>`);
  const campoBuscar = $('[data-buscar]', caja); const campoFiltro = $('[data-filtro]', caja);
  const cuerpo = $('[data-filas]', caja); const estado = $('.lista__pie [role=status]', caja); const paginas = $('.lista__paginas', caja);

  const barra = $('.lista__pestanas', caja);
  function pintarPestanas() {
    if (!barra) return;
    pintar(barra, pestanas());
    $$('[data-filtrar]', barra).forEach((b) => { b.onclick = () => { elegido = b.dataset.filtrar; pagina = 0; pintarPestanas(); mostrar(); $(`[data-filtrar="${elegido}"]`, barra).focus(); }; });
  }
  if (campoBuscar && previo.texto) campoBuscar.value = previo.texto;
  if (campoFiltro) campoFiltro.value = elegido;

  function mostrar() {
    const q = sinTildes(campoBuscar?.value.trim() || ''); const f = elegido;
    const l = datos.filter((x) => (!q || sinTildes(buscar(x)).includes(q)) && (!f || filtro.v(x) === f));
    if (orden) { const { v } = columnas[orden.col]; l.sort((a, b) => { const [x, y] = [v(a), v(b)]; const falta = [x, y].some((z) => z == null || z === ''); return comparar(x, y) * (orden.baja && !falta ? -1 : 1); }); }
    const total = Math.ceil(l.length / porPagina) || 1;
    pagina = Math.min(pagina, total - 1);
    memoria.set(sitio, { texto: campoBuscar?.value || '', elegido, orden, pagina });
    const desde = pagina * porPagina; const vista = l.slice(desde, desde + porPagina);
    const cabecera = (c, i) => {
      if (!c.v) return html`<th scope="col" class="${c.clase}">${c.t}</th>`;
      const activa = orden?.col === i;
      return html`<th scope="col" class="${c.clase}" aria-sort="${activa ? (orden.baja ? 'descending' : 'ascending') : 'none'}"><button type="button" class="ordenar" data-col="${i}">${c.t}${icono(activa ? (orden.baja ? 'chevron-down' : 'chevron-up') : 'chevrons-up-down')}</button></th>`;
    };
    pintar(cuerpo, l.length ? html`<table class="tabla tabla--apilable tabla--lista"><thead><tr>${columnas.map(cabecera)}</tr></thead><tbody>${vista.map((x) => html`<tr>${columnas.map((c) => html`<td data-t="${c.t}" class="${c.clase}">${c.c(x)}</td>`)}</tr>`)}</tbody></table>`
      : vacioDe('search-x', 'Nada coincide con tu búsqueda. Prueba con otro dato o quita el filtro.'));
    const [uno, varios] = unidad;
    estado.textContent = l.length === 0 ? '' : total > 1 ? `${desde + 1} a ${desde + vista.length} de ${l.length} ${varios}` : `${l.length} ${l.length === 1 ? uno : varios}`;
    paginas.hidden = total < 2;
    $('span', paginas).textContent = `${pagina + 1} / ${total}`;
    $$('[data-pagina]', paginas).forEach((b) => { b.disabled = b.dataset.pagina < 0 ? pagina === 0 : pagina >= total - 1; });
    $$('[data-col]', cuerpo).forEach((b) => {
      b.onclick = () => {
        const col = Number(b.dataset.col);
        orden = { col, baja: orden?.col === col ? !orden.baja : false }; pagina = 0;
        mostrar();
        $(`[data-col="${col}"]`, cuerpo).focus();
      };
    });
    alPintar?.(() => { pintarPestanas(); if (campoFiltro) { const v = campoFiltro.value; pintar(campoFiltro, opcionesFiltro()); campoFiltro.value = v; } });
  }
  if (campoBuscar) campoBuscar.oninput = () => { pagina = 0; mostrar(); };
  if (campoFiltro) campoFiltro.onchange = () => { elegido = campoFiltro.value; pagina = 0; mostrar(); };
  $$('[data-pagina]', paginas).forEach((b) => { b.onclick = () => { pagina += Number(b.dataset.pagina); mostrar(); caja.scrollIntoView({ block: 'start' }); }; });
  pintarPestanas();
  mostrar();
}
