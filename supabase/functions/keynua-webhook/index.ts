// Recibe los avisos de Keynua y marca la ficha como firmada.
// ESQUELETO: falta confirmar con Keynua el formato exacto del webhook y cómo verificar su firma.
// Mientras tanto exige un secreto compartido en la URL (?s=KEYNUA_WEBHOOK_SECRET).
//
// Desplegar sin verificación de JWT (Keynua no envía sesión de Supabase):
//   supabase functions deploy keynua-webhook --no-verify-jwt
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

Deno.serve(async (req) => {
  const url = new URL(req.url);
  if (url.searchParams.get('s') !== Deno.env.get('KEYNUA_WEBHOOK_SECRET')) return new Response('forbidden', { status: 403 });
  // TODO: verificar la firma del webhook según la documentación de Keynua.

  const evento = await req.json().catch(() => null);
  if (!evento) return new Response('bad request', { status: 400 });

  // TODO: confirmar nombres de campos. Se asume { contractId, status } o { payload: { contractId, status } }.
  const p = evento.payload ?? evento;
  const contractId = p.contractId ?? p.id;
  const estado = p.status ?? p.state ?? evento.type;
  if (!contractId) return new Response('sin contrato', { status: 400 });

  // Función de servidor: usa la service role (nunca en el navegador).
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const cambios: Record<string, unknown> = { keynua_estado: estado, keynua_actualizado: new Date().toISOString() };
  if (['done', 'finished', 'completed', 'signed'].includes(String(estado).toLowerCase())) cambios.estado = 'firmada';
  const { error } = await admin.from('fichas_cliente').update(cambios).eq('keynua_contract_id', contractId);
  if (error) return new Response(error.message, { status: 500 });
  return new Response('ok');
});
