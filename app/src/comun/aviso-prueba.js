// Franja de "versión de prueba". Solo aparece si el servidor trabaja en modo demostración.
import { api } from './api.js';

api.get('/acceso/sesion').then(({ demo }) => {
  if (!demo) return;
  const p = document.createElement('p');
  p.className = 'franja-prueba';
  p.textContent = 'Versión de prueba. No ingrese datos reales.';
  document.body.prepend(p);
}).catch(() => {});
