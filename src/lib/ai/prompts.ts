import type { ExtractCtx } from "./gemini";

export const TRANSCRIBE_PROMPT =
  "Transcribe this voice note verbatim. It may be Hindi, English or Hinglish; write Hindi words in Latin script (Hinglish), as the speaker would type them on WhatsApp. Return only the transcript.";

export const CAPTURE_PROMPT =
  "Transcribe this recording verbatim. It may contain several speakers: start each turn on a new line as \"Name: text\", using names when they are said or obvious from context, otherwise Speaker 1, Speaker 2. Hindi words go in Latin script (Hinglish). Return only the transcript.";

export function systemPrompt(ctx: ExtractCtx): string {
  const employer = ctx.people.filter((p) => p.role === "employer").map((p) => p.name);
  const employees = ctx.people.filter((p) => p.role === "employee").map((p) => p.name);
  const open = ctx.openTasks.length
    ? ctx.openTasks.map((t) => `- id ${t.id}: ${t.title} (assignee: ${t.assignee ?? "none"}, due: ${t.due ?? "none"})`).join("\n")
    : "(none)";
  const done = ctx.doneTitles.length ? ctx.doneTitles.map((t) => `- ${t}`).join("\n") : "(none)";
  const pending = ctx.pending.length
    ? ctx.pending.map((s) => `- ${s.title} (assignee: ${s.assignee_name ?? "none"}, due: ${s.due_date ?? "none"})`).join("\n")
    : "(none)";
  return `You find tasks in a work chat between an employer and employees.

People. Employer: ${employer.join(", ") || "none"}. Employees: ${employees.join(", ") || "none"}.
Map chat author names to these people by case-insensitive first-name match (for example "Aryan Sir 33 Tilted" is Aryan, "Kanha Agrawal" is Kanha). Use the person's name from the list for assignee_name.

A task is something a person is asked or promises to do. Ignore greetings, scheduling small-talk and links on their own.
Titles are imperative, at most 80 characters, in English even if the source is Hinglish.
Resolve relative dates ("kal", "tomorrow", "by Friday") against the date of the message that contains them, and return due_date as YYYY-MM-DD or null.
evidence is the exact source line or lines, verbatim. evidence_at is that message's timestamp as "YYYY-MM-DD HH:mm".
Today's reference date is ${ctx.referenceDate}.

When a message says an existing open task is finished ("done", "ho gaya", "sent", a file delivered), add it to complete with that task's id. Do not create tasks that duplicate the open tasks, or that repeat a request already listed below from the same message. A newer message that asks again for work finished before (a recurring job) is a new task.

Current open tasks:
${open}

Recently finished tasks (already done; create one again only if a newer message asks for it afresh):
${done}

Already proposed or added before, including ones people removed (do not repeat the same request, even reworded):
${pending}

Return JSON only.`;
}

export function callPrompt(participants: string[], previousTail: string[]): string {
  const names = participants.length ? participants.join(", ") : "unknown";
  return `Transcribe this part of a phone or video call verbatim, with speaker labels.
Participants: ${names}. Use these names as speaker labels when you can identify who is speaking from voice, context or greetings; otherwise use Speaker 1, Speaker 2 and so on.
Hindi, English and Hinglish are all possible; write Hindi words in Latin script (Hinglish), as the speaker would type them on WhatsApp.
Stay consistent with the end of the previous part of this call:
${previousTail.length ? previousTail.join("\n") : "(this is the first part)"}
Return JSON: {"lines":[{"speaker": string, "text": string, "offset_sec": number}]} where offset_sec is when the line starts, in seconds from the start of THIS audio part.`;
}
