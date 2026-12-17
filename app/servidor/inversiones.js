// Inversiones que ve el cliente: los títulos valor que registró el equipo y, en demostración, unos de ejemplo con sus pagos.
//
// Los pagos y los documentos todavía no tienen fuente: las operaciones del panel no los registran.
// Si se decide tomarlos de la base de inversiones, se agregan aquí con una consulta de solo lectura; las pantallas y los permisos no cambian:
//   pagos → INVERSIONISTAPRESTAMOSCUOTAS y ...CUOTASPAGOS, documentos → INVERSIONISTAARCHIVOS

const iso = (d) => d.toISOString().slice(0, 10);

// Distribuciones trimestrales de monto variable: las futuras no tienen monto porque dependen de los resultados del fondo.
// Las fechas se mueven con el día de hoy para que el ejemplo no envejezca.
function ejemplo(id, serie, monto, distribuidos) {
  const hoy = new Date();
  const dia = (meses) => iso(new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth() + meses, 10)));
  const inicio = -(distribuidos.length * 3 + 1);
  const pagos = Array.from({ length: 8 }, (_, i) => {
    const fecha = dia(inicio + (i + 1) * 3); const pagado = i < distribuidos.length;
    return { nro: i + 1, fecha, concepto: 'Distribución de resultados', monto: pagado ? distribuidos[i] : null, pagado_el: pagado ? fecha : null };
  });
  return {
    id, instrumento: 'cuotas_participacion', fondo: 'Fondo de ejemplo', serie, codigo_valor: null, moneda: 'PEN', monto, numero_valores: monto / 1000, tasa_anual: null,
    periodicidad_pago: null, fecha_emision: dia(inicio), fecha_vencimiento: pagos.at(-1).fecha, estado: 'vigente', pagos, documentos: [], es_ejemplo: true,
  };
}
const deEjemplo = (cuenta) => (cuenta.tipo === 'individual'
  ? [ejemplo('ejemplo-1', 'Serie A', 40000, [512.4, 388.9, 605.15]), ejemplo('ejemplo-2', 'Serie B', 60000, [734.2])]
  : [ejemplo('ejemplo-3', 'Serie C', 25000, [298.75, 341.6])]);

/** `cuentas` ya viene filtrado por el usuario de la sesión: aquí nunca se recibe un identificador del navegador. */
export function inversionesDe(cuentas, { operaciones, conEjemplo }) {
  return cuentas.flatMap((c) => [
    ...operaciones.deCuenta(c.id).map(({ notas, ...o }) => ({ ...o, pagos: [], documentos: [] })), // las notas son del equipo
    ...(conEjemplo && (c.inicial || c.ejemplo) ? deEjemplo(c) : []),
  ].map((i) => ({ ...i, cuenta_id: c.id, modalidad: c.tipo })));
}
