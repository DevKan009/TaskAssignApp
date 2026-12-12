import { SettingsForms, DeleteHolidayButton } from "@/components/SettingsForms";
import { aiEnabled, audioChain, ENV_HINT, resolveChain, textChain } from "@/lib/ai/gemini";
import { requireMe } from "@/lib/auth";
import { shortDate } from "@/lib/dates";
import { listPeopleCached as listPeople } from "@/lib/cached.ts";
import { listHolidays } from "@/lib/queries.ts";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const [, people, holidays] = await Promise.all([requireMe(), listPeople(), listHolidays()]);
  const company = holidays.filter((h) => h.kind === "company");

  return (
    <div className="grid gap-8 max-w-2xl">
      <h1 className="text-2xl font-semibold">Settings</h1>

      <section className="grid gap-3">
        <h2 className="text-xl font-semibold">People</h2>
        <ul className="panel">
          {people.map((p) => (
            <li key={p.id} className="flex justify-between px-3 py-2.5 border-b border-line last:border-b-0 text-sm">
              <span className="font-medium">{p.name}</span>
              <span className="text-ink-2">{p.role === "employer" ? "Employer" : "Employee"}</span>
            </li>
          ))}
        </ul>
        <SettingsForms kind="person" />
      </section>

      <section className="grid gap-3">
        <h2 className="text-xl font-semibold">Company holidays</h2>
        {company.length === 0 ? (
          <p className="text-sm text-ink-2">No company holidays yet.</p>
        ) : (
          <ul className="panel">
            {company.map((h) => (
              <li key={h.id} className="flex items-center gap-3 px-3 py-2 border-b border-line last:border-b-0 text-sm">
                <span className="text-ink-2 w-20">{shortDate(h.date)} {h.date.slice(0, 4)}</span>
                <span className="flex-1 font-medium">{h.name}</span>
                <DeleteHolidayButton id={h.id} />
              </li>
            ))}
          </ul>
        )}
        <SettingsForms kind="holiday" />
      </section>

      <section className="grid gap-2">
        <h2 className="text-xl font-semibold">AI</h2>
        {aiEnabled() ? <ModelChains /> : <p className="text-sm text-ink-2">{ENV_HINT}</p>}
      </section>

      <p className="text-sm text-ink-2">Passcode is set by the APP_PASSCODE environment variable.</p>
    </div>
  );
}

/** Each chain in the order it is tried. Models the API key cannot use are listed as unavailable. */
async function ModelChains() {
  const rows = await Promise.all(
    [
      ["Speech to text", audioChain()],
      ["Finding tasks", textChain()],
    ].map(async ([label, chain]) => {
      const live = await resolveChain(chain as string[]);
      return { label: label as string, chain: chain as string[], live: live.map((m) => m.label) };
    }),
  );
  return (
    <dl className="grid gap-1 text-sm">
      {rows.map((r) => (
        <div key={r.label} className="grid sm:grid-cols-[10rem_minmax(0,1fr)] gap-x-3">
          <dt className="text-ink-2">{r.label}</dt>
          <dd>
            {r.live.length ? r.live.join(" → ") : "No model available"}
            {r.live.length < r.chain.length && <span className="text-ink-2"> · {r.chain.length - r.live.length} not available for this key</span>}
          </dd>
        </div>
      ))}
      <p className="text-ink-2 mt-1">Tried in this order; the next one is used when a model is busy or out of free quota.</p>
    </dl>
  );
}
