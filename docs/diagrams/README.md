# Taskpilot diagrams

Mermaid sources (`.mmd`) and rendered `.svg` files live next to this README.

## Deployment

Where each part runs and what crosses each edge. Chat exports are parsed in the browser; only parsed messages, text and short audio go to the server, and text passes through redact.ts before gemini.ts calls Gemini (audio cannot be redacted).

```mermaid
flowchart TB
  subgraph PHONE["User's phone"]
    WA["WhatsApp: Export chat (.zip or .txt)"]
    PB["Phone browser (Taskpilot UI)"]
  end
  subgraph LAPTOP["Laptop"]
    LB["Laptop browser (Taskpilot UI)<br/>client-side: jszip unzip, whatsapp-chat-parser, MediaRecorder"]
    LBV3["Calls: RecorderProvider, toSpeechChunks (16 kHz WAV), call-log CSV parse"]
  end
  subgraph VERCEL["Vercel (Next.js server)"]
    PROXY["proxy.ts auth guard<br/>checks db_auth and db_who cookies"]
    PAGES["Pages (server components)<br/>/, /tasks, /inbox, /log, /settings, /login"]
    ACT["Server actions<br/>actions.ts, chatActions.ts"]
    RH["Route handlers<br/>/api/messages/known<br/>/api/ai/transcribe<br/>/api/ai/extract<br/>/api/ai/capture<br/>/api/ai/call-chunk"]
    RED["redact.ts<br/>emails, links, credentials"]
    GEM["gemini.ts<br/>only module that calls Gemini"]
  end
  subgraph STORE["Database"]
    TURSO[("Turso libSQL (prod)")]
    SQLITE[("Local SQLite file data/daybook.db (dev)")]
  end
  GAPI["Google Gemini API"]

  WA -. "chat export file moved by the user (not a network call)" .-> LB
  WA -. "export file chosen on phone" .-> PB
  LB -- "HTTPS: passcode, forms, parsed messages (batches of 500), audio under 4 MB" --> PROXY
  PB -- "HTTPS: same requests" --> PROXY
  LBV3 -- "HTTPS: 16 kHz WAV chunks under 4 MB, one at a time" --> PROXY
  LB --- LBV3
  PROXY -- "allowed: cookies valid" --> PAGES
  PROXY --> ACT
  PROXY --> RH
  PAGES -- "libSQL queries" --> STORE
  ACT -- "writes: tasks, absences, messages, suggestions" --> STORE
  RH -- "reads and writes: messages, suggestions, meta" --> STORE
  TURSO ~~~ SQLITE
  RH -- "chat lines, task context (text)" --> RED
  RED -- "redacted text only" --> GEM
  RH -- "audio bytes (not redactable), including call chunks" --> GEM
  GEM -- "HTTPS: generateContent, JSON schema response" --> GAPI
  GAPI -- "transcripts, task suggestions (JSON)" --> GEM
```

Rendered: [deployment.svg](deployment.svg)

## Use cases

Employee and Employer share almost every use case; absence marking differs in the server check (own record only, or anyone for the employer). Uploading and live-recording a call both include one shared transcription use case, which uses Gemini and has no redaction step because audio cannot be redacted.

