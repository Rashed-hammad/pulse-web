# Pulse — web app

Personal fitness tracker for one user: water, meals, workouts, sleep and weight, with charts, goals and an AI chat.

It is the web front end of **Pulse**, an AI fitness agent that also runs as a **Telegram bot** built in **n8n**. The bot and this app share the same Supabase database, so anything logged in one appears in the other, and the web chat talks to the **same n8n agent** (same tools, same conversation memory) as Telegram.

## How it fits together

```
                    ┌──────────────────────── Supabase ────────────────────────┐
 Web app (this repo)│  Auth + Postgres (RLS)        Edge Function `pulse-chat` │
 React on Vercel ───┼──► read/write own rows   ┌──► verifies login, adds secret │
        │           │                          │                                │
        └── chat ───┼──────────────────────────┘                                │
                    └───────────────────────────────────┬──────────────────────┘
                                                         │ POST + x-pulse-secret
 Telegram ──► n8n "Pulse – Chat" workflow ◄──────────────┘
              AI Agent (OpenAI) + Postgres tools + Postgres chat memory
              ▲
 Apple Watch ─┘ iPhone Shortcuts → n8n webhooks → daily_energy, sleep
```

- **Database:** Supabase Postgres with row-level security; every table is limited to the signed-in user's rows.
- **Web chat:** the browser never sees the n8n URL or secret. It calls the `pulse-chat` Edge Function, which checks the Supabase session and forwards the message to the n8n webhook with a shared secret header.
- **Shared memory:** the Edge Function sends the user's Telegram chat id as the session id, so web and Telegram continue the same conversation.

## Features

- **Today:** water quick-add, calories eaten / burned / deficit, protein, sleep, weight; browse previous days
- **Week:** Mon–Sun summary with day-by-day table and comparison to last week
- **Workouts, Food, Water, Sleep, Weight:** 7 / 30 / 90-day charts, stats vs the previous period
- **Add / edit / delete** everything, with undo
- **Goals:** water, protein, deficit, BMR, target weight, sleep goal, height
- **Chat** with the Pulse agent (log or ask in plain language)
- Dark "Midnight lime" and light "Arctic light" themes
- Installable on iPhone (PWA): home-screen icon, full screen, pull-to-refresh, offline page

## Stack

Vite · React 19 · TypeScript · Tailwind CSS v4 · React Router 7 · TanStack Query 5 · supabase-js 2 · Recharts 3 · lucide-react

## Run locally

```sh
npm install
cp .env.example .env.local   # then fill in the two values
npm run dev                  # add `-- --host` to open it on a phone on the same Wi-Fi
npm run build                # type-check + production build
```

`.env.local`:

```
VITE_SUPABASE_URL=https://<project>.supabase.co
VITE_SUPABASE_ANON_KEY=<publishable key>
```

Only the **publishable** key belongs in the front end. Never put the service-role key in this project.

## Backend pieces (outside the front end)

| Piece | Where | Notes |
|---|---|---|
| Tables, RLS | Supabase | Schema summary in `CLAUDE.md` |
| Body-goal columns | `supabase/sql/2026-12-07_profile_body_goals.sql` | Run once in the Supabase SQL editor |
| `pulse-chat` Edge Function | `supabase/functions/pulse-chat/` | Secrets `N8N_CHAT_WEBHOOK_URL`, `N8N_CHAT_SECRET`; deploy + n8n wiring in its `README.md` |
| AI agent, Telegram bot, reminders, reports | n8n (self-hosted) | Not in this repo |

## Deploy

Hosted on **Vercel** from this repository (`vercel.json` handles SPA routes and caching). Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in the Vercel project's environment variables. Every push to `main` redeploys.
