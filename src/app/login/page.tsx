import { cookies } from "next/headers";
import { loginAction, selectPersonAction } from "@/lib/actions";
import { AUTH_COOKIE, authToken } from "@/lib/authhash";
import { listPeople } from "@/lib/queries.ts";

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const jar = await cookies();
  const authed = jar.get(AUTH_COOKIE)?.value === (await authToken());
  const people = authed ? await listPeople() : [];

  return (
    <main className="flex-1 grid place-items-center px-4 py-12">
      <div className="panel w-full max-w-sm p-6 grid gap-5">
        <h1 className="text-2xl font-semibold">Taskpilot</h1>
        {!authed ? (
          <form action={loginAction} className="grid gap-3">
            <label className="grid gap-1 text-sm text-ink-2">
              Passcode
              <input name="passcode" type="password" autoFocus required autoComplete="current-password" className="field text-ink" />
            </label>
            {sp.error && <p className="text-sm text-overdue">That passcode is not right. Check it and try again.</p>}
            <button type="submit" className="btn btn-primary">
              Continue
            </button>
          </form>
        ) : (
          <div className="grid gap-3">
            <p className="text-sm text-ink-2">Who is using Taskpilot?</p>
            {people.map((p) => (
              <form key={p.id} action={selectPersonAction}>
                <input type="hidden" name="person" value={p.id} />
                <button type="submit" className="btn w-full justify-between">
                  <span>{p.name}</span>
                  <span className="text-ink-2 font-normal">{p.role === "employer" ? "Employer" : "Employee"}</span>
                </button>
              </form>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
