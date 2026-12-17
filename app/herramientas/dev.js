// Arranca la API y la web juntas para trabajar en la PC. Si una se cae, se cierra la otra.
import { spawn } from 'node:child_process';

const procesos = [
  ['--no-warnings', '--watch-path=servidor', '--watch-path=compartido', 'servidor/index.js'],
  ['node_modules/vite/bin/vite.js'],
].map((args) => spawn(process.execPath, args, { stdio: 'inherit' }));

const cerrar = (codigo = 0) => { procesos.forEach((p) => p.kill()); process.exit(codigo); };
procesos.forEach((p) => p.on('exit', (c) => cerrar(c ?? 1)));
['SIGINT', 'SIGTERM'].forEach((s) => process.on(s, () => cerrar()));
