import { cookies } from "next/headers";
import { AUTH_COOKIE, WHO_COOKIE, authToken } from "./authhash";
import { getPersonCached as getPerson } from "./cached.ts";
import type { Person } from "./types";

export async function isAuthed(): Promise<boolean> {
  const jar = await cookies();
  return jar.get(AUTH_COOKIE)?.value === (await authToken());
}

/** The logged-in person, or null. */
export async function getMe(): Promise<Person | null> {
  if (!(await isAuthed())) return null;
  const jar = await cookies();
  const id = Number(jar.get(WHO_COOKIE)?.value);
  if (!Number.isInteger(id) || id <= 0) return null;
  return getPerson(id);
}

export async function requireMe(): Promise<Person> {
  const me = await getMe();
  if (!me) throw new Error("Not signed in. Sign in again.");
  return me;
}
