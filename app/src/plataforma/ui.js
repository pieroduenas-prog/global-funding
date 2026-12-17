// Piezas comunes de la interfaz: plantillas seguras, marco de página, avisos y formatos.
import logoColor from './assets/logo-color.svg?raw';
import logoNegativo from './assets/logo-negativo.svg?raw';
import { estado } from './estado.js';
import { svg } from './iconos.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

// ---- Plantillas: html`...` escapa todo valor que no sea, a su vez, una plantilla. Así ningún dato se interpreta como código. ----
class Html { constructor(texto) { this.texto = texto; } toString() { return this.texto; } }
const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const valor = (v) => {
  if (v == null || v === false) return '';
  if (v instanceof Html) return v.texto;
  if (Array.isArray(v)) return v.map(valor).join('');
  return String(v).replace(/[&<>"']/g, (c) => ESCAPES[c]);
};
export const html = (partes, ...valores) => new Html(partes.reduce((t, p, i) => t + valor(valores[i - 1]) + p));
/** Solo para contenido propio (logotipos, textos legales), nunca para datos. */
export const crudo = (t) => new Html(t);
export const icono = (nombre) => crudo(svg(nombre));
export const pintar = (el, plantilla) => { if (!(plantilla instanceof Html)) throw new TypeError('Usa html`...`'); el.innerHTML = plantilla.texto; };

// ---- Formatos ----
const SIMBOLO = { PEN: 'S/', USD: 'US$' };
export const dinero = (n, m) => `${SIMBOLO[m]} ${Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
// "2026-12-10" es una fecha sin hora: se arma con sus partes para que la zona horaria no la mueva un día.
const aFecha = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(...v.split('-').map((x, i) => Number(x) - (i === 1))) : new Date(v));
export const fecha = (v) => aFecha(v).toLocaleDateString('es-PE', { day: 'numeric', month: 'short', year: 'numeric' });
export const fechaHora = (v) => aFecha(v).toLocaleString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
export const tasa = (v) => (v == null ? 'Sin definir' : `${Number(v).toLocaleString('en-US', { maximumFractionDigits: 4 })} %`);
export const sinTildes = (t) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
export const porcentaje = (v) => (v === '' || v == null ? '' : `${Number(v).toLocaleString('es-PE', { maximumFractionDigits: 2 })} %`);

// ---- Avisos ----
export function aviso(texto, tipo = 'ok') {
  let caja = $('#avisos');
  if (!caja) { caja = document.createElement('div'); caja.id = 'avisos'; caja.setAttribute('role', 'status'); document.body.append(caja); }
  const t = document.createElement('p');
  t.className = `aviso aviso--${tipo}`;
  t.textContent = texto;
  if (tipo === 'ok') document.querySelectorAll('.aviso--ok').forEach((x) => x.remove()); // el último reemplaza al anterior
  // Un diálogo abierto tapa el resto de la página: el aviso se muestra dentro de él
  ($('dialog[open]') || caja).append(t);
  setTimeout(() => t.remove(), tipo === 'error' ? 7000 : 4000);
}
/** Ejecuta la acción de un botón: lo bloquea mientras dura y muestra el error si falla. */
export async function alPulsar(boton, accion, ocupado) {
  const antes = boton.innerHTML; // incluye el icono; es contenido que ya pintó la página
  boton.disabled = true;
  if (ocupado) boton.textContent = ocupado;
  try { return await accion(); } catch (e) { aviso(e.message, 'error'); return undefined; } finally {
    if (boton.isConnected) { boton.disabled = false; if (ocupado) boton.innerHTML = antes; }
  }
}

/** Pregunta antes de una acción que no se puede deshacer. Devuelve true si se confirma. */
export function confirmar({ titulo, texto, boton }) {
  return new Promise((resolver) => {
    const dlg = document.createElement('dialog');
    dlg.className = 'dialogo';
    pintar(dlg, html`<h2>${titulo}</h2><p>${texto}</p><div class="dialogo__pie"><button type="button" class="boton boton--linea" data-cancelar>Cancelar</button><button type="button" class="boton boton--peligro" data-si>${boton}</button></div>`);
    const cerrar = (v) => { dlg.close(); dlg.remove(); resolver(v); };
    $('[data-cancelar]', dlg).onclick = () => cerrar(false);
    $('[data-si]', dlg).onclick = () => cerrar(true);
    dlg.oncancel = (e) => { e.preventDefault(); cerrar(false); };
    document.body.append(dlg);
    dlg.showModal();
  });
}

/** Primeras letras de un nombre, para el círculo que lo acompaña. */
export const iniciales = (nombre) => html`<span class="iniciales" aria-hidden="true">${String(nombre || '?').split(' ').slice(0, 2).map((x) => x[0]).join('').toUpperCase()}</span>`;
export const etiqueta = ([texto, tono]) => html`<span class="estado estado--${tono}">${texto}</span>`;
export const volver = (href, texto) => html`<a class="volver con-icono" href="${href}">${icono('arrow-left')}${texto}</a>`;

// ---- Marcos de página ----
const MENU_CLIENTE = [['/', 'Resumen', 'layout-dashboard'], ['/titularidad', 'Titularidad', 'users'], ['/mis-datos', 'Mis datos', 'user-round'], ['/seguridad', 'Seguridad', 'shield-check']];
let gruposEquipo = [];
/** La intranet entrega aquí su menú: [[grupo, [[ruta, texto, icono, bandeja]]]]. */
export const usarMenuEquipo = (grupos) => { gruposEquipo = grupos; };
const app = () => $('#app');
const enfocar = () => { window.scrollTo(0, 0); const h = $('main h1'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } };
const ponerTitulo = (t) => { document.title = `${t} | Global Funding`; };

/** Marco con menú: plataforma del cliente y panel del equipo. */
export function marco(contenido, { titulo, activo }) {
  const equipo = estado.usuario?.rol === 'interno';
  const enlace = ([r, t, i, bandeja]) => html`<a href="#${r}"${crudo(r === activo ? ' aria-current="page"' : '')}>${icono(i)}<span>${t}</span>${bandeja ? html`<b class="barra__cuenta" data-cuenta="${bandeja}" hidden></b>` : ''}</a>`;
  document.body.className = equipo ? 'con-menu con-menu--equipo' : 'con-menu';
  pintar(app(), html`
    <a class="saltar" href="#contenido" data-saltar>Ir al contenido</a>
    <header class="barra">
      <a class="barra__logo" href="${equipo ? '#/admin' : '#/'}" aria-label="Global Funding, inicio">${crudo(equipo ? logoNegativo : logoColor)}${equipo ? html`<span>Intranet</span>` : ''}</a>
      <nav class="barra__menu" aria-label="Principal">${equipo ? gruposEquipo.map(([grupo, enlaces]) => html`${grupo ? html`<p class="barra__grupo">${grupo}</p>` : ''}${enlaces.map(enlace)}`) : MENU_CLIENTE.map(enlace)}</nav>
      <div class="barra__usuario"><span title="${estado.usuario?.email}">${estado.usuario?.email}</span><button type="button" class="salir con-icono" data-salir>${icono('log-out')}Cerrar sesión</button></div>
    </header>
    <main id="contenido" class="pagina">${contenido}</main>`);
  ponerTitulo(titulo);
  $('.barra__menu [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  enfocar();
}

/** Marco sin menú: acceso, textos legales y confirmaciones. */
export function marcoSimple(contenido, { titulo, clase = '' }) {
  document.body.className = `simple ${clase}`;
  pintar(app(), html`
    <header class="cab"><div class="ancho cab__in">
      <a class="cab__logo" href="/" aria-label="Global Funding, ir a la web">${crudo(logoColor)}</a>
      <p class="cab__rotulo"><span class="rotulo">${estado.intranet ? 'Intranet Global Funding' : 'Plataforma del inversionista'}</span><small>${estado.intranet ? 'Panel interno' : titulo}</small></p>
      <a class="con-icono" href="/">${icono('arrow-left')}Volver a la web</a>
    </div></header>
    <main id="contenido">${contenido}</main>`);
  ponerTitulo(titulo);
  enfocar();
}

/** Página de "listo", después de enviar un formulario. */
export function marcoListo({ titulo, parrafos, acciones }) {
  marcoSimple(html`<section class="listo"><h1>${titulo}</h1>${parrafos.map((p) => html`<p>${p}</p>`)}<div class="acciones">${acciones}</div></section>`, { titulo });
}

let modulo;
/** El generador de PDF pesa más que el resto de la aplicación: se carga solo cuando alguien lo pide. */
export const pdf = () => (modulo ||= import('./pdf.js'));
