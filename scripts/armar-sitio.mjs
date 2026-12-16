// Arma el sitio completo en _site/ para GitHub Pages:
//   - la página web (archivos de la raíz) en _site/
//   - la ficha y plataforma ya compilada (plataforma/dist) en _site/plataforma/ (inversionistas)
//     y otra copia en _site/intranet/ (panel del equipo)
//   - legal.js de la web generado desde plataforma/src/legal.js (los textos legales viven en un solo lugar)
//   - las llaves de Supabase (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY) escritas en _site/config.js
// Uso: (cd plataforma && npm run build) && node scripts/armar-sitio.mjs
import { cpSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const salida = join(raiz, '_site');
const NO_PUBLICAR = new Set(['.git', '.github', '.gitignore', '_site', 'node_modules', 'plataforma', 'scripts', 'supabase', 'README.md', 'package.json', 'package-lock.json']);

const dist = join(raiz, 'plataforma', 'dist');
if (!existsSync(join(dist, 'index.html'))) throw new Error('Falta plataforma/dist: corre primero "npm run build" dentro de plataforma/.');

rmSync(salida, { recursive: true, force: true });
for (const nombre of readdirSync(raiz)) {
  if (!NO_PUBLICAR.has(nombre)) cpSync(join(raiz, nombre), join(salida, nombre), { recursive: true });
}
cpSync(dist, join(salida, 'plataforma'), { recursive: true });
// Panel del equipo (intranet): la misma aplicación servida en /intranet, que abre directo el panel interno.
cpSync(dist, join(salida, 'intranet'), { recursive: true });

// Textos legales: la web usa los mismos de la plataforma.
const { DOCUMENTOS } = await import(pathToFileURL(join(raiz, 'plataforma', 'src', 'legal.js')).href);
writeFileSync(join(salida, 'legal.js'),
  '// Generado por scripts/armar-sitio.mjs desde plataforma/src/legal.js. No editar aquí.\n' +
  `window.GF_LEGAL = ${JSON.stringify(DOCUMENTOS, null, 1)};\n`);

// Llaves de Supabase: las mismas para la web y la plataforma.
const url = process.env.VITE_SUPABASE_URL || '';
const clave = process.env.VITE_SUPABASE_ANON_KEY || '';
if (url && clave) {
  const config = join(salida, 'config.js');
  const texto = readFileSync(config, 'utf8')
    .replace(/supabaseUrl:\s*'[^']*'/, `supabaseUrl: ${JSON.stringify(url)}`)
    .replace(/supabaseAnonKey:\s*'[^']*'/, `supabaseAnonKey: ${JSON.stringify(clave)}`);
  writeFileSync(config, texto);
  console.log('config.js: llaves de Supabase cargadas.');
} else {
  console.log('config.js: sin llaves de Supabase (faltan los secretos VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).');
}
console.log('Sitio listo en _site/');
