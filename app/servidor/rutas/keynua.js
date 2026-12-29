// Aviso de Keynua cuando cambia un contrato. Es la única ruta que recibe cambios desde fuera de nuestra página.
// Keynua exige que se le responda "KEYNUA" al activarla; se contesta igual a todos, así un extraño no sabe si su aviso valió.
export const RUTA_AVISO = '/api/keynua/aviso';

export async function rutasKeynua(app) {
  const { keynua, firmas } = app.servicios;
  app.post(RUTA_AVISO, { bodyLimit: 1024 * 1024, config: { rateLimit: { max: 120, timeWindow: 60_000 } } }, async (req, reply) => {
    reply.type('text/plain; charset=utf-8');
    if (!keynua.recibeAvisos) return 'KEYNUA';
    if (!keynua.esAutentico(req.headers)) {
      req.log.warn('Se ignoró un aviso de firma sin firma válida de Keynua');
      return 'KEYNUA';
    }
    // Si Keynua no responde a la consulta, falla con 502 y la revisión de cada hora lo recoge.
    if (req.body?.type === 'ContractFinished') await firmas.comprobar(req.body.payload?.id);
    return 'KEYNUA';
  });
}
