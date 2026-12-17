// Operaciones: cada título valor emitido a un cliente, vinculado por el equipo a su inversión individual (GF01) o a una mancomunada (GF02).
// No se numeran: se identifican por su instrumento, emisión o serie y código del valor. Estas reglas las usan el panel y el servidor.
export const INSTRUMENTOS = [['cuotas_participacion', 'Cuotas de participación'], ['papeles_comerciales', 'Papeles comerciales'], ['bonos_corporativos', 'Bonos corporativos']];
export const PERIODICIDADES = [['mensual', 'Mensual'], ['trimestral', 'Trimestral'], ['semestral', 'Semestral'], ['anual', 'Anual'], ['al_vencimiento', 'Al vencimiento']];
export const ESTADOS_OPERACION = [['vigente', 'Vigente'], ['pagada', 'Pagada']];
export const MONEDAS_OPERACION = [['PEN', 'Soles (S/)'], ['USD', 'Dólares (US$)']];
export const textoDe = (lista, v) => lista.find(([k]) => k === v)?.[1] || '';

const esFecha = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const opcion = (lista) => (v) => lista.some(([k]) => k === v);
const numero = (max, decimales) => (v) => /^\d+(\.\d+)?$/.test(v) && Number(v) <= max && (v.split('.')[1] || '').length <= decimales;
// campo: [obligatorio, regla, mensaje]
const REGLAS = {
  instrumento: [true, opcion(INSTRUMENTOS), 'Elige el instrumento.'],
  fondo: [false, (v) => v.length <= 120, 'El nombre del fondo es muy largo.'],
  serie: [false, (v) => v.length <= 80, 'La emisión o serie es muy larga.'],
  codigo_valor: [false, (v) => /^[A-Za-z0-9-]{3,30}$/.test(v), 'El código del valor usa de 3 a 30 letras y números.'],
  fecha_emision: [true, esFecha, 'Indica la fecha de emisión.'],
  fecha_vencimiento: [false, esFecha, 'Revisa la fecha de vencimiento.'],
  moneda: [true, opcion(MONEDAS_OPERACION), 'Elige la moneda.'],
  monto: [true, (v) => numero(1e12, 2)(v) && Number(v) > 0, 'Indica un monto mayor que cero, con dos decimales como máximo.'],
  numero_valores: [false, (v) => /^[1-9]\d{0,9}$/.test(v), 'El número de valores es un entero mayor que cero.'],
  tasa_anual: [false, numero(100, 4), 'La tasa anual va de 0 a 100 %, con cuatro decimales como máximo.'],
  periodicidad_pago: [false, opcion(PERIODICIDADES), 'Elige cada cuánto se pagan los intereses.'],
  estado: [true, opcion(ESTADOS_OPERACION), 'Elige el estado.'],
  notas: [false, (v) => v.length <= 500, 'Las notas tienen un máximo de 500 caracteres.'],
};
const NUMERICOS = ['monto', 'numero_valores', 'tasa_anual'];

/** Revisa los datos de un formulario. Devuelve { datos } ya convertidos o { errores: [{ ruta, msg }] }. */
export function revisarOperacion(bruto) {
  const datos = {}; const errores = [];
  for (const [k, [obligatorio, regla, msg]] of Object.entries(REGLAS)) {
    const v = ['string', 'number'].includes(typeof bruto?.[k]) ? String(bruto[k]).trim() : '';
    if (v ? !regla(v) : obligatorio) errores.push({ ruta: k, msg });
    else datos[k] = !v ? null : NUMERICOS.includes(k) ? Number(v) : v;
  }
  if (!errores.length && datos.fecha_vencimiento && datos.fecha_vencimiento < datos.fecha_emision) errores.push({ ruta: 'fecha_vencimiento', msg: 'El vencimiento no puede ser anterior a la emisión.' });
  // Las cuotas del fondo están en soles y no pagan intereses: sus resultados son variables (observación legal 1)
  if (datos.instrumento === 'cuotas_participacion') {
    if (datos.moneda === 'USD') errores.push({ ruta: 'moneda', msg: 'Las cuotas de participación están en soles.' });
    if (datos.tasa_anual != null) errores.push({ ruta: 'tasa_anual', msg: 'Las cuotas de participación no tienen tasa: sus resultados son variables.' });
    if (datos.periodicidad_pago) errores.push({ ruta: 'periodicidad_pago', msg: 'Las cuotas de participación no pagan intereses.' });
  }
  return errores.length ? { errores } : { datos };
}
