import type { ActivityEntry, BoardData, BoardSettings, ColumnData, Company, Task } from "@/types";
import { ACTIVITY_LIMIT, normalizeBoardData } from "@/lib/board";

/**
 * Změna oproti poslednímu stavu na serveru. Klient posílá jen to, co se opravdu
 * změnilo, takže uložení jednoho klienta nemůže přepsat ostatní data
 * (a dvě zařízení si navzájem nepřepisují práci).
 */
export interface BoardChange {
  companies: { upsert: Company[]; remove: string[] };
  tasks: { upsert: Task[]; remove: string[] };
  activity: { add: ActivityEntry[]; remove: string[] };
  columns?: Record<string, ColumnData>;
  settings?: BoardSettings;
}

export function emptyChange(): BoardChange {
  return {
    companies: { upsert: [], remove: [] },
    tasks: { upsert: [], remove: [] },
    activity: { add: [], remove: [] },
  };
}

export function isEmptyChange(c: BoardChange): boolean {
  return (
    c.companies.upsert.length === 0 &&
    c.companies.remove.length === 0 &&
    c.tasks.upsert.length === 0 &&
    c.tasks.remove.length === 0 &&
    c.activity.add.length === 0 &&
    c.activity.remove.length === 0 &&
    c.columns === undefined &&
    c.settings === undefined
  );
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function diffRecords<T extends { id: string }>(prev: Record<string, T>, next: Record<string, T>) {
  const upsert = Object.values(next).filter((item) => !same(item, prev[item.id]));
  const remove = Object.keys(prev).filter((id) => !next[id]);
  return { upsert, remove };
}

/** Co se změnilo mezi `prev` (stav na serveru) a `next` (stav v aplikaci). */
export function diffBoards(prev: BoardData, next: BoardData, options?: { allowRemovals?: boolean }): BoardChange {
  const allowRemovals = options?.allowRemovals ?? true;
  const companies = diffRecords(prev.companies, next.companies);
  const tasks = diffRecords(prev.tasks, next.tasks);

  const prevActivity = prev.activity ?? [];
  const nextActivity = next.activity ?? [];
  const prevIds = new Set(prevActivity.map((a) => a.id));
  const nextIds = new Set(nextActivity.map((a) => a.id));
  const add = nextActivity.filter((a) => !prevIds.has(a.id));
  // Záznamy, které vypadly jen kvůli stropu délky historie, nemažeme.
  const oldestKept = nextActivity.length > 0 ? nextActivity[nextActivity.length - 1].at : null;
  const removedActivity = prevActivity
    .filter((a) => !nextIds.has(a.id) && (oldestKept === null || a.at >= oldestKept))
    .map((a) => a.id);

  return {
    companies: { upsert: companies.upsert, remove: allowRemovals ? companies.remove : [] },
    tasks: { upsert: tasks.upsert, remove: allowRemovals ? tasks.remove : [] },
    activity: { add, remove: allowRemovals ? removedActivity : [] },
    columns: same(prev.columns, next.columns) ? undefined : next.columns,
    settings: same(prev.settings ?? {}, next.settings ?? {}) ? undefined : next.settings ?? {},
  };
}

/** Použije změnu na celý board (pro úložiště, která drží jeden JSON, a pro kontroly). */
export function applyChange(board: BoardData, change: BoardChange): BoardData {
  const companies = { ...board.companies };
  for (const c of change.companies.upsert) companies[c.id] = c;
  for (const id of change.companies.remove) delete companies[id];

  const tasks = { ...board.tasks };
  for (const t of change.tasks.upsert) tasks[t.id] = t;
  for (const id of change.tasks.remove) delete tasks[id];

  const removed = new Set(change.activity.remove);
  const known = new Set((board.activity ?? []).map((a) => a.id));
  const activity = [...change.activity.add.filter((a) => !known.has(a.id)), ...(board.activity ?? [])]
    .filter((a) => !removed.has(a.id))
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, ACTIVITY_LIMIT);

  return normalizeBoardData({
    ...board,
    companies,
    tasks,
    activity,
    columns: change.columns ?? board.columns,
    settings: change.settings ?? board.settings,
  });
}

/** Sloučí dvě verze: nic se nezahodí, při shodě vyhrává `preferred`. */
export function mergeBoards(base: BoardData, preferred: BoardData): BoardData {
  const byId = new Map<string, ActivityEntry>();
  for (const a of [...(base.activity ?? []), ...(preferred.activity ?? [])]) byId.set(a.id, a);
  return normalizeBoardData({
    ...base,
    companies: { ...base.companies, ...preferred.companies },
    tasks: { ...base.tasks, ...preferred.tasks },
    activity: [...byId.values()].sort((a, b) => b.at.localeCompare(a.at)).slice(0, ACTIVITY_LIMIT),
    columns: preferred.columns,
    settings: { ...(base.settings ?? {}), ...(preferred.settings ?? {}) },
  });
}

/** Hrubá kontrola tvaru změny, která přišla po síti. */
export function looksLikeChange(value: unknown): value is BoardChange {
  if (!value || typeof value !== "object") return false;
  const c = value as Partial<BoardChange>;
  const pair = (p: unknown, a: string, b: string) =>
    !!p && typeof p === "object" && Array.isArray((p as Record<string, unknown>)[a]) && Array.isArray((p as Record<string, unknown>)[b]);
  return pair(c.companies, "upsert", "remove") && pair(c.tasks, "upsert", "remove") && pair(c.activity, "add", "remove");
}