```mermaid
flowchart LR
  EMP(["Employee (Kanha)"])
  ER(["Employer (Aryan)"])
  subgraph SYS["Taskpilot"]
    direction TB
    LOGIN("Log in")
    SWITCH("Switch person")
    TASK("Create, edit or delete a task")
    DONE("Mark done or reopen")
    FILTER("Filter by person")
    CAL("View month calendar and monthly counts")
    HOL("See holidays")
    ADDHOL("Add company holiday")
    ADDP("Add person")
    ABS("Mark or unmark absent")
    IMP("Import WhatsApp chat")
    TRANS("Transcribe voice notes")
    FIND("Find tasks in chat")
    TELL("Tell Taskpilot, text or mic")
    SUGG("Accept, edit or dismiss suggestions")
    PRIV("Private conversation log")
    LOGCALL("Log a call")
    REDACT("Redact sensitive text")
    UPL("Upload call recording")
    LIVE("Record live call")
    CSV("Import call-log CSV")
    TRCALL("Transcribe call (speaker-labelled)")
  end
  GM(["Gemini (external system)"])

  EMP & ER --- LOGIN
  EMP & ER --- SWITCH
  EMP & ER --- TASK
  EMP & ER --- DONE
  EMP & ER --- FILTER
  EMP & ER --- CAL
  EMP & ER --- HOL
  EMP & ER --- ADDHOL
  EMP & ER --- ADDP
  EMP & ER --- ABS
  EMP & ER --- IMP
  EMP & ER --- TRANS
  EMP & ER --- FIND
  EMP & ER --- TELL
  EMP & ER --- SUGG
  EMP & ER --- PRIV
  EMP & ER --- LOGCALL
  EMP & ER --- UPL
  EMP & ER --- LIVE
  EMP & ER --- CSV

  FIND -. "«include»" .-> REDACT
  TELL -. "«include»" .-> REDACT
  LIVE -. "«include» same pipeline" .-> UPL
  SUGG -. "«extend» follows" .-> FIND
  TRANS --- GM
  FIND --- GM
  TELL --- GM
  TRCALL --- GM
```

Rendered: [usecase.svg](usecase.svg)

## Activity: task lifecycle

From creation to done and back to open, including where the dot is drawn, the overdue ring, and when the day turns sage.

```mermaid
flowchart TD
  S(["Start"]) --> C["Create task: New task form, day panel quick add, or accepted suggestion<br/>createTaskAction or acceptSuggestionAction"]
  C --> G["Store status open, given_on, optional due_date"]
  G --> D1{"due_date set?"}
  D1 -- "yes" --> P1["Dot drawn on due_date"]
  D1 -- "no" --> P2["Dot drawn on given_on"]
  P1 --> O["Open task: filled dot in dot colour"]
  P2 --> O
  O --> D2{"Open and due_date before today?"}
  D2 -- "yes" --> OV["Overdue: same dot with --overdue ring<br/>counted in Overdue segment"]
  D2 -- "no" --> W["Waiting"]
  OV --> M
  W --> M["User ticks the checkbox<br/>toggleTaskAction(id, true)"]
  M --> DN["status = done, done_at = now, done_by = current person"]
  DN --> H["Dot becomes hollow ring<br/>day of toISTDate(done_at) turns sage"]
  H --> D3{"Reopen?"}
  D3 -- "yes" --> R["toggleTaskAction(id, false)<br/>status = open, done_at and done_by cleared"]
  R --> D4{"Another task done that day?"}
  D4 -- "yes" --> K["Day stays sage"]
  D4 -- "no" --> U["Day returns to normal"]
  K --> O
  U --> O
  D3 -- "no" --> E(["End"])
```

Rendered: [activity-task-lifecycle.svg](activity-task-lifecycle.svg)

## Activity: WhatsApp import

Browser-side unzip and parse, dedupe against the server, batched insert, optional transcription, then task extraction and the accept, edit or dismiss review loop.

```mermaid
flowchart TD
  S(["Start"]) --> A["Phone: WhatsApp, Export chat, Include media"]
  A --> B["Upload .txt or .zip on /inbox (ImportChat)"]
  B --> C["readChatFile: jszip unzip in the browser"]
  C --> D["parseChat: whatsapp-chat-parser, classify text, voice, media, call, system, sha1 ids"]
  D --> E{"Any messages found?"}
  E -- "no" --> X1["Error: export the chat again"]
  E -- "yes" --> F["POST /api/messages/known in batches of 5000 ids"]
  F --> G["Preview: chat name, date range, total, new count, voice notes"]
  G --> H["Click Import N new messages"]
  H --> I["startImportAction creates imports row"]
  I --> J["importBatchAction, 500 per batch, INSERT OR IGNORE"]
  J --> K{"More batches?"}
  K -- "yes" --> J
  K -- "no" --> L{"Voice notes in the zip?"}
  L -- "yes" --> M["Transcribe loop: one file at a time to /api/ai/transcribe<br/>skip files over 4 MB"]
  L -- "no" --> N
  M --> N["Find tasks in chat: POST /api/ai/extract with range"]
  N --> O["Format lines, redact, chunks of 600"]
  O --> P["Gemini extractFromLines"]
  P --> Q["storeExtracted: dedupe, insert pending suggestions"]
  Q --> R["Review list: Suggested"]
  R --> T{"Per suggestion"}
  T -- "Accept" --> T1["Insert task or mark task done"]
  T -- "Edit" --> T2["Edit fields, then Accept"]
  T -- "Dismiss" --> T3["status = dismissed"]
  T2 --> T1
  T1 --> V{"More pending?"}
  T3 --> V
  V -- "yes" --> T
  V -- "no" --> Z(["End"])
```

