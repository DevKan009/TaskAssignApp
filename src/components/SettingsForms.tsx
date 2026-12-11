"use client";

import { useRef, useState, useTransition } from "react";
import { addHolidayAction, addPersonAction, deleteHolidayAction } from "@/lib/actions";

export function SettingsForms({ kind }: { kind: "person" | "holiday" }) {
  const ref = useRef<HTMLFormElement>(null);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      ref={ref}
      className="flex flex-wrap gap-2 items-start"
      action={(fd) =>
        start(async () => {
          const r = await (kind === "person" ? addPersonAction(fd) : addHolidayAction(fd));
          if ("error" in r) setError(r.error);
          else {
            setError(null);
            ref.current?.reset();
          }
        })
      }
    >
      {kind === "person" ? (
        <>
          <input name="name" required aria-label="Name" placeholder="Name" className="field" />
          <select name="role" aria-label="Role" className="field" defaultValue="employee">
            <option value="employee">Employee</option>
            <option value="employer">Employer</option>
          </select>
          <button type="submit" className="btn btn-primary" disabled={pending}>
            Add person
          </button>
        </>
      ) : (
        <>
          <input type="date" name="date" required aria-label="Date" className="field" />
          <input name="name" required aria-label="Holiday name" placeholder="Holiday name" className="field" />
          <button type="submit" className="btn btn-primary" disabled={pending}>
            Add holiday
          </button>
        </>
      )}
      {error && <p className="text-sm text-overdue w-full">{error}</p>}
    </form>
  );
}

export function DeleteHolidayButton({ id }: { id: number }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => start(async () => void (await deleteHolidayAction(id)))}
      className="text-sm text-overdue underline underline-offset-3"
    >
      Delete
    </button>
  );
}
