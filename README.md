# Taskpilot

A shared task calendar for an employer and their team. One month at a glance: what was given, what got done, who was away.

## Run locally

```bash
npm i
cp .env.example .env.local   # optional
npm run dev
```

Open http://localhost:3000, enter the passcode (default `daybook`), then pick your name.

`npm run seed:demo` fills an empty database with demo tasks for December 2026.

## Environment variables

See `.env.example`. In short:

| Variable | Default | Purpose |
|---|---|---|
| `APP_PASSCODE` | `daybook` | Login passcode |
| `AUTH_SALT` | `daybook-salt` | Salt for the auth cookie hash |
| `PEOPLE` | `Aryan:employer,Kanha:employee` | People created on first run |
| `DATABASE_URL` | `file:./data/daybook.db` | libSQL database URL |
| `DATABASE_AUTH_TOKEN` | none | Turso auth token |
| `GEMINI_API_KEY` | none | Turns on AI: speech to text, then task extraction; extracted tasks are added straight away |
| `GEMINI_TEXT_MODELS`, `GEMINI_AUDIO_MODELS` | see `.env.example` | Fallback chains, best first. The next model is used when one is rate-limited or unavailable. Settings shows which ones your key can use |

## Deploy to Vercel with Turso

1. Create a database: `turso db create daybook`, then `turso db show daybook --url` and `turso db tokens create daybook`.
2. In Vercel, set `DATABASE_URL`, `DATABASE_AUTH_TOKEN`, `APP_PASSCODE`, `AUTH_SALT` and `GEMINI_API_KEY`.
3. Deploy. Tables and the holiday list are created on the first request.

## Notes

- Everything uses Asia/Kolkata time.
- Holidays come from `src/data/holidays-in.json` (gazetted and restricted). Add company holidays in Settings.
