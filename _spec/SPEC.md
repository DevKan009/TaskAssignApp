# Daybook — build spec (v1 + v2)

## Scaffolding (exact steps)
- `create-next-app` refuses a non-empty folder. Run: `npx create-next-app@latest D:\TaskTool\_scaffold --ts --tailwind --eslint --app --src-dir --use-npm --import-alias "@/*" --yes`, then move ALL its contents (incl. dotfiles) up into `D:\TaskTool` and delete `_scaffold`. Use absolute paths.
- Read `node_modules/next/package.json`: if major ≥ 16 the request guard file is `src/proxy.ts` (export `proxy`), else `src/middleware.ts`. Read the bundled docs in `node_modules/next/dist/docs/` if present when an API differs from what you know.
- `next.config.ts`: `serverExternalPackages: ["@libsql/client", "libsql"]`.

Every decision here is final. If something is unspecified, choose the simplest option and LIST it under "Open questions / assumptions" in your final report. Do not redesign, rename, or add features that are not listed.

App name shown in UI: **Daybook**. Project root: `D:\TaskTool` (create the Next.js app directly in this folder; it already contains `PRODUCT.md`, `_spec/`, `gemini-output/` — keep them).

## Stack (fixed)
- Next.js latest (App Router, TypeScript, `src/` dir, ESLint), Tailwind CSS v4. Package manager: npm.
- DB: `@libsql/client`. `DATABASE_URL` default `file:./data/daybook.db` (create `data/` and gitignore it), optional `DATABASE_AUTH_TOKEN` (Turso). Raw SQL, no ORM. One `src/lib/db.ts` with `getDb()` that lazily runs idempotent `CREATE TABLE IF NOT EXISTS` + holiday seed (insert only if holidays table empty) once per process.
- Libraries allowed: `date-fns`, `lucide-react`, `zod`, `jszip`, `whatsapp-chat-parser`, `@google/genai`. Nothing else without listing it in the report. No component kit.
- Server actions / route handlers for all writes. All pages are server components that read DB directly, with small client components for interactivity. `export const dynamic = "force-dynamic"` where needed.
- Timezone: everything is Asia/Kolkata. Store dates as `YYYY-MM-DD` text, timestamps as ISO text. Write one helper `todayIST()` and `toISTDate(iso)`.

## Auth (weak, on purpose)
- `APP_PASSCODE` env (default `daybook` when unset, log a console warning).
- `/login`: passcode field → then pick your name from `people` (buttons). Sets httpOnly cookies: `db_auth` = SHA-256 hex of passcode + `AUTH_SALT` env (default "daybook-salt"), `db_who` = person id. 180-day expiry.
- `middleware.ts` redirects to `/login` when `db_auth` is missing/wrong (compare in middleware using Web Crypto). `/login` and static assets excluded.
- Top bar shows current person name; clicking it → "Switch person" (clears `db_who`, back to name picker).
- People seed (insert if `people` empty): from env `PEOPLE` default `"Aryan:employer,Kanha:employee"`. Settings page lets you add a person (name + role).

## Data model
```
people(id INTEGER PK, name TEXT, role TEXT CHECK(role IN ('employer','employee')), created_at TEXT)
tasks(id INTEGER PK, title TEXT NOT NULL, notes TEXT, assignee_id INT, created_by INT, due_date TEXT NULL,
      status TEXT CHECK(status IN ('open','done')) DEFAULT 'open', done_at TEXT NULL, done_by INT NULL,
      given_on TEXT NOT NULL /* IST date the task was given: today for manual, evidence date for AI-accepted */,
      source TEXT DEFAULT 'manual' CHECK(source IN ('manual','whatsapp','voice','text')), source_ref TEXT NULL,
      created_at TEXT, updated_at TEXT)
holidays(id INTEGER PK, date TEXT, name TEXT, kind TEXT CHECK(kind IN ('gazetted','restricted','company')))
absences(id INTEGER PK, person_id INT, date TEXT, note TEXT, created_at TEXT, UNIQUE(person_id,date))
-- v2:
meta(key TEXT PK, value TEXT)
messages(id TEXT PK /* sha1 of owner|at|author|text|n where n = occurrence index of identical tuples within the file */, owner_id INT, at TEXT, date TEXT, author TEXT,
         text TEXT, kind TEXT CHECK(kind IN ('text','voice','media','call','system')), attachment TEXT NULL,
         transcript TEXT NULL, import_id INT)
imports(id INTEGER PK, owner_id INT, filename TEXT, chat_name TEXT, first_at TEXT, last_at TEXT, added INT, created_at TEXT)
suggestions(id INTEGER PK, owner_id INT, action TEXT CHECK(action IN ('create','complete')), title TEXT, notes TEXT,
         assignee_name TEXT, due_date TEXT NULL, task_id INT NULL, evidence TEXT, evidence_at TEXT,
         source TEXT, status TEXT CHECK(status IN ('pending','accepted','dismissed')) DEFAULT 'pending', created_at TEXT)
```
Holiday seed: `_spec/holidays-in.json` → copy to `src/data/holidays-in.json` and seed from it.