Rendered: [activity-whatsapp-import.svg](activity-whatsapp-import.svg)

## Activity: mark absent

Day options, the 1.5 s press-and-hold with early-release cancel, and the server-side permission check in setAbsentAction.

```mermaid
flowchart TD
  S(["Start"]) --> A["Open the day in the day panel"]
  A --> B["Expand Day options, last section of the panel"]
  B --> C{"Logged in as employer?"}
  C -- "yes" --> C1["Person select shown: any person"]
  C -- "no" --> C2["Target is the logged-in person"]
  C1 --> D
  C2 --> D["Press and hold Mark absent<br/>pointer down, or Space or Enter"]
  D --> E["Fill animation runs for 1.5 s"]
  E --> F{"Released, left button or lost focus before 1.5 s?"}
  F -- "yes" --> G["Timer cancelled, nothing changes"]
  F -- "no" --> H["setAbsentAction(personId, date, absent)"]
  H --> I{"Employer, or own record?"}
  I -- "no" --> J["Error: You can only mark your own absence"]
  I -- "yes" --> K{"absent true?"}
  K -- "yes" --> L["INSERT OR IGNORE into absences"]
  K -- "no" --> M["DELETE from absences"]
  L --> N["revalidatePath: cell shows hatch and the word Absent"]
  M --> N2["revalidatePath: hatch removed"]
  G --> Z(["End"])
  J --> Z
  N --> Z
  N2 --> Z
```

Rendered: [activity-mark-absent.svg](activity-mark-absent.svg)

## Activity: call recording

Upload or live-record a call, decode to 16 kHz, cut 120 s chunks, upload them sequentially for transcription, then Find tasks in this call.

```mermaid
flowchart TD
  S(["Start"]) --> A{"Source?"}
  A -- "Add call recording" --> B["Pick audio file, participants and time (CallTools)"]
  A -- "Record a call (desktop)" --> C["RecorderProvider: getDisplayMedia plus mic mixed, MediaRecorder, auto-stop at 45 min"]
  C --> C2["Stop: blob, time = start time"]
  B --> D
  C2 --> D["runCallPipeline: toSpeechChunks decodes to 16 kHz mono"]
  D --> E{"Longer than 45 min?"}
  E -- "yes" --> X["Reject: calls longer than 45 minutes are not supported"]
  E -- "no" --> F["Cut 120 s chunks, 2 s overlap, 16-bit PCM WAV"]
  F --> F2["createCallRecordingAction inserts call row, empty transcript"]
  F2 --> G["Chunk i: POST /api/ai/call-chunk with callId, index, total, participants, previousTail"]
  G --> H["gemini.transcribeCall, append [mm:ss] Speaker: text at offset_sec + index x 118"]
  H --> I{"More chunks?"}
  I -- "yes" --> J{"Cancelled?"}
  J -- "no, Transcribing part n of N" --> G
  J -- "yes" --> Y["discardCallAction removes the partial call"]
  I -- "no" --> K["Call row holds the full transcript, audio not stored"]
  K --> L["Button: Find tasks in this call (FindCallTasks)"]
  L --> M["POST /api/ai/extract with callId"]
  M --> N["Suggestions returned inline as SuggestionRows"]
  N --> Z(["End"])
  X --> Z
  Y --> Z
```

Rendered: [activity-call-recording.svg](activity-call-recording.svg)

## Activity: call-log CSV import

Client-side CSV parse and column detection, preview, contact-to-person mapping that defaults to Ignore, then INSERT OR IGNORE by sha1 id.

