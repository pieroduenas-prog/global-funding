// Menú de la intranet, agrupado por tipo de trabajo, con lo que está por atender en cada bandeja.
import { api } from '../comun/api.js';
import { $$ } from '../plataforma/ui.js';

export const MENU_EQUIPO = [
  ['', [['/admin', 'Inicio', 'layout-dashboard']]],
  ['Clientes', [['/admin/fichas', 'Fichas', 'file-text', 'fichas'], ['/admin/cuentas', 'Inversiones', 'landmark', 'cuentas'], ['/admin/operaciones', 'Operaciones', 'receipt-text'], ['/admin/actualizaciones', 'Actualizaciones', 'history', 'actualizaciones']]],
  ['Página web', [['/admin/prospectos', 'Prospectos', 'contact', 'prospectos'], ['/admin/reclamos', 'Reclamos', 'message-square-warning', 'reclamos'], ['/admin/solicitudes', 'Datos personales', 'file-lock', 'solicitudes']]],
  ['Comercial', [['/admin/simulador', 'Simulador', 'calculator']]],
  ['Administración', [['/admin/equipo', 'Equipo', 'user-cog'], ['/admin/bitacora', 'Bitácora', 'scroll-text'], ['/seguridad', 'Mi seguridad', 'shield-check']]],
];

let ultimos = {};
export function pintarPendientes() {
  $$('[data-cuenta]').forEach((el) => {
    const n = ultimos[el.dataset.cuenta] || 0;
    el.hidden = !n;
    el.textContent = n > 99 ? '99+' : n;
    el.title = `${n} por atender`;
  });
}
/** Se actualiza al abrir cada pantalla y después de cambiar un estado. Si falla, el menú sigue sirviendo. */
export async function refrescarPendientes() {
  pintarPendientes();
  try { ultimos = await api.get('/interno/pendientes'); pintarPendientes(); } catch { /* sin contadores */ }
}
