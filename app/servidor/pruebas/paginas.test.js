// Las páginas las sirve nuestro servidor solo al publicar: aquí se prueba igual que en el servidor real.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { crearApp } from '../app.js';
import { leerConfig } from '../config.js';

test('las páginas responden y no quedan guardadas en el navegador; los demás archivos sí', async () => {
  const web = mkdtempSync(join(tmpdir(), 'gf-web-'));
  for (const d of ['plataforma', 'assets']) mkdirSync(join(web, d));
  for (const f of ['index.html', 'plataforma/index.html', 'assets/a.js']) writeFileSync(join(web, f), 'x');
  const app = await crearApp({ ...leerConfig({ GF_DATOS: mkdtempSync(join(tmpdir(), 'gf-paginas-')) }), servirWeb: true, web });
  try {
    for (const [url, cache] of [['/', 'no-cache'], ['/plataforma/', 'no-cache'], ['/assets/a.js', 'public, max-age=3600']]) {
      const r = await app.inject({ url });
      assert.deepEqual([url, r.statusCode, r.headers['cache-control']], [url, 200, cache]);
    }
  } finally { await app.close(); }
});
