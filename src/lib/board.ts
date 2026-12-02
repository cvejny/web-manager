import {
  addDays,
  addMonths,
  addQuarters,
  addWeeks,
  addYears,
  endOfDay,
  format,
  isSameMonth,
  startOfDay,
  startOfMonth,
  subMonths,
} from "date-fns";
import { cs } from "date-fns/locale";
import type { ActivityEntry, BoardData, Company, RepeatRule, Task } from "@/types";
import { initialBoardData } from "@/types";
import { FOLLOW_UP_DAYS, OPEN_STAGES, PRIORITY_RANK, STAGES, type StageId } from "@/lib/meta";
import { daysSince, toDate } from "@/lib/format";

export const ACTIVITY_LIMIT = 300;

/** Hrubá kontrola tvaru dat (sdílí ji API i import ze souboru). */
export function looksLikeBoardData(value: unknown): value is BoardData {
  if (!value || typeof value !== "object") return false;
  const data = value as Partial<BoardData>;
  return (
    typeof data.companies === "object" && data.companies !== null &&
    typeof data.columns === "object" && data.columns !== null &&
    typeof data.tasks === "object" && data.tasks !== null &&
    Array.isArray(data.columnOrder) &&
    (data.activity === undefined || Array.isArray(data.activity))
  );
}

/**
 * Doplní chybějící části a srovná sloupce s firmami.
 * Starší data (bez activity, bez některých sloupců) tak fungují beze změny.
 */
export function normalizeBoardData(input: BoardData): BoardData {
  const companies: Record<string, Company> = { ...(input.companies ?? {}) };
  const tasks: Record<string, Task> = { ...(input.tasks ?? {}) };

  const columns: BoardData["columns"] = {};
  for (const stage of STAGES) {
    const existing = input.columns?.[stage.id];
    columns[stage.id] = {
      id: stage.id,
      title: existing?.title ?? stage.label,
      companyIds: (existing?.companyIds ?? []).filter(
        (id) => companies[id] && companies[id].status === stage.id
      ),
    };
  }

  // Firmy, které ve svém sloupci chybí (nebo mají neznámý status), doplníme.
  for (const company of Object.values(companies)) {
    if (!columns[company.status]) {
      companies[company.id] = { ...company, status: "lead" };
    }
    const status = companies[company.id].status;
    if (!columns[status].companyIds.includes(company.id)) {
      columns[status].companyIds.push(company.id);
    }
  }

  return {
    companies,
    tasks,
    columns,
    columnOrder: STAGES.map((s) => s.id),
    activity: Array.isArray(input.activity) ? input.activity.slice(0, ACTIVITY_LIMIT) : [],
    settings: typeof input.settings === "object" && input.settings !== null ? { ...input.settings } : {},
  };
}

/** Má board nějaký obsah (firmy nebo úkoly)? Prázdný stav nesmí přepsat skutečná data. */
export function boardHasContent(board: Partial<BoardData> | null | undefined): boolean {
  if (!board || typeof board !== "object") return false;
  const companies = board.companies && typeof board.companies === "object" ? Object.keys(board.companies).length : 0;
  const tasks = board.tasks && typeof board.tasks === "object" ? Object.keys(board.tasks).length : 0;
  return companies + tasks > 0;
}

export function emptyBoard(): BoardData {
  return normalizeBoardData(initialBoardData);
}

export function newActivity(entry: Omit<ActivityEntry, "id" | "at">): ActivityEntry {
  return { id: crypto.randomUUID(), at: new Date().toISOString(), ...entry };
}

export function pushActivity(board: BoardData, entry: Omit<ActivityEntry, "id" | "at">): ActivityEntry[] {
  return [newActivity(entry), ...(board.activity ?? [])].slice(0, ACTIVITY_LIMIT);
}

const STEP: Record<RepeatRule, (d: Date) => Date> = {
  weekly: (d) => addWeeks(d, 1),
  monthly: (d) => addMonths(d, 1),
  quarterly: (d) => addQuarters(d, 1),
  yearly: (d) => addYears(d, 1),
};

