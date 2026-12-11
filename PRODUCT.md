# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

delegated: Next.js (App Router, TypeScript) + Tailwind, SQLite via libSQL (local file in dev, Turso when hosted on Vercel), Gemini API for AI extraction. Chosen for zero-setup local dev and free hosting. (Inferred: the user asked Claude to take all decisions and report them afterwards.)

## Users

- **Kanha** (primary): a junior team member working for one employer (Aryan, Tilted Media). Receives tasks over WhatsApp chat, voice notes and calls; needs one place to see, log and close them, and a private record of the conversations behind them. Uses a laptop mostly, phone sometimes.
- **Aryan** (employer): assigns tasks, checks progress, marks things done. May assign other employees later; for now only Kanha is assigned.

## Product Purpose

A shared task board plus calendar between an employer and his employee. Success: both always see the same task list; nothing told on a call or chat gets lost; at month end it is obvious what was given and what got done.

## Positioning

Tasks are tied to the conversations they came from: a WhatsApp export or a voice note becomes tasks with the exact message as evidence. Extracted tasks are added straight away; a person opens one to correct it.

## Operating Context

- Source of most work: one WhatsApp chat (exported .txt/.zip, Hinglish, voice notes as .opus), Google Meet / phone calls.
- Indian central-government gazetted and restricted holidays, plus company holidays the employer adds.
- Monthly rhythm: the employer looks at a month's tasks; per-day counts are deliberately not shown.

## Capabilities and Constraints

- Weak login is acceptable (shared passcode + pick your name).
- Every task looks the same regardless of who created it (no "self-assigned" label).
- A day where any task was completed is marked done (green). Absent days can be marked, behind deliberate friction.
- Conversation log is visible only to the person who imported it.
- AI is optional. Audio is transcribed by a speech model first, then a text model extracts tasks, which are added automatically (decided 2026-12-11). Only "mark done" proposals wait for confirmation, because they turn days green. Each AI result shows which model did the work; both steps use best-first fallback chains. Free Gemini tier may use submitted content for product improvement (open decision: employer consent / paid tier).
- v3 (built): call-recording upload, live call capture on desktop Chrome, CSV call-log import. Audio cannot be redacted before Gemini; only text is.

## Evidence on Hand

- Sample chat export: `C:\Users\kanha\Downloads\TempClaudeCalenderVisualisation\WhatsApp Chat with Aryan Sir 33 Tilted\` (private; never ship into the repo).
- Earlier contact-log page: `C:\Users\kanha\Downloads\TempClaudeCalenderVisualisation\contact-calendar.html`.

## Product Principles

1. Calm over loud: status is legible at a glance but never shouty.
2. One template for every task.
3. AI adds tasks on its own, with evidence; people correct by opening the task. Marking done still needs a person.
4. Month is the unit of accounting; day is the unit of work.