## Product rules (fixed)
1. **One task template everywhere.** Never show "self-assigned", "created by me", or source badges in lists. Source/creator appear only inside the task's expanded detail as one muted line ("Added by Kanha · from WhatsApp, 12 Dec").
2. Anyone can create a task for any person, edit it, mark done / reopen. Done stores `done_at` (now) and `done_by`.
3. **Done day:** a calendar day is "done" (sage) if ANY task has `toISTDate(done_at)` equal to that day — for the person filter in view.
4. **Task dots** sit on the task's `due_date`; tasks without due date sit on `given_on`. Dots are small (6px) circles in the dot colour. Max 5 dots per cell, no number, no "+n". A done task's dot is drawn hollow (1.5px ring) in the same colour. Overdue open task (due < today): same dot with ring colour `--overdue`. Nothing else.
5. **No per-day counts anywhere.** Counts exist only in the monthly strip (below).
6. **Absent:** only for the logged-in person's own record, or for any person if logged in as employer. Hidden: in the day panel, a collapsed `<details>` at the very bottom labelled "Day options". Inside: button "Mark absent" that requires **press-and-hold for 1.5s** (a fill animation shows progress; releasing early cancels; keyboard: hold Space/Enter). When absent, the same place shows "Remove absent mark" (also hold). Absent cells show the hatch pattern + the word "Absent" in muted text.
7. **Person filter:** calendar & tasks pages have a person select (default: current person if employee; "Everyone" if employer). Dots, done-days, absences and counts follow it.
8. Holidays: gazetted + company → ochre wash on the cell + name in ochre small text (1 line, truncated). Restricted → name only, muted ochre, no wash. Sunday cells get a faint tint.

## Visual system (fixed — follow exactly)
Use the scene: a laptop in a lit office/home during the day, sometimes a phone. Light theme primary; also implement dark via `prefers-color-scheme` using the dark token column.

Tokens (CSS variables in `globals.css`, exposed to Tailwind v4 via `@theme inline`):
| token | light | dark | use |
|---|---|---|---|
| --ground | #ECEEE8 | #171B18 | page background |
| --surface | #F7F8F4 | #1F2420 | panels, cells |
| --surface-2 | #E3E6DE | #272D28 | hover, inputs, outside-month cells |
| --line | #D2D6CC | #343B35 | hairlines (1px) |
| --ink | #1C221E | #E7EAE4 | text |
| --ink-2 | #56615A | #A3ADA5 | secondary text (must stay ≥4.5:1 on surface) |
| --shell | #26332B | #0F1311 | top bar background (deep forest) |
| --shell-ink | #E9EDE6 | #E9EDE6 | text on shell |
| --dot | #7A5C8E | #B49AC6 | task dots (muted amethyst) |
| --done | #DCE7D2 | #2A3A2A | done-day wash |
| --done-ink | #3F6A3E | #9CC49A | done-day date numeral + checkmarks |
| --holiday | #F1E5C8 | #3A3222 | holiday wash |
| --holiday-ink | #8A5F12 | #D9B46A | holiday name |
| --overdue | #A4553A | #D98C6E | overdue ring only |
| --convo | #4C6A85 | #8FB0CC | conversation tick (v2) |
| --focus | #7A5C8E | #B49AC6 | focus ring |
Absent hatch: `repeating-linear-gradient(135deg, var(--line) 0 1px, transparent 1px 7px)`.
Done-day + holiday: done wins the wash, holiday name still shows.