/** Další termín opakovaného úkolu - první výskyt, který už není v minulosti. */
export function nextOccurrence(dueDate: string, rule: RepeatRule): string {
  const today = startOfDay(new Date());
  let d = toDate(dueDate) ?? today;
  do {
    d = STEP[rule](d);
  } while (d < today);
  return format(d, "yyyy-MM-dd");
}

/** Kolik kroků projektu je hotovo. */
export function checklistProgress(company: Pick<Company, "checklist">) {
  const items = company.checklist ?? [];
  const done = items.filter((i) => i.done).length;
  return { done, total: items.length, ratio: items.length ? done / items.length : 0 };
}

/** Nové firmy mají pár dní na první kontakt, než je označíme jako "ozvat se". */
const NEW_COMPANY_GRACE_DAYS = 3;

/** Otevřená zakázka, se kterou se dlouho nikdo nebavil. */
export function isStale(company: Company): boolean {
  if (company.isRejected || company.status === "done") return false;
  if (company.isContacted) {
    const days = daysSince(company.lastContact);
    return days !== null && days >= FOLLOW_UP_DAYS;
  }
  const age = daysSince(company.createdAt);
  return age === null || age >= NEW_COMPANY_GRACE_DAYS;
}

/* ------------------------------------------------------------------ */
/* Statistiky                                                          */
/* ------------------------------------------------------------------ */

export interface StageStat {
  id: StageId;
  count: number;
  value: number;
}

export interface MonthStat {
  key: string;
  label: string;
  value: number;
  count: number;
}

export interface BoardStats {
  activeCount: number;
  openCount: number;
  openValue: number;
  wonCount: number;
  wonValue: number;
  wonThisMonthValue: number;
  wonThisMonthCount: number;
  rejectedCount: number;
  /** null, pokud ještě nic neskončilo (výhra ani odmítnutí). */
  winRate: number | null;
  avgDealValue: number | null;
  byStage: StageStat[];
  monthly: MonthStat[];
  /** Kolik vyhraných zakázek nemá datum výhry (vznikly před zavedením statistiky). */
  wonWithoutDate: number;
  sources: { label: string; count: number; value: number }[];
  overdueTasks: Task[];
  todayTasks: Task[];
  upcomingTasks: Task[];
  openTaskCount: number;
  completedThisWeek: number;
  needsAttention: { company: Company; days: number | null }[];

  lastMonthWonValue: number;
  lastMonthWonCount: number;
  newThisMonth: number;
  newLastMonth: number;
  /** Rozpracované weby (fáze "V realizaci") a průměrný postup checklistu. */
  projectsCount: number;
  projectsProgress: number | null;
  contactsThisWeek: number;
}

const byDueDate = (a: Task, b: Task) =>
  (a.dueDate + (a.dueTime ?? "")).localeCompare(b.dueDate + (b.dueTime ?? ""));

