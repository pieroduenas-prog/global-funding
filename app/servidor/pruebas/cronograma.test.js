import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cronogramaDe, vencimientoDe } from '../../compartido/cronograma.js';
import { limiteDePago, situarCupones, vistaCliente } from '../../compartido/pagos.js';

const op = { instrumento: 'papeles_comerciales', monto: 100000, tasa_anual: 10, periodicidad_pago: 'mensual', fecha_emision: '2027-01-18', fecha_vencimiento: '2028-01-13' };
const peru = { residentePeru: 'si' };

test('coincide con el cronograma de ejemplo del equipo (22/12/2026)', () => {
  const r = cronogramaDe(op, peru);
  assert.deepEqual(r.filas.map((x) => x.fecha), ['2027-02-25', '2027-03-25', '2027-04-25', '2027-05-25', '2027-06-25', '2027-07-25', '2027-08-25', '2027-09-25', '2027-10-25', '2027-11-25', '2027-12-25', '2028-01-13']);
  assert.ok(r.filas.every((x) => x.bruto === 833.33 && x.ir === 41.67 && x.neto === 791.66));
  assert.deepEqual([r.interesBruto, r.irTotal, r.interesNeto, r.monto, r.totalNeto, r.filas.at(-1).totalNeto], [10000, 500, 9500, 100000, 109500, 100791.66]);
});
test('no hay cronograma para cuotas de participación ni si faltan datos o el plazo no es conocido', () => {
  for (const malo of [{ instrumento: 'cuotas_participacion' }, { tasa_anual: null }, { periodicidad_pago: null }, { fecha_vencimiento: null }, { fecha_vencimiento: '2028-01-14' }]) assert.equal(cronogramaDe({ ...op, ...malo }, peru), null);
  assert.equal(cronogramaDe(op, {}), null);
});
test('retención del no domiciliado', () => {
  assert.equal(cronogramaDe(op, { residentePeru: 'no' }).ir, 41.58);
});
test('coincide con los ejemplos II (bono a 18 meses) y III (ICP con pago al vencimiento) del equipo', () => {
  const ii = cronogramaDe({ ...op, instrumento: 'bonos_corporativos', monto: 50000, fecha_vencimiento: '2028-07-18' }, peru);
  assert.deepEqual([ii.filas.length, ii.filas[11].fecha, ii.cuponBruto, ii.ir, ii.cuponNeto, ii.interesBruto, ii.irTotal, ii.interesNeto, ii.totalNeto, ii.filas.at(-1).totalNeto], [18, '2028-01-25', 416.67, 20.83, 395.84, 7500, 375, 7125, 57125, 50395.84]);
  const iii = cronogramaDe({ ...op, monto: 35000, periodicidad_pago: 'al_vencimiento' }, peru);
  assert.deepEqual([iii.filas.length, iii.filas[0].fecha, iii.cuponBruto, iii.ir, iii.interesNeto, iii.totalNeto], [1, '2028-01-13', 3500, 175, 3325, 38325]);
});
test('el cliente ve pagado, un solo próximo y pendiente, y lo cobrado más lo pendiente suma el total', () => {
  const r = cronogramaDe(op, peru);
  const ver = (hoy, pagos, estado = 'vigente') => vistaCliente(situarCupones(r, { estado, pagos, hoy }));
  const v = ver('2027-05-03', { 1: '2027-02-25', 2: '2027-04-10' });
  assert.deepEqual(v.filas.slice(0, 5).map((x) => x.situacion), ['pagado', 'pagado', 'proximo', 'pendiente', 'pendiente']);
  assert.equal(v.filas.filter((x) => x.situacion === 'proximo').length, 1);
  assert.deepEqual([v.pagados, v.cobrado, v.porCobrar, v.filas[1].pagado], [2, 1583.32, 7916.68, '2027-04-10']);
  assert.deepEqual([v.filas[2].fecha, v.filas[10].fecha], ['2027-04-26', '2027-12-27'], 'el cliente ve el día hábil de pago');
  assert.ok(!/atras|limite|"dias"/.test(JSON.stringify(v)), 'el atraso no sale del servidor');
  const fin = ver('2028-02-01', {}, 'pagada');
  assert.deepEqual([fin.cobrado, fin.porCobrar], [9500, 0]);
});
test('el plazo calcula el vencimiento', () => {
  assert.deepEqual([vencimientoDe('2027-01-18', '12'), vencimientoDe('2027-01-18', '18'), vencimientoDe('', '12')], ['2028-01-13', '2028-07-18', '']);
});

test('una fecha en fin de semana o feriado se paga el siguiente día hábil', () => {
  assert.deepEqual(['2026-11-25', '2026-10-25', '2026-12-25', '2027-03-25', '2027-07-28'].map(limiteDePago), ['2026-11-25', '2026-10-26', '2026-12-28', '2027-03-29', '2027-07-30']);
});

test('cada cupón: a tiempo, con atraso, atrasado, vence hoy, en plazo, próximo y pendiente', () => {
  const r = cronogramaDe(op, peru); // cupones: jueves 25/02, Jueves Santo 25/03, domingo 25/04/2027…
  const ver = (hoy, pagos, estado = 'vigente') => situarCupones(r, { estado, pagos, hoy }).filas.slice(0, 4).map((x) => x.situacion);
  assert.deepEqual(ver('2027-02-25', {}), ['hoy', 'proximo', 'pendiente', 'pendiente']);
  assert.deepEqual(ver('2027-02-26', {}), ['atrasado', 'proximo', 'pendiente', 'pendiente']);
  assert.deepEqual(ver('2027-03-26', { 1: '2027-02-25' }), ['pagado', 'en_plazo', 'proximo', 'pendiente']);
  assert.deepEqual(ver('2027-03-30', { 1: '2027-02-26', 2: '2027-03-29' }), ['pagado_tarde', 'pagado', 'proximo', 'pendiente']);
  assert.deepEqual(ver('2027-01-20', { 1: '2027-01-20' }), ['pagado', 'proximo', 'pendiente', 'pendiente'], 'pago adelantado');
  assert.deepEqual(ver('2027-01-20', {}, 'pagada'), ['pagado', 'pagado', 'pagado', 'pagado']);
  const s = situarCupones(r, { estado: 'vigente', pagos: { 1: '2027-02-25' }, hoy: '2027-05-03' });
  assert.deepEqual([s.pagados, s.atrasados, s.filas[1].dias], [1, 2, 35]);
});
