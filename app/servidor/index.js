import { crearApp } from './app.js';
import { leerConfig } from './config.js';

let config;
try { config = leerConfig(); } catch (e) { console.error(e.message); process.exit(1); }

const app = await crearApp(config);
await app.listen({ port: config.puerto, host: config.host });
console.log(`API lista en http://localhost:${config.puerto}${config.demo ? ' (modo demostración: los códigos se muestran en pantalla)' : ''}`);

for (const senal of ['SIGINT', 'SIGTERM']) process.once(senal, () => app.close().then(() => process.exit(0)));
