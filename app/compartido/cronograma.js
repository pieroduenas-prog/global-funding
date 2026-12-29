// Cronograma de una inversión de renta fija, con el mismo cálculo del simulador (así coincide con el PDF que entrega el equipo).
import { PLAZOS, simular } from './simulador.js';

/** Devuelve null si no corresponde: las cuotas de participación no pagan intereses, o faltan datos para calcularlo. */
export function cronogramaDe(op, { residentePeru }) {
  if (op.instrumento === 'cuotas_participacion' || op.tasa_anual == null || !op.periodicidad_pago || !op.fecha_vencimiento) return null;
  if (!['si', 'no'].includes(residentePeru)) return null; // sin esa condición no se sabe qué retención aplicar
  const base = { monto: op.monto, tasa: op.tasa_anual, frecuencia: op.periodicidad_pago, emision: op.fecha_emision, tipo: residentePeru === 'si' ? 'pn_domiciliada' : 'pn_no_domiciliada' };
  // El plazo no se guarda: es el que lleva de la emisión al vencimiento registrado
  for (const { value: plazo } of PLAZOS) {
    const r = simular({ ...base, plazo });
    if (r?.vencimiento === op.fecha_vencimiento) return r;
  }
  return null;
}
/** Vencimiento que corresponde a un plazo del simulador, o '' si falta la emisión. */
export const vencimientoDe = (emision, plazo) => simular({ monto: 1, tasa: 0, plazo, frecuencia: 'mensual', emision })?.vencimiento || '';
