// Supabase Edge Function: web chat → n8n Pulse Chat workflow.
// 1. Verifies the caller's Supabase session (JWT from supabase.functions.invoke).
// 2. Reads the caller's own users row through RLS (id, telegram_id).
// 3. POSTs the message to the n8n webhook with a shared secret header and returns { reply }.
//
// Secrets (supabase secrets set …): N8N_CHAT_WEBHOOK_URL, N8N_CHAT_SECRET.
// SUPABASE_URL and SUPABASE_ANON_KEY are provided by the platform.
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const MAX_MESSAGE = 2000;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const webhookUrl = Deno.env.get('N8N_CHAT_WEBHOOK_URL');
  const secret = Deno.env.get('N8N_CHAT_SECRET');
  if (!webhookUrl || !secret) return json({ error: 'Chat is not configured' }, 500);

  // Auth: a valid session for a user that has a users row.
  const authHeader = req.headers.get('Authorization') ?? '';
  const token = authHeader.replace(/^Bearer\s+/i, '');
  if (!token) return json({ error: 'Not signed in' }, 401);

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false },
  });
  const { data: auth, error: authError } = await supabase.auth.getUser(token);
  if (authError || !auth.user) return json({ error: 'Not signed in' }, 401);

  const { data: profile, error: profileError } = await supabase.from('users').select('id, telegram_id').single();
  if (profileError || !profile) return json({ error: 'No Pulse profile for this account' }, 403);

  // Input
  let message = '';
  try {
    message = String((await req.json())?.message ?? '').trim();
  } catch {
    return json({ error: 'Invalid JSON' }, 400);
  }
  if (!message) return json({ error: 'Empty message' }, 400);
  if (message.length > MAX_MESSAGE) return json({ error: `Message is longer than ${MAX_MESSAGE} characters` }, 400);

  // Forward to n8n. sessionId matches the Telegram chat id so both share the agent's memory.
  let res: Response;
  try {
    res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-pulse-secret': secret },
      body: JSON.stringify({
        chatInput: message,
        sessionId: profile.telegram_id ? String(profile.telegram_id) : `web-${profile.id}`,
        user_id: profile.id,
        telegram_id: profile.telegram_id,
        source: 'web',
      }),
      signal: AbortSignal.timeout(90_000),
    });
  } catch (e) {
    const timedOut = e instanceof DOMException && e.name === 'TimeoutError';
    return json({ error: timedOut ? 'Pulse took too long to answer' : 'Could not reach Pulse' }, 504);
  }

  const text = await res.text();
  if (!res.ok) {
    console.error('n8n error', res.status, text.slice(0, 500));
    return json({ error: `Pulse returned an error (${res.status})` }, 502);
  }

  // Accept { reply }, { output }, [{ output }] (n8n agent default) or plain text.
  let reply = text;
  try {
    const parsed = JSON.parse(text);
    const obj = Array.isArray(parsed) ? parsed[0] : parsed;
    reply = obj?.reply ?? obj?.output ?? obj?.text ?? text;
  } catch {
    /* plain text body */
  }
  reply = String(reply).trim();
  if (!reply) return json({ error: 'Pulse sent an empty reply' }, 502);

  return json({ reply });
});
