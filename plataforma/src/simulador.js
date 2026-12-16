// Simulador de renta fija (Herramientas comerciales del panel interno).
// Metodología (Excel "Análisis de tasas", nueva metodología propuesta):
// - Tasa nominal anual; mes de 30 días y año de 360 días, así que cada cupón = monto × tasa × meses del periodo / 12.
// - Todos los cupones tienen el mismo monto.
// - Los cupones se pagan el día 25. Sea cual sea la fecha de emisión, el primero se paga el 25 del mes siguiente
//   (o del mes en que termina el primer periodo, si el pago no es mensual).
// - El último cupón se paga junto con el capital en la fecha de vencimiento (emisión + plazo en meses).
// - Retención del Impuesto a la Renta sobre cada cupón: 5 % persona natural domiciliada, 4.99 % persona natural no domiciliada;
//   persona jurídica domiciliada sin retención (recibe el 100 % de los intereses).

export const PLAZOS = [
  { value: '3', meses: 3, label: '90 días', producto: 'icp' },
  { value: '6', meses: 6, label: '180 días', producto: 'icp' },
  { value: '12', meses: 12, label: '360 días', producto: 'icp' },
  { value: '18', meses: 18, label: '18 meses', producto: 'bono' },
  { value: '24', meses: 24, label: '24 meses', producto: 'bono' },
  { value: '36', meses: 36, label: '36 meses', producto: 'bono' },
];
// ICP: hasta 360 días; bonos: 18 a 36 meses.
export const plazosPara = (producto) => PLAZOS.filter((x) => x.producto === producto);

export const FRECUENCIAS = [
  { value: 'mensual', meses: 1, label: 'Mensual' },
  { value: 'trimestral', meses: 3, label: 'Trimestral' },
  { value: 'semestral', meses: 6, label: 'Semestral' },
  { value: 'anual', meses: 12, label: 'Anual' },
  { value: 'al_vencimiento', meses: 0, label: 'Al vencimiento' },
];

export const PRODUCTOS = { icp: 'Instrumento de corto plazo (ICP)', bono: 'Bono corporativo' };
export const TIPOS_INVERSIONISTA = {
  pn_domiciliada: 'Persona natural domiciliada',
  pn_no_domiciliada: 'Persona natural no domiciliada',
  pj_domiciliada: 'Persona jurídica domiciliada',
  otro: 'Otro (sin retención en esta simulación)',
};
export const TASAS_IR = { pn_domiciliada: 0.05, pn_no_domiciliada: 0.0499, pj_domiciliada: 0, otro: 0 };
// Texto de la tasa de IR, p. ej. "5 %" o "4.99 %".
export const irTxt = (t) => `${(t * 100).toLocaleString('es-PE', { maximumFractionDigits: 2 })} %`;
export const SIMBOLOS = { PEN: 'S/', USD: 'US$' };

// Una frecuencia aplica si divide el plazo en periodos enteros.
export const frecuenciasPara = (plazoMeses) => FRECUENCIAS.filter((f) => !f.meses || plazoMeses % f.meses === 0);

const r2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;

// Fechas como 'AAAA-MM-DD' en UTC, sin zona horaria.
const aFecha = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
export const aISO = (f) => f.toISOString().slice(0, 10);
const finDeMes = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
// Como EDATE de Excel: mismo día n meses después (o el último día del mes si no existe).
function sumarMeses(f, n) {
  const y = f.getUTCFullYear(); const m = f.getUTCMonth() + n;
  const yy = y + Math.floor(m / 12); const mm = ((m % 12) + 12) % 12;
  return new Date(Date.UTC(yy, mm, Math.min(f.getUTCDate(), finDeMes(yy, mm))));
}
const dia25 = (f, n) => { const x = sumarMeses(new Date(Date.UTC(f.getUTCFullYear(), f.getUTCMonth(), 1)), n); return new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), 25)); };
const dias = (a, b) => Math.round((b - a) / 86400000);

// XIRR (días reales / 365), igual que Excel.
export function tir(flujos) {
  const t0 = flujos[0].fecha;
  const vpn = (r) => flujos.reduce((s, f) => s + f.monto / (1 + r) ** (dias(t0, f.fecha) / 365), 0);
  let lo = -0.99; let hi = 10;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (vpn(mid) > 0) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

/**
 * @param {{ monto:number, tasa:number (en %), plazo:string|number (meses), frecuencia:string, emision:'AAAA-MM-DD', tipo:string }} p
 */
export function simular(p) {
  const monto = Number(String(p.monto).replace(/,/g, ''));
  const tasa = Number(p.tasa) / 100;
  const n = Number(p.plazo);
  const frec = FRECUENCIAS.find((f) => f.value === p.frecuencia) || FRECUENCIAS[0];
  const k = frec.meses || n;
  if (!(monto > 0) || !(tasa >= 0) || !n || !p.emision || n % k) return null;
  const emision = aFecha(p.emision);
  const vencimiento = sumarMeses(emision, n);
  const periodos = n / k;
  const tasaIR = TASAS_IR[p.tipo] || 0;
  const cuponBruto = r2(monto * tasa * k / 12);
  const ir = r2(cuponBruto * tasaIR);
  const cuponNeto = r2(cuponBruto - ir);
  const filas = [];
  let anterior = emision;
  for (let i = 1; i <= periodos; i++) {
    const ultimo = i === periodos;
    const fecha = ultimo ? vencimiento : dia25(emision, i * k);
    const capital = ultimo ? monto : 0;
    filas.push({
      n: i, fecha: aISO(fecha), dias: dias(anterior, fecha), bruto: cuponBruto, ir, neto: cuponNeto, capital,
      totalBruto: r2(cuponBruto + capital), totalNeto: r2(cuponNeto + capital),
    });
    anterior = fecha;
  }
  const flujo = (campo) => [{ fecha: emision, monto: -monto }, ...filas.map((f) => ({ fecha: aFecha(f.fecha), monto: f[campo] }))];
  const teaBruta = tir(flujo('totalBruto'));
  const teaNeta = tir(flujo('totalNeto'));
  return {
    tipo: p.tipo, monto, tasa, plazoMeses: n, frecuencia: frec, emision: p.emision, vencimiento: aISO(vencimiento),
    diasPlazo: dias(emision, vencimiento), tasaIR, cuponBruto, ir, cuponNeto, filas,
    interesBruto: r2(cuponBruto * periodos), irTotal: r2(ir * periodos), interesNeto: r2(cuponNeto * periodos),
    totalBruto: r2(monto + cuponBruto * periodos), totalNeto: r2(monto + cuponNeto * periodos),
    teaBruta, teaNeta,
  };
}
