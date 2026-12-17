// Inicio de la intranet: cómo va la cartera y qué espera una respuesta del equipo.
import { api } from '../../comun/api.js';
import { $$, dinero, fecha, html, icono, marco } from '../../plataforma/ui.js';
import { ESTADOS } from './listas.js';

const ICONO = { reclamo: 'message-square-warning', solicitud: 'file-lock', ficha: 'file-text', cuenta: 'landmark', actualizacion: 'history', prospecto: 'contact' };
const DIA = 86_400_000;
const dias = (n) => `${n} ${n === 1 ? 'día' : 'días'}`;
const hace = (f) => { const n = Math.floor((Date.now() - new Date(f)) / DIA); return n < 1 ? 'Hoy' : n === 1 ? 'Ayer' : `Hace ${dias(n)}`; };
function plazo(vence) {
  const n = Math.ceil((new Date(vence) - Date.now()) / DIA);
  return html`<span class="plazo${n <= 3 ? ' plazo--urgente' : ''}">${icono('clock')}${n < 0 ? 'Plazo vencido' : n === 0 ? 'Vence hoy' : `Vence en ${dias(n)}`}</span>`;
}
const mesDe = (f) => new Date(`${f}T12:00:00`).toLocaleDateString('es-PE', { month: 'short' }).replace('.', '');
const saludo = () => { const h = new Date().getHours(); return h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches'; };

const bandeja = (l) => html`<ul class="bandeja">${l.map((x) => html`<li><span class="bandeja__icono">${icono(ICONO[x.tipo])}</span>
  <div><a class="fila-enlace" href="#/admin/${x.ruta}">${x.titulo || 'Sin nombre'}</a><small>${x.detalle}</small></div><span class="bandeja__fecha">${x.vence ? plazo(x.vence) : hace(x.fecha)}</span>${icono('chevron-right')}</li>`)}</ul>`;

export async function vistaInicio() {
  const r = await api.get('/interno/resumen');
  const montos = Object.entries(r.capital).sort();
  const mayor = Math.max(1, ...Object.values(r.estados));
  const mas = r.total_atender - r.con_plazo.length - r.por_llegada.length;
  marco(html`
    <div class="titulo titulo--accion"><div><h1>${saludo()}</h1><p>${r.total_atender ? `Hay ${r.total_atender} ${r.total_atender === 1 ? 'asunto' : 'asuntos'} por atender.` : 'No hay nada pendiente por ahora.'}</p></div>
      <div class="acciones"><a class="boton boton--linea" href="#/admin/simulador">${icono('calculator')}Simular inversión</a><a class="boton" href="#/admin/nueva">${icono('plus')}Nueva ficha</a></div></div>
    <dl class="cifras">
      <div class="cifras__mayor"><dt>Capital vigente registrado</dt><dd>${montos.length ? montos.map(([m, n]) => html`<b>${dinero(n, m)}</b>`) : html`<b>Sin títulos</b>`}<small>${r.titulos === 1 ? '1 título vigente' : `${r.titulos} títulos vigentes`}</small></dd></div>
      <div><dt>Clientes en proceso o firmados</dt><dd><b>${r.clientes}</b><small>De ${r.fichas} ${r.fichas === 1 ? 'ficha' : 'fichas'} en total</small></dd></div>
      <div><dt>Inversiones abiertas</dt><dd><b>${r.inversiones}</b><small>Individuales y mancomunadas</small></dd></div>
    </dl>
    ${r.revision_vencida ? html`<ul class="atender"><li><p><b>Toca revisar los permisos.</b> Hay que confirmar al menos cada seis meses quién tiene acceso a la intranet.</p><a class="boton boton--linea boton--chico" href="#/admin/equipo">Revisar accesos</a></li></ul>` : ''}
    <div class="dos-zonas"><div>
      ${r.con_plazo.length ? html`<section class="bloque"><div class="bloque__cab"><h2>Con plazo legal</h2><p>Reclamos y solicitudes sobre datos personales.</p></div>${bandeja(r.con_plazo)}</section>` : ''}
      <section class="bloque"><div class="bloque__cab"><h2>Por revisar</h2><p>Primero lo que lleva más tiempo esperando.</p></div>
        ${r.por_llegada.length ? bandeja(r.por_llegada) : html`<div class="sin-datos">${icono('check')}<p>Todo está al día. Aquí aparecerán las fichas nuevas, los cambios de datos y los prospectos.</p></div>`}
        ${mas > 0 ? html`<p class="nota">Hay ${mas} más. Los números del menú indican en qué bandeja están.</p>` : ''}</section></div>
    <aside>
      <section class="bloque"><h2>Fichas por estado</h2><ul class="embudo">${ESTADOS.filter(([v]) => r.estados[v]).map(([v, t, tono]) => html`<li><a href="#/admin/fichas/${v}"><span>${t}</span><b>${r.estados[v]}</b><i data-ancho="${Math.round((r.estados[v] / mayor) * 100)}" data-tono="${tono}"></i></a></li>`)}</ul>${r.fichas ? '' : html`<p class="vacio">Todavía no hay fichas.</p>`}</section>
      <section class="bloque"><h2>Próximos vencimientos</h2>${r.vencimientos.length ? html`<ul class="fechas">${r.vencimientos.map((v) => html`<li><span class="dia"><b>${Number(v.fecha.slice(8))}</b><span>${mesDe(v.fecha)}</span></span><div><a href="#/admin/operaciones/${v.ficha_id}">${v.titular}</a><small>${dinero(v.monto, v.moneda)}, ${fecha(v.fecha)}</small></div></li>`)}</ul>` : html`<p class="vacio">Ningún título vence en los próximos 120 días.</p>`}</section>
    </aside></div>`, { titulo: 'Inicio', activo: '/admin' });
  $$('[data-ancho]').forEach((i) => { i.style.width = `${i.dataset.ancho}%`; });
}
