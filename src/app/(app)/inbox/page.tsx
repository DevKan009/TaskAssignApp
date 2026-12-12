import { FindTasks } from "@/components/FindTasks";
import { ImportChat } from "@/components/ImportChat";
import { SuggestionBulk, SuggestionList } from "@/components/SuggestionList";
import { TaskRow } from "@/components/TaskRow";
import { TellTaskpilot } from "@/components/TellTaskpilot";
import { aiEnabled } from "@/lib/ai/gemini";
import { requireMe } from "@/lib/auth";
import { all } from "@/lib/db.ts";
import { todayIST } from "@/lib/ist.ts";
import { listPeopleCached as listPeople } from "@/lib/cached.ts";
import { listPendingSuggestions, listRecentlyAdded } from "@/lib/queries.ts";

export const dynamic = "force-dynamic";

export default async function InboxPage() {
  const [me, people] = await Promise.all([requireMe(), listPeople()]);
  const [suggestions, added] = await Promise.all([listPendingSuggestions(me.id), listRecentlyAdded(me.id, 7)]);
  const ids = suggestions.filter((s) => s.action === "complete" && s.task_id).map((s) => s.task_id as number);
  const rows = ids.length
    ? await all<{ id: number; title: string }>(`SELECT id, title FROM tasks WHERE id IN (${ids.map(() => "?").join(",")})`, ids)
    : [];
  const titles = Object.fromEntries(rows.map((r) => [r.id, r.title]));
  const ai = aiEnabled();
  const today = todayIST();

  return (
    <div className="grid gap-8 max-w-3xl grid-cols-[minmax(0,1fr)]">
      <h1 className="text-2xl font-semibold">Inbox</h1>

      <section className="panel p-4 grid gap-3" aria-label="Import a WhatsApp chat">
        <h2 className="text-xl font-semibold">Import a WhatsApp chat</h2>
        <ImportChat ownerId={me.id} aiEnabled={ai} />
        <FindTasks aiEnabled={ai} people={people} />
      </section>

      <section className="panel p-4 grid gap-3" aria-label="Tell Taskpilot">
        <h2 className="text-xl font-semibold">Tell Taskpilot</h2>
        <TellTaskpilot aiEnabled={ai} people={people} />
      </section>

      <section id="added" className="grid gap-2 scroll-mt-20" aria-label="Recently added">
        <h2 className="text-xl font-semibold">Recently added</h2>
        {added.length === 0 ? (
          <p className="text-sm text-ink-2">Tasks extracted from chats, notes and calls in the last 7 days show up here. Open one to change it.</p>
        ) : (
          <ul className="panel">
            {added.map((t) => (
              <TaskRow key={t.id} task={t} people={people} today={today} />
            ))}
          </ul>
        )}
      </section>

      {suggestions.length > 0 && (
        <section className="grid gap-2" aria-label="To confirm">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-xl font-semibold">To confirm</h2>
            <SuggestionBulk />
          </div>
          <SuggestionList suggestions={suggestions} people={people} titles={titles} />
        </section>
      )}
    </div>
  );
}
