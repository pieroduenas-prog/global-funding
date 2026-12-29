// Inversiones con su cronograma ya calculado y la situación de cada cupón: la misma cuenta para el cliente y para el equipo.
import { cronogramaDe } from '../compartido/cronograma.js';
import { hoyLima, situarCupones, vistaCliente } from '../compartido/pagos.js';

function conCronograma(o, residentePeru) {
  const c = cronogramaDe(o, { residentePeru });
  return { ...o, cronograma: c && situarCupones(c, { estado: o.estado, pagos: o.pagos, hoy: hoyLima() }) };
}
/** Una mancomunada cuenta como un solo inversionista: un cronograma, con la retención del titular que la abrió (Kevin, 22/12/2026). */
const residenciaDe = (cuenta, clientes) => clientes.porId(cuenta?.ficha_id)?.datos.residente_peru;

/** `mias` ya viene filtrado por el usuario de la sesión: aquí nunca se recibe un identificador del navegador. */
export const inversionesDe = (mias, operaciones, clientes) => mias.flatMap((c) => {
  const lista = operaciones.deCuenta(c.id);
  if (!lista.length) return [];
  const residentePeru = residenciaDe(c, clientes);
  return lista.map((o) => { const { notas, pagos, cronograma, ...visible } = conCronograma(o, residentePeru); return { ...visible, cronograma: cronograma && vistaCliente(cronograma), modalidad: c.tipo }; }); // las notas son del equipo
});

export function inversionesDelEquipo(lista, cuentas, clientes) {
  const residencias = new Map();
  return lista.map((o) => {
    if (!residencias.has(o.cuenta_id)) residencias.set(o.cuenta_id, residenciaDe(cuentas.porId(o.cuenta_id), clientes));
    return conCronograma(o, residencias.get(o.cuenta_id));
  });
}