```mermaid
flowchart TD
  S(["Start"]) --> A["On /log: Import call log (CSV), choose file (ImportCallLog)"]
  A --> B["parseCallLog: parseCsv handles quoted fields"]
  B --> C["Detect columns, case-insensitive: date or datetime, time, type or direction, duration, name, number"]
  C --> D{"Date and direction columns found, rows parsed?"}
  D -- "no" --> X["Error: could not find calls in that file"]
  D -- "yes" --> E["Normalise date, direction, duration (seconds or mm:ss, h:mm:ss)"]
  E --> F["Preview table"]
  F --> G["For each distinct contact name or number: default Ignore"]
  G --> H{"First name matches a Taskpilot person?"}
  H -- "yes" --> H1["Pre-select that person"]
  H -- "no" --> H2["Stay on Ignore"]
  H1 --> I["User adjusts mapping"]
  H2 --> I
  I --> J["Click import: build rows for mapped contacts only"]
  J --> K["id = sha1(owner | at | direction | duration), text = Incoming call, 3 min or Missed call"]
  K --> L["importCallLogAction in batches of 500: INSERT OR IGNORE into messages kind call"]
  L --> M["Report: Imported N calls (M already there)"]
  M --> Z(["End"])
  X --> Z
```

Rendered: [activity-calllog-import.svg](activity-calllog-import.svg)

## Sequence: login

Two-step login: passcode sets db_auth, name pick sets db_who, and proxy.ts only lets requests through when both cookies are valid.

```mermaid
sequenceDiagram
  autonumber
  actor U as Browser
  participant PX as proxy.ts
  participant LP as /login page.tsx
  participant LA as loginAction (actions.ts)
  participant CK as Cookies
  participant SP as selectPersonAction
  participant PG as page "/" (via (app)/layout)
  U->>PX: GET /
  PX-->>U: no valid db_auth and db_who, redirect to /login
  U->>LP: GET /login (excluded from proxy matcher)
  LP-->>U: passcode form
  U->>LA: POST passcode
  LA->>LA: compare with getPasscode()
  alt wrong passcode
    LA-->>U: redirect /login?error=1
  else correct
    LA->>CK: set db_auth = authToken() (httpOnly, 180 days)
    LA-->>U: redirect /login
    U->>LP: GET /login
    LP->>CK: read db_auth, compare with authToken()
    LP-->>U: name buttons from listPeople()
    U->>SP: POST person id
    SP->>SP: isAuthed(), getPerson(id)
    SP->>CK: set db_who = person id
    SP-->>U: redirect /
    U->>PX: GET /
    PX->>CK: read db_auth and db_who
    PX->>PX: db_auth equals authToken()?
    PX->>PG: NextResponse.next()
    PG->>PG: getMe(), else redirect /login
    PG-->>U: calendar page
  end
```

Rendered: [sequence-login.svg](sequence-login.svg)

## Sequence: complete a task

TaskRow updates optimistically, toggleTaskAction writes to libSQL and revalidates, and the calendar page re-renders with the day turned sage.

```mermaid
sequenceDiagram
  autonumber
  actor U as User
  participant TR as TaskRow (client)
  participant SA as toggleTaskAction (actions.ts)
  participant DB as libSQL (db.ts run)
  participant RV as revalidatePath("/", "layout")
  participant CP as CalendarPage (page.tsx)
  participant MG as MonthGrid
  U->>TR: click checkbox
  TR->>TR: setDone(!done) optimistic, dot fills
  TR->>SA: toggleTaskAction(task.id, true)
  SA->>SA: requireMe()
  SA->>DB: UPDATE tasks SET status='done', done_at, done_by, updated_at
  DB-->>SA: ok
  SA->>RV: refresh()
  SA-->>TR: { ok: true }
  Note over TR: on error the message shows in the row
  RV->>CP: re-render server components
  CP->>DB: listTasks, listHolidays, listAbsences, listMessages
  DB-->>CP: rows
  CP->>MG: buildMonth(...): done day if toISTDate(done_at) matches
  MG-->>U: day wash fades to sage, month strip counts update
```

Rendered: [sequence-complete-task.svg](sequence-complete-task.svg)

## Sequence: find tasks in chat