export function computeStats(board: BoardData, now = new Date()): BoardStats {
  const all = Object.values(board.companies);
  const active = all.filter((c) => !c.isRejected);
  const open = active.filter((c) => OPEN_STAGES.includes(c.status as StageId));
  const won = active.filter((c) => c.status === "done");
  const rejected = all.filter((c) => c.isRejected);

  const sum = (list: Company[]) => list.reduce((acc, c) => acc + (Number(c.revenue) || 0), 0);

  const byStage: StageStat[] = STAGES.map((stage) => {
    const list = active.filter((c) => c.status === stage.id);
    return { id: stage.id, count: list.length, value: sum(list) };
  });

  const monthly: MonthStat[] = [];
  for (let i = 5; i >= 0; i--) {
    const month = startOfMonth(subMonths(now, i));
    const list = won.filter((c) => {
      const d = toDate(c.wonAt);
      return d ? isSameMonth(d, month) : false;
    });
    monthly.push({
      key: format(month, "yyyy-MM"),
      label: format(month, "LLL", { locale: cs }).replace(".", ""),
      value: sum(list),
      count: list.length,
    });
  }

  const thisMonthWon = won.filter((c) => {
    const d = toDate(c.wonAt);
    return d ? isSameMonth(d, now) : false;
  });

  const sourceMap = new Map<string, { count: number; value: number }>();
  for (const c of active) {
    const key = c.source?.trim() || "Neuvedeno";
    const entry = sourceMap.get(key) ?? { count: 0, value: 0 };
    entry.count += 1;
    entry.value += Number(c.revenue) || 0;
    sourceMap.set(key, entry);
  }
  const sources = [...sourceMap.entries()]
    .map(([label, v]) => ({ label, ...v }))
    .sort((a, b) => b.count - a.count);

  const tasks = Object.values(board.tasks ?? {});
  const openTasks = tasks.filter((t) => !t.isCompleted);
  const todayStart = startOfDay(now);
  const todayEnd = endOfDay(now);
  const weekEnd = endOfDay(addDays(now, 7));

  const overdueTasks: Task[] = [];
  const todayTasks: Task[] = [];
  const upcomingTasks: Task[] = [];
  for (const t of openTasks) {
    const d = toDate(t.dueDate);
    if (!d) continue;
    if (d < todayStart) overdueTasks.push(t);
    else if (d <= todayEnd) todayTasks.push(t);
    else if (d <= weekEnd) upcomingTasks.push(t);
  }
  overdueTasks.sort(byDueDate);
  todayTasks.sort(byDueDate);
  upcomingTasks.sort(byDueDate);

  const weekAgo = addDays(now, -7);
  const completedThisWeek = tasks.filter((t) => {
    const d = toDate(t.completedAt);
    return t.isCompleted && d !== null && d >= weekAgo;
  }).length;

  const companiesWithOpenTask = new Set(tasks.filter((t) => !t.isCompleted).map((t) => t.companyId));
  const needsAttention = open
    .filter((c) => !companiesWithOpenTask.has(c.id))
    .map((c) => ({ company: c, days: c.isContacted ? daysSince(c.lastContact) : null }))
    .filter(({ company }) => isStale(company))
    .sort((a, b) => {
      const p = (PRIORITY_RANK[b.company.priority] ?? 0) - (PRIORITY_RANK[a.company.priority] ?? 0);
      if (p !== 0) return p;
      return (b.days ?? 9999) - (a.days ?? 9999);
    });

  const closed = won.length + rejected.length;

  const lastMonth = subMonths(now, 1);
  const lastMonthWon = won.filter((c) => {
    const d = toDate(c.wonAt);
    return d ? isSameMonth(d, lastMonth) : false;
  });
  const createdIn = (month: Date) =>
    all.filter((c) => {
      const d = toDate(c.createdAt);
      return d ? isSameMonth(d, month) : false;
    }).length;

  const projects = active.filter((c) => c.status === "in-progress");
  const withChecklist = projects.filter((c) => (c.checklist?.length ?? 0) > 0);
  const projectsProgress =
    withChecklist.length > 0
      ? withChecklist.reduce((acc, c) => acc + checklistProgress(c).ratio, 0) / withChecklist.length
      : null;

  const contactsThisWeek = (board.activity ?? []).filter((a) => {
    if (a.type !== "contact_logged") return false;
    const d = toDate(a.at);
    return d !== null && d >= weekAgo;
  }).length;


  return {
    activeCount: active.length,
    openCount: open.length,
    openValue: sum(open),
    wonCount: won.length,
    wonValue: sum(won),
    wonThisMonthValue: sum(thisMonthWon),
    wonThisMonthCount: thisMonthWon.length,
    rejectedCount: rejected.length,
    winRate: closed > 0 ? won.length / closed : null,
    avgDealValue: won.length > 0 ? sum(won) / won.length : null,
    byStage,
    monthly,
    wonWithoutDate: won.filter((c) => !toDate(c.wonAt)).length,
    sources,
    overdueTasks,
    todayTasks,
    upcomingTasks,
    openTaskCount: openTasks.length,
    completedThisWeek,
    needsAttention,
    lastMonthWonValue: sum(lastMonthWon),
    lastMonthWonCount: lastMonthWon.length,
    newThisMonth: createdIn(now),
    newLastMonth: createdIn(lastMonth),
    projectsCount: projects.length,
    projectsProgress,
    contactsThisWeek,
  };
}
