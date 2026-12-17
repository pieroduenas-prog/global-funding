// Envío de correos por Microsoft Graph. En desarrollo no se envía nada: la respuesta de la API muestra el código.
export function crearCorreo(config, log) {
  if (!config.produccion || config.demo) return async () => {};
  const { tenant, cliente, secreto, remitente } = config.graph;
  let token = { valor: '', vence: 0 };

  async function obtenerToken() {
    if (Date.now() < token.vence) return token.valor;
    const r = await fetch(`https://login.microsoftonline.com/${encodeURIComponent(tenant)}/oauth2/v2.0/token`, {
      method: 'POST', signal: AbortSignal.timeout(10_000),
      body: new URLSearchParams({ client_id: cliente, client_secret: secreto, grant_type: 'client_credentials', scope: 'https://graph.microsoft.com/.default' }),
    });
    if (!r.ok) throw new Error(`Graph rechazó las credenciales (HTTP ${r.status})`);
    const j = await r.json();
    token = { valor: j.access_token, vence: Date.now() + (j.expires_in - 120) * 1000 };
    return token.valor;
  }

  return async (para, asunto, texto) => {
    try {
      const r = await fetch(`https://graph.microsoft.com/v1.0/users/${encodeURIComponent(remitente)}/sendMail`, {
        method: 'POST', signal: AbortSignal.timeout(10_000),
        headers: { Authorization: `Bearer ${await obtenerToken()}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: { subject: asunto, body: { contentType: 'Text', content: texto }, toRecipients: [{ emailAddress: { address: para } }] }, saveToSentItems: false }),
      });
      if (!r.ok) throw new Error(`Graph no envió el correo (HTTP ${r.status})`);
    } catch (e) { log.error({ causa: e.message }, 'No se pudo enviar un correo'); }
  };
}
