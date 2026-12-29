// Operaciones: cada título valor emitido a un cliente, vinculado por el equipo a su inversión individual (GF01) o a una mancomunada (GF02).
// No se numeran: se identifican por su instrumento, emisión o serie y código del valor. Estas reglas las usan el panel y el servidor.
// Solo papeles comerciales o bonos, siempre con tasa, periodicidad y vencimiento (Kevin, 29/12/2026)
export const INSTRUMENTOS = [['papeles_comerciales', 'Papeles comerciales'], ['bonos_corporativos', 'Bonos corporativos']];
// Solo hay dos formas de pagar intereses (Kevin, reunión del 28/12/2026)
export const PERIODICIDADES = [['mensual', 'Mensual'], ['al_vencimiento', 'Al vencimiento']];
export const ESTADOS_OPERACION = [['vigente', 'Vigente'], ['pagada', 'Finalizada']];
export const MONEDAS_OPERACION = [['PEN', 'Soles (S/)'], ['USD', 'Dólares (US$)']];
export const textoDe = (lista, v) => lista.find(([k]) => k === v)?.[1] || '';

const esFecha = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const opcion = (lista) => (v) => lista.some(([k]) => k === v);
const numero = (max, decimales) => (v) => /^\d+(\.\d+)?$/.test(v) && Number(v) <= max && (v.split('.')[1] || '').length <= decimales;
// campo: [obligatorio, regla, mensaje]
const REGLAS = {
  instrumento: [true, opcion(INSTRUMENTOS), 'Elige el instrumento.'],
  fondo: [false, (v) => v.length <= 120, 'El nombre del fondo es muy largo.'],
  serie: [false, (v) => v.length <= 80, 'La serie es muy larga.'],
  numero_emision: [false, (v) => v.length <= 40, 'La emisión es muy larga.'],
  programa: [false, (v) => v.length <= 40, 'El programa es muy largo.'],
  codigo_valor: [false, (v) => /^[A-Za-z0-9-]{3,30}$/.test(v), 'El código de certificado usa de 3 a 30 letras y números.'],
  fecha_emision: [true, esFecha, 'Indica la fecha de emisión.'],
  fecha_vencimiento: [true, esFecha, 'Indica la fecha de vencimiento.'],
  moneda: [true, opcion(MONEDAS_OPERACION), 'Elige la moneda.'],
  monto: [true, (v) => numero(1e12, 2)(v) && Number(v) > 0, 'Indica un monto mayor que cero, con dos decimales como máximo.'],
  numero_valores: [false, (v) => /^[1-9]\d{0,9}$/.test(v), 'El número de valores es un entero mayor que cero.'],
  tasa_anual: [true, numero(100, 4), 'Indica la tasa anual: va de 0 a 100 %, con cuatro decimales como máximo.'],
  periodicidad_pago: [true, opcion(PERIODICIDADES), 'Elige cada cuánto se pagan los intereses.'],
  estado: [true, opcion(ESTADOS_OPERACION), 'Elige el estado.'],
  notas: [false, (v) => v.length <= 500, 'Las notas tienen un máximo de 500 caracteres.'],
};
const NUMERICOS = ['monto', 'numero_valores', 'tasa_anual'];

const con = (palabra, v) => (!v ? '' : /serie|emisi|programa/i.test(v) ? v : `${palabra} ${v}`);
/** "Serie A - Emisión 1 - Programa 1 - Global Funding 1", con lo que el equipo haya registrado. */
export const nombreTitulo = (o) => [con('Serie', o.serie), con('Emisión', o.numero_emision), con('Programa', o.programa), o.fondo].filter(Boolean).join(' - ');

/** Revisa los datos de un formulario. Devuelve { datos } ya convertidos o { errores: [{ ruta, msg }] }. */
export function revisarOperacion(bruto) {
  const datos = {}; const errores = [];
  for (const [k, [obligatorio, regla, msg]] of Object.entries(REGLAS)) {
    const v = ['string', 'number'].includes(typeof bruto?.[k]) ? String(bruto[k]).trim() : '';
    if (v ? !regla(v) : obligatorio) errores.push({ ruta: k, msg });
    else datos[k] = !v ? null : NUMERICOS.includes(k) ? Number(v) : v;
  }
  if (!errores.length && datos.fecha_vencimiento && datos.fecha_vencimiento < datos.fecha_emision) errores.push({ ruta: 'fecha_vencimiento', msg: 'El vencimiento no puede ser anterior a la emisión.' });
  return errores.length ? { errores } : { datos };
}
