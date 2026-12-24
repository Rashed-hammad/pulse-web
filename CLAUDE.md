# Pulse — web app

Personal fitness tracker web app for one user (Rashed, Beirut). It's the web front end for **Pulse**, an existing AI fitness agent on Telegram (built in n8n) that logs water, workouts, meals, sleep and weight into the same Supabase database. The bot and this app share the data: anything logged in one shows up in the other.

## Stack

- Vite + React 19 + TypeScript
- Tailwind CSS v4 (`@tailwindcss/vite`, no tailwind.config — theme tokens are in `src/index.css`)
- React Router 7, TanStack Query 5, supabase-js 2, Recharts 3, lucide-react icons
- Run: `npm run dev` (add `-- --host` to open on iPhone over Wi-Fi). Check types with `npm run build`.

## Project structure

```
src/
  main.tsx                ThemeProvider > QueryClientProvider > BrowserRouter > AuthProvider > App
  App.tsx                 routes; everything except /login is behind RequireAuth + Layout. Pages other than Today/Login are React.lazy
  index.css               Tailwind import + @theme inline color tokens (map to CSS vars)
  theme/palettes.ts       ALL colors: dark = "Midnight lime", light = "Arctic light"
  theme/ThemeProvider.tsx useTheme() → { theme, colors, setTheme, toggle }; saved in localStorage
  auth/AuthProvider.tsx   Supabase session context, useAuth()
  lib/supabase.ts         createClient(VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY)
  lib/dates.ts            todayBeirut, nowTimeBeirut, daysAgo, datesBetween, shortDate, dayLabel,
                          formatPace (sec/km → m:ss), formatMinutes (→ 7h 39m), shortTime
  lib/media.ts            scaleImage (resize → JPEG), useRecorder (MediaRecorder voice notes, 60 s cap), extFor, formatClock
  hooks/useRangeQuery.ts  7/30/90-day range state + TanStack query for start..today; { previous: true } also fetches the prior period → `prev` (for <Delta>)
  hooks/useWrite.ts       useWrite(table, fn): mutation that invalidates every query key reading that table; run(q) throws supabase errors
  components/Layout.tsx   desktop sidebar + mobile bottom nav, theme toggle, sign out
  components/ui.tsx       Card, PageHeader, Stat, RangeTabs, AddButton, rowButton, useShowMore/ShowMore, Delta (vs prev period), Card `to` (title links to a page), Skeleton/PageSkeleton, Empty, Status, useChartStyle()
  components/Toast.tsx    ToastProvider + useToast()(message, { label, run }?) — used for Saved toasts and Undo after delete/quick-add
  components/RichText.tsx minimal Markdown → React (bold, italic, code, lists) for chat replies
  components/Sheet.tsx    Sheet (bottom sheet / dialog), FormSheet (Save + two-tap Delete), Field, inputClass
  components/forms.tsx    WaterForm, MealForm, WorkoutForm, WeightForm, SleepForm (add when no entry, edit/delete when given one) + row types
  pages/                  Login, Today, Week, Workouts, Food, Water, Sleep, Weight, Chat, Settings
  hooks/useProfile.ts     useProfile() → users row (goals, target weight, sleep goal, height), query key ['profile']
supabase/functions/pulse-chat/  Edge Function (Deno): verifies session → POSTs to n8n Chat webhook with x-pulse-secret → { reply, heard? }.
                        Text = JSON; photo/voice = multipart, file in field `data`.
                        Secrets N8N_CHAT_WEBHOOK_URL, N8N_CHAT_SECRET (server-side only). Deploy + n8n steps in its README.md
```

## Conventions

- **Colors:** never hardcode hex or Tailwind palette colors (no `slate-400`, `sky-500`…). Use the theme classes: `bg-bg`, `bg-surface`, `bg-surface-2`, `border-line`, `divide-line`, `text-fg`, `text-muted`, `text-faint`, `text-accent`, `bg-accent text-on-accent`, and data colors `water`, `food`, `protein`, `sleep`, `weight`, `good`, `warn`, `bad` (opacity works: `bg-water/10`). In Recharts use `const chart = useChartStyle()` and `chart.c.<color>`. New colors go in `palettes.ts` (both themes) + `index.css`.
- **Data:** query Supabase directly with supabase-js inside TanStack Query. RLS limits every query to the user's own rows, so **don't filter by user_id** and don't send user_id on insert (it defaults to `current_user_id()`). After a mutation, invalidate the affected query keys (`['today']`, `['water', …]`, etc.).
- **Dates/times:** everything is Asia/Beirut. Use `todayBeirut()` / `nowTimeBeirut()`; `date` columns are `YYYY-MM-DD`, `time` columns `HH:MM[:SS]`.
- Today shows any past day via `?d=YYYY-MM-DD` (query key ['today', day]); forms get `defaultDate={day}`.
- Pages follow the pattern: `PageHeader` (+ `RangeTabs`) → `Status` → `Stat` grid → chart `Card`s → list `Card`. Mobile-first; must look right at phone width with the bottom nav.
- Keep UI copy short. No streaks or gamification (user dislikes them).