Type: one family, **Public Sans** via `next/font/google` (weights 400, 500, 600). `font-variant-numeric: tabular-nums` on all dates, numbers, the strip. Scale (rem): 0.75 / 0.8125 / 0.875 / 1 / 1.25 / 1.5. No other fonts. No uppercase tracked eyebrow labels above headings. Theme `::selection` (dot colour at 25% alpha), caret-color `--dot`, focus-visible ring 2px `--focus` offset 2px, thin scrollbars tinted `--line`.

Icons: `lucide-react` only, 16px, stroke 1.75. No emoji.

Radii: 6px controls, 8px panels. Shadows: none except the mobile bottom sheet (0 -4px 16px rgba(0,0,0,.08)). No gradients, no glass, no colored side-bars on boxes, no cards-in-cards.

Motion: 150–200ms ease-out on hover/state only. Checking a task: the dot fills/empties with a 180ms transition; when a day becomes done, its wash fades in 200ms. Respect `prefers-reduced-motion`.

### Signature: the month strip
Above the calendar grid, a single horizontal strip that reads like a printed ticket/chart header: one row of labelled segments separated by 1px vertical rules, on `--surface` with 1px `--line` border, 8px radius. Segments: `[‹] December 2026 [›]` | `Given 14` | `Done 9` | `Open 5` | `Overdue 1` (only if >0) | `Absent 1` (only if >0) | `Holidays 2`. Each segment: label in 0.75rem `--ink-2`, value in 1.25rem 600 tabular `--ink`. Month counts = tasks whose dot-date (due_date ?? given_on) falls in the month (Given), of those status done (Done), open, overdue; absences in month; gazetted+company holidays in month. On mobile the strip scrolls horizontally inside itself (no page scroll) with the month name segment sticky-left.

### Layout
- Top bar (48px, `--shell`): left "Daybook" (600). Nav links: Calendar, Tasks, Inbox (v2), Log (v2), Settings. Right: current person name (button → switch). Active nav: `--shell-ink` with 2px underline in `--dot`. On < 640px, nav becomes icons + labels in a bottom tab bar (56px, `--surface`, top hairline).
- `/` Calendar: container max-width 1280px, 24px padding (16px mobile). Row 1: month strip + person select at right. Row 2: grid (flex 1) + day panel (360px) side by side ≥ 1024px. Below 1024px the day panel stacks under the grid. Week starts Monday. Weekday header: Mon…Sun, 0.75rem `--ink-2`.
- Day cell (desktop min-height 104px, mobile 56px square-ish): date numeral top-left (0.875rem, 500); holiday name under it (0.75rem, 1 line, truncate, hidden on mobile — mobile shows a 4px ochre bar at top instead); dots row bottom-left (gap 4px); conversation tick (v2) bottom-right: 10px × 2px rounded bar `--convo`. States: today = numeral in a 22px circle filled `--ink` with `--surface` text; selected = 1.5px `--ink` inset outline; outside month = `--surface-2`, numerals `--ink-2`, no dots shown; hover = `--surface-2`. Cells are buttons (keyboard: arrows move selection, Enter selects). Grid lines are 1px `--line` (use gap:1px on a `--line` background).
- Day panel: heading "Friday, 11 December" (1.25rem 600) + holiday name line if any + "Absent" line if absent. Section "Tasks" listing the tasks whose dot-date is this day + tasks completed on this day (deduped), each using the shared TaskRow. Then the quick-add form: one input "Add a task for this day…" + assignee select (default current person unless employer → default Kanha/first employee) + Add button; due_date = the selected day. v2 adds "Conversation" section (owner only) and the "Tell Daybook" capture box. "Day options" `<details>` last.
- Empty day panel: "Nothing on this day." in `--ink-2`, plus the quick-add form.
- `/tasks`: person select + segmented control [Open | Done | All]. List grouped by month of dot-date (heading "December 2026"), newest first for Done, soonest due first for Open (no-due-date tasks at the end, group "No due date"). Same TaskRow. Top: "New task" inline form (title, notes optional, assignee, due date).
- TaskRow (the one template): 20px round checkbox (custom-drawn: ring `--line`, checked = filled `--done-ink` with white check) · title (0.875rem 500; done = `--ink-2` with line-through) · right side: due date "12 Dec" tabular `--ink-2` (overdue → `--overdue`) · assignee initials in a 22px circle `--surface-2` 0.6875rem. Click title → expands inline: editable title, notes textarea, assignee select, due date input, Save/Cancel, Delete (text button, `--overdue` colour, confirm via second click "Click again to delete" within 3s), and the muted provenance line.
- `/settings`: People (list + add), Company holidays (list + add date/name + delete), "Passcode is set by the APP_PASSCODE environment variable" note.

