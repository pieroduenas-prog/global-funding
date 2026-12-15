// Envía la ficha en PDF a Keynua para firma electrónica.
// Solo la puede usar el personal autorizado (tabla equipo_global_funding). Las llaves de Keynua viven
// como secretos de la función y nunca llegan al navegador.
//
// Secretos (supabase secrets set ...):
//   KEYNUA_API_KEY   -> x-api-key
//   KEYNUA_TOKEN     -> authorization
//   KEYNUA_BASE_URL  -> https://api.stg.keynua.com (pruebas) o https://api.keynua.com (producción)
//   KEYNUA_TEMPLATE  -> opcional, por defecto keynua-peru-default
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);

  // Cliente con la sesión del usuario: respeta RLS, así que solo el equipo de Global Funding ve y edita fichas.
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: esStaff, error: eStaff } = await supabase.rpc('es_staff');
  if (eStaff || !esStaff) return json({ error: 'No autorizado' }, 403);

  const { id, pdfBase64 } = await req.json().catch(() => ({}));
  if (!id || !pdfBase64) return json({ error: 'Faltan id o pdfBase64' }, 400);
  if (pdfBase64.length * 0.75 > 4.5 * 1024 * 1024) return json({ error: 'El PDF supera 4.5 MB' }, 400);

  const { data: ficha, error } = await supabase.from('fichas_cliente').select('id, nombre_completo, email, datos').eq('id', id).single();
  if (error || !ficha) return json({ error: 'Ficha no encontrada' }, 404);
  if (!ficha.email) return json({ error: 'La ficha no tiene correo' }, 400);

  const celular = String(ficha.datos?.celular || '').replace(/\D/g, '');
  const contrato = {
    title: `Ficha de registro · ${ficha.nombre_completo}`,
    language: 'es',
    templateId: Deno.env.get('KEYNUA_TEMPLATE') || 'keynua-peru-default',
    reference: ficha.id,
    documents: [{ name: 'Ficha_Registro_Global_Funding.pdf', base64: pdfBase64 }],
    users: [{
      name: ficha.nombre_completo,
      email: ficha.email,
      ...(celular ? { phone: celular.length === 9 ? `+51${celular}` : `+${celular}` } : {}),
      groups: ['signers'],
    }],
    flags: { chosenNotificationOptions: ['email'] },
    expirationInHours: 24 * 7,
  };

  const base = Deno.env.get('KEYNUA_BASE_URL') || 'https://api.stg.keynua.com';
  const r = await fetch(`${base}/contracts/v1`, {
    method: 'PUT',
    headers: {
      'content-type': 'application/json',
      'x-api-key': Deno.env.get('KEYNUA_API_KEY') ?? '',
      authorization: Deno.env.get('KEYNUA_TOKEN') ?? '',
    },
    body: JSON.stringify(contrato),
  });
  const resp = await r.json().catch(() => ({}));
  if (!r.ok) return json({ error: `Keynua respondió ${r.status}`, detalle: resp }, 502);

  const { error: eUpd } = await supabase.from('fichas_cliente').update({
    estado: 'en_firma',
    keynua_contract_id: resp.id ?? resp.contractId ?? null,
    keynua_estado: resp.status ?? 'pending_input',
    keynua_actualizado: new Date().toISOString(),
  }).eq('id', id);
  if (eUpd) return json({ error: eUpd.message }, 500);

  return json({ contractId: resp.id ?? resp.contractId, estado: resp.status });
});
