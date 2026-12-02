// Elimina la cuenta de la persona que llama (derecho de cancelación, LFPDPPP / MASVS-PRIVACY).
// La base de datos borra en cascada perfil, favoritos y respuestas; foro y donativos quedan sin dueño.
import { createClient } from 'npm:@supabase/supabase-js@2.119.2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
};

function json(status: number, body: Record<string, unknown>) {
  return Response.json(body, { status, headers: { ...cors, 'Cache-Control': 'no-store' } });
}

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (request.method !== 'POST') return json(405, { error: 'Usa POST.' });

  const token = request.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return json(401, { error: 'Inicia sesión.' });

  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) return json(503, { error: 'Servicio no configurado.' });

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return json(401, { error: 'La sesión ya no es válida.' });

  const { error: deleteError } = await admin.auth.admin.deleteUser(data.user.id);
  if (deleteError) return json(503, { error: 'No se pudo eliminar la cuenta. Inténtalo más tarde.' });
  return json(200, { deleted: true });
});