/api/ai/extract loads messages, redacts lines inside extractFromLines, calls Gemini per 600-line chunk, and stores deduplicated pending suggestions.

```mermaid
sequenceDiagram
  autonumber
  actor U as User
  participant UI as FindTasks (Inbox UI)
  participant RT as /api/ai/extract
  participant DB as db (libSQL)
  participant SG as suggestions.ts
  participant GM as gemini.extractFromLines
  participant RD as redact.ts
  participant GA as Gemini API
  U->>UI: Find tasks in chat (range)
  UI->>RT: POST { range }
  Note over RT: a body with { callId } takes the call-transcript variant instead (see sequence-call-recording)
  RT->>RT: getMe(), aiEnabled()
  RT->>DB: read meta last_scan (if range = since)
  RT->>DB: SELECT messages for owner in range
  RT->>RT: format lines [date time] Author: text, voice uses transcript
  loop chunks of 600 lines
    RT->>SG: loadCtx(owner, today)
    SG->>DB: people, open tasks, pending suggestions
    RT->>GM: extractFromLines(lines, ctx)
    GM->>RD: redact each line and context titles
    RD-->>GM: redacted text
    GM->>GA: generateContent (JSON schema)
    GA-->>GM: { create, complete }
    GM-->>RT: Extracted
    RT->>SG: storeExtracted(owner, ex, "whatsapp", today)
    SG->>DB: INSERT suggestions (pending), dedupe by title
  end
  RT->>DB: upsert meta last_scan
  RT-->>UI: { count, scanned }
  UI->>UI: router.refresh()
  UI-->>U: Suggested list (SuggestionList)
```

Rendered: [sequence-find-tasks.svg](sequence-find-tasks.svg)

## Sequence: Tell Taskpilot by mic

A MediaRecorder blob is posted to /api/ai/capture, sent inline to Gemini by extractFromAudio, and stored as pending suggestions with source voice.

```mermaid
sequenceDiagram
  autonumber
  actor U as User
  participant TD as TellTaskpilot (client)
  participant MR as MediaRecorder
  participant RT as /api/ai/capture
  participant GM as gemini.extractFromAudio
  participant GA as Gemini API
  participant SG as suggestions.ts
  participant DB as db (libSQL)
  U->>TD: click Record
  TD->>MR: getUserMedia, pick first supported type, start(1000)
  MR-->>TD: data chunks, auto-stop near 4 MB
  U->>TD: Stop
  MR-->>TD: audio blob and mime
  U->>TD: Find tasks
  TD->>RT: POST FormData { audio, mime, date }
  RT->>RT: getMe(), aiEnabled(), size over 4 MB gives 413
  RT->>SG: loadCtx(owner, reference date)
  SG->>DB: people, open tasks, pending
  RT->>GM: extractFromAudio(bytes, mime, ctx)
  GM->>GA: generateContent: audio inlineData plus redacted context, JSON schema
  GA-->>GM: { create, complete }
  GM-->>RT: Extracted
  RT->>SG: storeExtracted(owner, ex, "voice", ref)
  SG->>DB: INSERT suggestions (pending)
  RT-->>TD: { suggestions, titles }
  alt in the day panel (inline)
    TD-->>U: SuggestionRows under the box
  else on /inbox
    TD->>TD: router.refresh()
    TD-->>U: Suggested list
  end
```

Rendered: [sequence-tell-daybook-mic.svg](sequence-tell-daybook-mic.svg)

## Sequence: call recording

Chunked transcription through /api/ai/call-chunk and gemini.transcribeCall into [mm:ss] Speaker: text lines, then /api/ai/extract with a callId to find tasks.