## Security rules

- Only the **anon/publishable** key belongs in the frontend. Never add the service_role / secret key anywhere in this project.
- Don't edit or print `.env.local` (holds `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`).
- Sign-ups are disabled in Supabase; the single user was created manually.

## Database (Supabase Postgres)

All tables have RLS: policy `own_rows` (FOR ALL TO authenticated) on `user_id = current_user_id()`; `users` has `own_profile` (SELECT) and `own_profile_update` (UPDATE) on `auth_id = auth.uid()`. `current_user_id()` is a SECURITY DEFINER function mapping `auth.uid()` → `users.id`.

```
users        id, auth_id uuid, name, telegram_id bigint, water_goal_ml (3000), protein_goal_g (130),
             deficit_goal (400), bmr_kcal (1700), created_at,
             target_weight_kg numeric(5,2) null, sleep_goal_min int (420), height_cm numeric(5,1) (170)
             ↑ added by supabase/sql/2026-12-07_profile_body_goals.sql (read via useProfile(), which falls back if missing)
water        id, user_id, date, time, ml (>0)
workouts     id, user_id, date, type, duration_min numeric(6,1), distance_km numeric(6,2), calories int,
             notes, pace_sec_per_km int GENERATED (duration_min*60/distance_km) — read-only
meals        id, user_id, date, time, food, calories int, protein_g numeric(5,1)
daily_energy user_id, date, active_kcal, resting_kcal        PK(user_id, date) — Apple Watch sync, read-only in app
sleep        user_id, date, bed_time, wake_time, sleep_minutes PK(user_id, date) — Apple Watch sync; manual add/edit in app (upsert on (user_id,date))
             ↑ user_id default added by supabase/sql/2026-12-24_sleep_manual_entry.sql
weight       user_id, date, weight_kg numeric(5,2)            PK(user_id, date) — one per day, upsert on (user_id,date)
```

Writes from the app: water, meals, workouts, weight, sleep, and goal columns on users. `user_id` has a default on water, workouts, meals, weight, sleep.
Don't change the schema or RLS from the app; suggest SQL for the user to run in the Supabase SQL editor instead.

## Related systems (not in this repo)

- **n8n** (self-hosted Docker on a Hostinger VPS) runs the Telegram bot "Pulse": AI agent with Postgres tools, voice notes (Groq Whisper, Lebanese Arabic), water reminders every 90 min, daily recap, weekly report (Sunday), weigh-in reminder Sunday 07:00. It connects to the same database as postgres (bypasses RLS) with user_id 1.
- **Web chat path** (Pulse – Chat workflow): Webhook (POST `pulse-chat`, Header Auth `x-pulse-secret`, responds via Respond to Webhook node) → Edit Fields → If (callback?) → Is Voice? → AI Agent → If `$('Webhook').isExecuted` → Respond to Webhook `{ reply }` / Telegram send. Memory session key = Telegram chat id for both, so Telegram and web share memory. Any expression on the shared path must guard `$('Telegram Trigger')` with `$('Webhook').isExecuted ? … : …` (web runs never execute the Telegram Trigger).
- **Apple Watch** data arrives via iPhone Shortcuts → n8n webhooks → `daily_energy` (23:45) and `sleep` (morning).

## Calculations

- Calories burned = active_kcal + resting_kcal from `daily_energy`. Before the 23:45 sync, estimate as bmr_kcal + workout calories and label it "est.".
- Deficit = burned − eaten. Goal = `deficit_goal`; above 750 is shown as a warning.
- Pace = seconds per km; lower is faster (pace charts use a reversed Y axis).
- BMI uses `height_cm` (default 170). Sleep goal = `sleep_goal_min` (default 420).
- Week page: Mon–Sun weeks (`?w=<monday>`); the current week compares with the same number of days of last week.

## Roadmap

- [x] Phase 1 — Supabase Auth + RLS
- [x] Phase 2 — Login, layout/navigation, Today page (+250/+500/+1L water buttons)
- [x] Phase 3 — Workouts, Food, Water, Sleep, Weight pages with charts (7/30/90 days)
- [x] Themes — Midnight lime (dark) / Arctic light (light), toggle in Settings + sidebar
- [x] Phase 4 — Add / edit / delete for water, meals, workouts and weight; goals editing in Settings (users table)
- [x] Phase 5 — AI chat page: Supabase Edge Function → n8n webhook on the Pulse chat workflow (shared secret, same tools and memory as Telegram)
- [ ] Phase 6 — Deploy (Vercel or Netlify) + PWA (installable on iPhone)

## Working style

- The user is a full-stack developer; keep explanations short and to the point.
- Run `npm run build` after changes to make sure types pass.
