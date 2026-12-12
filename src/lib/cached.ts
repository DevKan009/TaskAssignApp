// Per-request memoised lookups. React.cache lives for one request only (no sharing between requests or people),
// so the layout and the page can both ask for the signed-in person and the people list and the database is hit once.
// Kept apart from queries.ts, which the plain-node _spec scripts import and which must not depend on react.
import { cache } from "react";
import { getPerson, listPeople } from "./queries.ts";

export const listPeopleCached = cache(listPeople);
export const getPersonCached = cache(getPerson);
