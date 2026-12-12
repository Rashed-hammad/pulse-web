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

## Photos and voice notes

The app sends these as multipart to the function. The function checks them (image/* or audio/*, 10 MB max)
and forwards them to n8n as **multipart/form-data**:

```
chatInput  caption, or empty for voice notes
sessionId, user_id, telegram_id, source=web
type       text | photo | voice
data       the file (JPEG ≤1600px, or webm/opus from Chrome, m4a/aac from Safari; ≤60 s)
```

Text-only messages are still sent as JSON (`type: "text"`), so the existing path doesn't change.
In both cases fields land in `$json.body.*`.

n8n changes:

1. **Webhook**: nothing to change for multipart. Leave "Field Name for Binary Data" empty, so the file
   arrives as binary property **`data`**, which is the same name Telegram's **Get File** outputs.
2. **Edit Fields (web)**: keep binary data (the Set node's "Include Binary File" option / include other
   input fields) and set the same voice/photo flags as the Telegram Set node from `{{ $json.body.type }}`.
3. **Is Voice? / photo branch**: for web runs, skip **Get File** and go straight into the transcribe node /
   image analysis node, e.g. an If `{{ $('Webhook').isExecuted }}` before Get File. Both read binary `data`.
4. **Respond to Webhook**: also return the transcript so the app can show "🎙️ Heard: …":
   ```
   {
     "reply": {{ JSON.stringify($json.output) }},
     "heard": {{ JSON.stringify($('Transcribe').isExecuted ? $('Transcribe').item.json.text : '') }}
   }
   ```
   (Use your transcribe node's name and output field.)