### Copy
Plain, short, sentence case. Buttons say their action: "Add task", "Save", "Mark absent", "Import chat", "Find tasks", "Accept", "Dismiss". Errors say what happened and what to do.

## v2 — conversations + AI

### Import (/inbox, top section "Import a WhatsApp chat")
- File input accepting `.txt` or `.zip` (WhatsApp "Export chat" output). Parse **in the browser**: unzip with `jszip`, find the `.txt`, parse with `whatsapp-chat-parser` (`parseString(text, { parseAttachments: true })`). Date format in the sample is `M/D/YY, HH:mm - Name: text` (US order); let the library detect; if detection is ambiguous, pass `daysFirst: false`.
- Classify kind: attachment ending .opus/.m4a/.ogg/.mp3/.aac → `voice`; other attachments → `media`; text matching /missed (voice|video) call|voice call|video call/i → `call`; author missing → `system`; else `text`. Strip `<This message was edited>`.
- Show preview: chat name (from filename), date range, total messages, how many are new (POST ids to `/api/messages/known` which returns which ids exist), voice note count. Button "Import N new messages" → POST in batches of 500 to a server action that inserts with `INSERT OR IGNORE`, owner = current person. Record an `imports` row.
- After import, if zip contained voice notes: show "Transcribe 12 voice notes" button. Client loops one file at a time: POST FormData(file, messageId) to `/api/ai/transcribe` → server sends audio inline to Gemini (mime from extension: opus → `audio/ogg`), prompt: "Transcribe this voice note verbatim. It may be Hindi, English or Hinglish; write Hindi words in Latin script (Hinglish), as the speaker would type them on WhatsApp. Return only the transcript." Save to `messages.transcript`. Show progress "4 of 12". Skip files > 4 MB with a notice (Vercel rejects request bodies over ~4.5 MB). Same 4 MB cap for mic recordings / uploads in Tell Daybook (stop recording automatically near the cap).

### Find tasks (/inbox)
- Button "Find tasks in chat" with a range select: "Since last scan" (default; store last scanned `at` in a `meta(key,value)` table), "Last 7 days", "Last 30 days", "All".
- Server route `/api/ai/extract`: load messages in range for owner (use transcript for voice), format lines `[YYYY-MM-DD HH:mm] Author: text`. Chunk at ~600 lines. For each chunk call Gemini with `responseMimeType: "application/json"` and a `responseSchema`:
  `{ create: [{title, notes, assignee_name, due_date|null, evidence, evidence_at}], complete: [{task_id, evidence, evidence_at}] }`.
  System prompt (put in `src/lib/ai/prompts.ts`): the employer is the people row with role employer; employees listed by name; map chat author names to people by case-insensitive first-name match (e.g. "Aryan Sir 33 Tilted" → Aryan, "Kanha Agrawal" → Kanha). A task is something a person is asked or promises to do. Ignore greetings, scheduling small-talk, links alone. Titles imperative, ≤ 80 chars, in English even if the source is Hinglish. Resolve relative dates ("kal", "tomorrow", "by Friday") against the message date. Evidence = the exact source line(s), verbatim. Provide the list of current OPEN tasks (id, title, assignee, due) so the model can propose `complete` when a message says it's done ("done", "ho gaya", "sent", file delivered), and must not duplicate existing open tasks.
- Also pass current PENDING suggestions so a rescan does not duplicate them.
- **Redaction before ANY Gemini call** (`src/lib/ai/redact.ts`): replace emails with `[email]`, URLs with `[link: host]`, and any line/segment that looks like a credential (contains password/pass/pwd/otp/pin/username/login/cpanel followed by a value, or a token-like string ≥ 12 chars mixing letters+digits+symbols) with `[credential hidden]`. Unit-test it with a few strings in a tiny node script in `_spec/`.
- Insert results into `suggestions` (pending). Return count. Accepting a create-suggestion sets `given_on = toISTDate(evidence_at)`.
- Model: env `GEMINI_MODEL`, default `gemini-flash-latest`. Key: `GEMINI_API_KEY`. If no key: every AI control is disabled with one muted line "Add GEMINI_API_KEY to .env.local to turn on AI." Handle 429 with a clear error "Gemini free-tier limit reached, try again in a minute."

