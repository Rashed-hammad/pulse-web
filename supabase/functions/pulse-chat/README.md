# pulse-chat

Web chat → this Edge Function → n8n Pulse Chat workflow → reply.

The function checks the Supabase session, reads the caller's `users` row via RLS, and POSTs to n8n:

```
POST <N8N_CHAT_WEBHOOK_URL>
x-pulse-secret: <N8N_CHAT_SECRET>
{ "chatInput": "...", "sessionId": "<telegram_id>", "user_id": 1, "telegram_id": 123, "source": "web" }
```

It expects `{ "reply": "..." }` back (also accepts `{ output }`, `[{ output }]` or plain text).

## Deploy

```sh
npx supabase login
npx supabase secrets set --project-ref <ref> \
  N8N_CHAT_WEBHOOK_URL=https://<n8n-host>/webhook/pulse-chat \
  N8N_CHAT_SECRET=$(openssl rand -hex 32)
npx supabase functions deploy pulse-chat --project-ref <ref>
```

Keep the secret: the same value goes into n8n.

## n8n (Pulse Chat workflow)

1. **Webhook** node: POST, path `pulse-chat`, Authentication = Header Auth
   (name `x-pulse-secret`, value = the secret), Respond = "Using 'Respond to Webhook' node".
2. **Set** node after it ("Normalize web"): `chatInput = {{ $json.body.chatInput }}`,
   `sessionId = {{ $json.body.sessionId }}`, `source = web`.
   Add the same three fields after the Telegram trigger (`chatInput` = message text or the
   Whisper transcript, `sessionId` = chat id, `source = telegram`) so both branches feed the agent the same shape.
3. Point the **AI Agent** prompt at `{{ $json.chatInput }}` and the memory node's session key at
   `{{ $json.sessionId }}`. Since web sends the Telegram chat id, both share one memory.
4. After the agent, an **IF** with condition `{{ $('Webhook').isExecuted }}` is true
   (the agent's output no longer carries `source`):
   true → **Respond to Webhook** with JSON `{ "reply": {{ JSON.stringify($json.output) }} }`;
   false → the existing Telegram send node.
