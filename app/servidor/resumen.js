// Inicio de la intranet: qué espera una respuesta del equipo y cómo va la cartera.
import { plazoReclamo } from '../compartido/derechos.js';

const ABIERTOS = {
  fichas: "fichas WHERE estado = 'enviada'",
  cuentas: "cuentas WHERE estado = 'por_revisar' AND tipo = 'mancomunada'",
  actualizaciones: "actualizaciones WHERE estado = 'por_revisar'",
  prospectos: "prospectos WHERE estado = 'nuevo'",
  reclamos: "reclamaciones WHERE estado <> 'respondido'",
  solicitudes: "solicitudes WHERE estado NOT IN ('atendida', 'denegada')",
};
const SEIS_MESES = 182 * 86_400_000;
const DIAS_VENCIMIENTOS = 120;

/** Cuántos registros abiertos hay en cada bandeja, para los contadores del menú. */
export const contarPendientes = (bd) => Object.fromEntries(Object.entries(ABIERTOS).map(([k, tabla]) => [k, bd.una(`SELECT count(*) AS n FROM ${tabla}`).n]));

export function resumenDelPanel({ bd, clientes, cuentas, operaciones, listaDe, nombreDerecho }) {
  const fichas = clientes.listar(); const inversiones = cuentas.todas(); const titulos = operaciones.todas().filter((o) => o.estado === 'vigente');
  const item = (tipo, fecha, titulo, detalle, ruta, vence = null) => ({ tipo, fecha, titulo, detalle, ruta, vence });
  const atender = [
    ...listaDe('reclamaciones', 'codigo').filter((r) => r.estado !== 'respondido').map((r) => item('reclamo', r.created_at, `${r.nombres} ${r.apellidos}`, `${r.tipo === 'queja' ? 'Queja' : 'Reclamo'} ${r.codigo}`, 'reclamos', plazoReclamo(r.created_at))),
    ...listaDe('solicitudes', 'codigo').filter((s) => !['atendida', 'denegada'].includes(s.estado)).map((s) => item('solicitud', s.created_at, s.nombre, `${nombreDerecho(s.tipo)}, ${s.codigo}`, 'solicitudes', s.vence)),
    ...fichas.filter((f) => f.estado === 'enviada').map((f) => item('ficha', f.updated_at, f.nombre_completo, `Ficha ${f.folio} por revisar`, f.id)),
    ...inversiones.filter((c) => c.estado === 'por_revisar' && c.tipo === 'mancomunada').map((c) => item('cuenta', c.created_at, c.titulares.map((t) => t.nombre).join(' y '), `Mancomunada ${c.codigo || ''} por revisar`, 'cuentas')),
    ...clientes.actualizaciones().filter((a) => a.estado === 'por_revisar').map((a) => item('actualizacion', a.created_at, a.ficha.nombre_completo, `Cambió ${a.cambios.length === 1 ? a.cambios[0].label.toLowerCase() : `${a.cambios.length} datos`}`, 'actualizaciones')),
    ...listaDe('prospectos', 'id').filter((p) => p.estado === 'nuevo').map((p) => item('prospecto', p.created_at, p.nombre, 'Dejó sus datos en la web', 'prospectos')),
  ];

  const hoy = new Date().toISOString().slice(0, 10); const limite = new Date(Date.now() + DIAS_VENCIMIENTOS * 86_400_000).toISOString().slice(0, 10);
  const cuentaDe = new Map(inversiones.map((c) => [c.id, c]));
  const { f: revision } = bd.una("SELECT max(created_at) AS f FROM bitacora WHERE accion = 'permisos_revisados'");
  return {
    total_atender: atender.length,
    // Dos filas: lo que tiene plazo legal no debe tapar las fichas nuevas, ni al revés
    con_plazo: atender.filter((x) => x.vence).sort((a, b) => a.vence.localeCompare(b.vence)).slice(0, 4),
    por_llegada: atender.filter((x) => !x.vence).sort((a, b) => a.fecha.localeCompare(b.fecha)).slice(0, 6),
    estados: fichas.reduce((t, f) => ({ ...t, [f.estado]: (t[f.estado] || 0) + 1 }), {}),
    clientes: fichas.filter((f) => !['borrador', 'enviada', 'observada'].includes(f.estado)).length,
    fichas: fichas.length,
    inversiones: inversiones.filter((c) => c.codigo).length,
    capital: titulos.reduce((t, o) => ({ ...t, [o.moneda]: (t[o.moneda] || 0) + o.monto }), {}),
    titulos: titulos.length,
    vencimientos: titulos.filter((o) => o.fecha_vencimiento >= hoy && o.fecha_vencimiento <= limite).sort((a, b) => a.fecha_vencimiento.localeCompare(b.fecha_vencimiento)).slice(0, 5).map((o) => {
      const c = cuentaDe.get(o.cuenta_id);
      return { fecha: o.fecha_vencimiento, monto: o.monto, moneda: o.moneda, titular: c?.titulares[0]?.nombre, ficha_id: c?.titulares[0]?.ficha_id };
    }),
    revision_vencida: !revision || Date.now() - new Date(revision) > SEIS_MESES,
  };
}
