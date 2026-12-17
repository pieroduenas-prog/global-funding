// Comunicación con el servidor. La sesión viaja en una cookie que el código de la página no puede leer.
export class ErrorApi extends Error {
  constructor(status, cuerpo) { super(cuerpo?.error || 'No pudimos conectarnos. Revisa tu conexión e inténtalo de nuevo.'); this.status = status; this.errores = cuerpo?.errores || []; }
}

async function pedir(method, ruta, cuerpo) {
  const archivo = cuerpo instanceof FormData;
  let r;
  try {
    r = await fetch(`/api${ruta}`, {
      method, credentials: 'same-origin',
      headers: { ...(method === 'GET' ? {} : { 'X-GF': '1' }), ...(cuerpo && !archivo ? { 'Content-Type': 'application/json' } : {}) },
      body: archivo ? cuerpo : cuerpo && JSON.stringify(cuerpo),
    });
  } catch { throw new ErrorApi(0); }
  const json = await r.json().catch(() => null);
  if (r.ok) return json;
  if (r.status === 401 && !ruta.startsWith('/acceso/ingreso')) window.dispatchEvent(new Event('sesion-terminada'));
  throw new ErrorApi(r.status, json);
}
export const api = {
  get: (ruta) => pedir('GET', ruta),
  post: (ruta, cuerpo = {}) => pedir('POST', ruta, cuerpo),
  put: (ruta, cuerpo) => pedir('PUT', ruta, cuerpo),
  borrar: (ruta) => pedir('DELETE', ruta),
};
