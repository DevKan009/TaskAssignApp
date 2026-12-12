import { redirect } from "next/navigation";
import { NavLinks } from "@/components/NavLinks";
import { RecorderProvider } from "@/components/RecorderProvider";
import { switchPersonAction } from "@/lib/actions";
import { getMe } from "@/lib/auth";
import { listPeopleCached as listPeople } from "@/lib/cached.ts";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const me = await getMe();
  if (!me) redirect("/login");
  const people = await listPeople();
  return (
    <RecorderProvider me={me} people={people}>
      <header className="sticky top-0 z-30 h-12 bg-shell text-shell-ink shrink-0">
        <div className="h-full px-4 sm:px-6 flex items-center gap-8">
          <span className="font-semibold">Taskpilot</span>
          <NavLinks variant="top" />
          <details className="relative ml-auto">
            <summary className="list-none cursor-pointer text-sm px-2 py-1 rounded-md hover:bg-white/10 transition-colors duration-150 select-none">
              {me.name}
            </summary>
            <form action={switchPersonAction} className="absolute right-0 top-full mt-1 panel p-1 text-ink z-40 min-w-36">
              <button type="submit" className="w-full text-left text-sm px-3 py-2 rounded-md hover:bg-surface-2">
                Switch person
              </button>
            </form>
          </details>
        </div>
      </header>
      <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 min-w-0 py-6 pb-[calc(3.5rem+env(safe-area-inset-bottom)+1.5rem)] sm:pb-8">{children}</main>
      <NavLinks variant="bottom" />
    </RecorderProvider>
  );
}