### Suggestions list (/inbox main section "Suggested")
- Each pending suggestion renders with the SAME TaskRow look (unchecked, dot colour) plus below it, muted: the evidence quote (italic, 0.8125rem, max 3 lines) + its date. Actions right: "Accept", "Edit" (expands TaskRow edit fields prefilled, then Accept), "Dismiss". Complete-suggestions render as "Mark done: <task title>" with evidence. Toolbar: "Accept all" / "Dismiss all".
- Accept create → insert task (source from suggestion, source_ref = evidence_at, created_by = current person). Accept complete → mark that task done with done_at = evidence_at (so the right day turns green).
- Empty state: "No suggestions. Import a chat or tell Daybook what you were asked."

### Tell Daybook (quick capture) — on /inbox and in the calendar day panel
- Textarea "Paste or type what you were told…" + mic button (MediaRecorder: pick the first of `audio/ogg;codecs=opus`, `audio/mp4`, `audio/webm;codecs=opus`, `audio/webm` that `MediaRecorder.isTypeSupported` accepts and send the real MIME type (strip `;codecs=…` when passing to Gemini); show elapsed seconds while recording; stop button) + "Find tasks" button. POST to `/api/ai/capture` with text or audio (FormData). Server: if audio, send inline to Gemini with the same extraction schema and a prompt that says the audio may contain several speakers and to attribute instructions by speaker using names if said; reference date = today, or the selected day when used from the calendar panel. Results → suggestions (source `voice` or `text`). Then route the user to the Suggested list (in the day panel, show them inline under the box).

### Log a call (manual) — v2
- In the day panel's Conversation section (owner only): small form "Log a call": time, duration (min), with whom (person select), note. Saved as a `messages` row kind `call`, author = selected person name, text = note. (Importing phone call-log spreadsheets and call recordings is deferred to v3.)

### Log (/log) — private to owner
- Calendar-like month view reusing the same grid component but cells show only the conversation tick (and holiday). Day panel lists that day's messages: time (tabular, `--ink-2`), author first name, text (voice → "Voice note" + transcript if any; media → attachment filename muted; call → "Call"). Also in `/` calendar: owner sees the convo tick and a collapsed "Conversation (23)" section in the day panel. Non-owners never see either.
- Messages are only ever queried with `owner_id = current person`.

## Engineering rules
- Keep components small; shared: `MonthGrid`, `MonthStrip`, `DayPanel`, `TaskRow`, `PersonSelect`, `HoldButton`.
- All server inputs validated with zod.
- `.env.example` with every env var + comments. `.gitignore` includes `data/`, `.env*.local`.
- `README.md`: run locally (npm i, npm run dev), env vars, deploy to Vercel + Turso (create db, set DATABASE_URL/DATABASE_AUTH_TOKEN, APP_PASSCODE, GEMINI_API_KEY), WhatsApp export steps (phone: chat → ⋮ → More → Export chat → Include media → save .zip → upload), privacy note about Gemini free tier.
- `npm run seed:demo`: inserts ~15 realistic demo tasks for December 2026 for Kanha (video edits, Meta ads, website copy etc.), some done on various days, one overdue, one absence — into the CURRENT db, only when tasks table is empty. Used for screenshots.
- Never copy anything from `C:\Users\kanha\Downloads\...` into the repo. You may READ the sample chat at `C:\Users\kanha\Downloads\TempClaudeCalenderVisualisation\WhatsApp Chat with Aryan Sir 33 Tilted\WhatsApp Chat with Aryan Sir 33 Tilted.txt` to test the parser (e.g. a small node script in `_spec/` that prints counts only).
- Must pass `npm run build` and `npm run lint` with zero errors.

## v3 — calls (recordings, live call capture, call-log import)

All v3 UI lives in the existing places: the day panel's "Conversation" section (owner only) and `/log`. No new nav item. Same visual system, same TaskRow/SuggestionRow.

