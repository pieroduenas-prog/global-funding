import assert from 'node:assert/strict';
import { test } from 'node:test';
import { frecuenciasPara, simular } from '../../compartido/simulador.js';

const base = { monto: '100,000', tasa: '10', plazo: '12', frecuencia: 'mensual', emision: '2026-12-16', tipo: 'pn_domiciliada' };

test('ICP a 360 días con pago mensual: cupones iguales, el día 25 y capital al final', () => {
  const r = simular(base);
  assert.deepEqual([r.cuponBruto, r.ir, r.cuponNeto, r.filas.length, r.vencimiento], [833.33, 41.67, 791.66, 12, '2027-12-11']);
  assert.ok(r.filas.slice(0, -1).every((x) => x.fecha.endsWith('-25') && x.capital === 0));
  assert.deepEqual([r.filas[0].fecha, r.filas.at(-1).capital, r.filas.at(-1).totalNeto], ['2027-01-25', 100000, 100791.66]);
  assert.equal(r.filas.reduce((t, x) => t + x.dias, 0), 360);
});
test('bono a 24 meses semestral y retención según el tipo de inversionista', () => {
  const r = simular({ ...base, plazo: '24', frecuencia: 'semestral', tipo: 'pn_no_domiciliada' });
  assert.deepEqual([r.cuponBruto, r.ir, r.filas.length, r.vencimiento], [5000, 249.5, 4, '2028-12-16']);
  assert.equal(simular({ ...base, tipo: 'pj_domiciliada' }).ir, 0);
});
test('datos incompletos o una frecuencia que no divide el plazo no dan resultado', () => {
  for (const malo of [{ monto: '' }, { monto: '0' }, { emision: '' }, { plazo: '3', frecuencia: 'semestral' }]) assert.equal(simular({ ...base, ...malo }), null);
});
test('solo el plazo de 360 días admite pago al vencimiento (Piero, 17/12/2026)', () => {
  const de = (p) => frecuenciasPara(p).map((f) => f.value);
  assert.deepEqual([de(3), de(12), de('36')], [['mensual'], ['mensual', 'al_vencimiento'], ['mensual']]);
});