```mermaid
sequenceDiagram
  autonumber
  actor U as User
  participant UI as CallTools or RecorderProvider
  participant PL as runCallPipeline (lib/audio)
  participant TC as toSpeechChunks
  participant CA as createCallRecordingAction
  participant RT as /api/ai/call-chunk
  participant GM as gemini.transcribeCall
  participant GA as Gemini API
  participant DB as db (libSQL, messages)
  participant FC as FindCallTasks
  participant EX as /api/ai/extract { callId }
  U->>UI: pick audio file, or stop a live recording
  UI->>PL: runCallPipeline({ blob, at, participants, author, signal })
  PL->>TC: toSpeechChunks(blob)
  TC->>TC: decode to 16 kHz mono, reject over 45 min
  TC-->>PL: 120 s WAV chunks, 2 s overlap
  PL->>CA: createCallRecordingAction({ id call-uuid, at, author, minutes, filename })
  CA->>DB: INSERT messages kind call, transcript empty
  loop each chunk, sequential, cancellable
    PL->>RT: POST FormData { wav, callId, index, total, participants, previousTail }
    RT->>RT: getMe(), aiEnabled(), size cap 4 MB
    RT->>DB: SELECT call row for owner
    RT->>GM: transcribeCall(wav, { participants, previousTail })
    GM->>GA: generateContent: audio wav plus speaker-label prompt, JSON schema
    GA-->>GM: { lines: [ { speaker, text, offset_sec } ] }
    GM-->>RT: lines
    RT->>DB: UPDATE transcript, lines as [mm:ss] Speaker: text, offset + index x 118
    RT-->>PL: { ok, lines }
    PL-->>UI: Transcribing part n of N
  end
  PL-->>UI: call id
  Note over PL,DB: on cancel, discardCallAction deletes the partial call row
  U->>FC: Find tasks in this call
  FC->>EX: POST { callId }
  EX->>DB: SELECT call row, transcript
  EX->>EX: rebuild lines [date time] text from [mm:ss] offsets
  EX->>GA: via extractFromLines: redacted lines, JSON schema
  GA-->>EX: { create, complete }
  EX->>DB: INSERT suggestions (source voice)
  EX-->>FC: { suggestions, titles, count }
  FC-->>U: SuggestionRows inline
```

Rendered: [sequence-call-recording.svg](sequence-call-recording.svg)

## Entity relationships

All tables from src/lib/db.ts. Relationships are logical: the DDL declares no foreign keys.

```mermaid
erDiagram
  people ||--o{ tasks : "assignee_id"
  people ||--o{ tasks : "created_by"
  people |o--o{ tasks : "done_by"
  people ||--o{ absences : "person_id"
  people ||--o{ messages : "owner_id"
  people ||--o{ imports : "owner_id"
  people ||--o{ suggestions : "owner_id"
  imports ||--o{ messages : "import_id"
  tasks |o--o{ suggestions : "task_id"
  people {
    INTEGER id PK
    TEXT name
    TEXT role "employer or employee"
    TEXT created_at
  }
  tasks {
    INTEGER id PK
    TEXT title
    TEXT notes
    INTEGER assignee_id
    INTEGER created_by
    TEXT due_date
    TEXT status "open or done"
    TEXT done_at
    INTEGER done_by
    TEXT given_on
    TEXT source "manual whatsapp voice text"
    TEXT source_ref
    TEXT created_at
    TEXT updated_at
  }
  holidays {
    INTEGER id PK
    TEXT date
    TEXT name
    TEXT kind "gazetted restricted company"
  }
  absences {
    INTEGER id PK
    INTEGER person_id "UNIQUE with date"
    TEXT date
    TEXT note
    TEXT created_at
  }
  meta {
    TEXT key PK
    TEXT value
  }
  messages {
    TEXT id PK "sha1 or call-uuid"
    INTEGER owner_id
    TEXT at
    TEXT date
    TEXT author
    TEXT text
    TEXT kind "text voice media call system"
    TEXT attachment
    TEXT transcript
    INTEGER import_id
  }
  imports {
    INTEGER id PK
    INTEGER owner_id
    TEXT filename
    TEXT chat_name
    TEXT first_at
    TEXT last_at
    INTEGER added
    TEXT created_at
  }
  suggestions {
    INTEGER id PK
    INTEGER owner_id
    TEXT action "create or complete"
    TEXT title
    TEXT notes
    TEXT assignee_name
    TEXT due_date
    INTEGER task_id
    TEXT evidence
    TEXT evidence_at
    TEXT source
    TEXT status "pending accepted dismissed"
    TEXT created_at
  }
```

Rendered: [er.svg](er.svg)