### Shared audio pipeline (client, `src/lib/audio/`)
- `toSpeechChunks(blob)`: decode with `new OfflineAudioContext(1, 1, 16000).decodeAudioData(arrayBuffer)` (resamples to 16 kHz), downmix to mono Float32, split into 120 s chunks (overlap 2 s), encode each as 16-bit PCM WAV (~3.8 MB, under the 4 MB cap). Reject input longer than 45 min with: "Calls longer than 45 minutes aren't supported yet. Trim the recording and try again." Release buffers after encoding.
- Upload each chunk sequentially to `/api/ai/call-chunk` (FormData: wav, callId, index, total, participants JSON, previousTail = last 6 transcript lines). Show progress "Transcribing part 3 of 11". Allow cancel.
- Server `call-chunk`: `gemini.transcribeCall(wav, ctx)` → prompt: transcribe verbatim with speaker labels `Name: text`, using participant names when identifiable from voice/context/greetings, else `Speaker 1/2…`, stay consistent with `previousTail`; Hinglish in Latin script; return JSON `{lines:[{speaker, text, offset_sec}]}` via responseSchema. Server appends to the call's transcript (offset_sec + index*118).

### A. Upload a call recording
- In Conversation section and on `/log` day panel: "Add call recording" button → file input (accept audio/*: m4a, mp3, ogg, opus, wav, webm, aac) + "Who was on the call" multi-select (people, default: current person + employer) + time (default file lastModified time in IST, editable) → runs the pipeline.
- Stored as one `messages` row kind `call` (id `call-<uuid>`, at = chosen time, author = other participant's name, text = "Call recording, N min", attachment = original filename, transcript = speaker-labelled lines joined by `\n`). The original audio is NOT stored (say so in UI: "The recording stays on your computer; only the transcript is saved.").
- After transcription: button "Find tasks in this call" → `/api/ai/extract` variant using the transcript lines (prefix `[date time+offset] Speaker: text`) → suggestions (source `voice`, evidence = the speaker line(s), evidence_at = call time + offset). Show results inline as SuggestionRows.

### B. Record a call live (Google Meet / any call on the laptop)
- Button "Record a call" (desktop Chrome/Edge only; hide when `navigator.mediaDevices.getDisplayMedia` is missing, and on mobile widths). Flow: explainer line "Choose the Meet tab and tick 'Share tab audio'. Your mic is recorded too." → `getDisplayMedia({video:true, audio:true})` (stop & discard the video track immediately) + `getUserMedia({audio:{echoCancellation:true}})` → mix both via AudioContext → `MediaStreamAudioDestinationNode` → MediaRecorder (first supported of `audio/webm;codecs=opus`, `audio/ogg;codecs=opus`), 24 kbps. If the tab has no audio track, continue mic-only and show "No tab audio — only your mic is being recorded."
- While recording: a small fixed bar at the bottom-right of the viewport (`--shell` background, `--shell-ink` text): red-free — use `--dot` pulsing 8px dot, elapsed mm:ss, "Stop" button. Persists across in-app navigation (mount in the (app) layout via a context provider). Auto-stop at 45 min.
- On stop → same pipeline as A with time = start time. Warn before leaving the page (beforeunload) while recording or transcribing.

### C. Import a phone call log (CSV)
- On `/log`: "Import call log (CSV)". Parse client-side (no new library: split lines, handle quoted fields). Detect columns case-insensitively: date / datetime / time; type|direction (incoming|outgoing|missed|rejected or I/O/M); duration (seconds, or `mm:ss`/`h:mm:ss`); name|contact; number|phone. Preview table (first 10 rows) + a mapping step: for each distinct contact name/number, select which Daybook person it is or "Ignore" (default Ignore; auto-select when the first name matches a person). Only mapped rows import.
- Stored as `messages` kind `call`, author = mapped person name, text = "Incoming call, 3 min" / "Outgoing call, 12 min" / "Missed call"; id = sha1(owner|at|direction|duration). `INSERT OR IGNORE`. They show as convo ticks and in day lists like other calls.

### Tests to run
- `_spec/test-wav.mjs`: unit-test the WAV encoder + chunk boundaries with a synthetic Float32 sine (no browser) — print chunk count/sizes for 10 min @16 kHz.
- `_spec/test-calllog.mjs`: run the CSV parser on 3 inline samples (two header styles + mm:ss durations) and print parsed rows.
- Verify the disabled-AI state for A and B (no key here), and do one CSV import through the UI with a synthetic CSV in `_spec/` (delete after).
