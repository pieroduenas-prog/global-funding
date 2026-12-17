// Cuántos registros esperan una respuesta del equipo en cada bandeja, para los contadores del menú.
const ABIERTOS = {
  fichas: "fichas WHERE estado IN ('enviada', 'revision')",
  cuentas: "cuentas WHERE estado = 'por_revisar'",
  actualizaciones: "actualizaciones WHERE estado = 'por_revisar'",
  prospectos: "prospectos WHERE estado = 'nuevo'",
  reclamos: "reclamaciones WHERE estado <> 'respondido'",
  solicitudes: "solicitudes WHERE estado NOT IN ('atendida', 'denegada')",
};
export const contarPendientes = (bd) => Object.fromEntries(Object.entries(ABIERTOS).map(([k, tabla]) => [k, bd.una(`SELECT count(*) AS n FROM ${tabla}`).n]));
