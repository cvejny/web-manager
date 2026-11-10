import {
  addDays,
  differenceInCalendarDays,
  endOfDay,
  format,
  isSameMonth,
  startOfMonth,
  startOfWeek,
  subMonths,
  subWeeks,
} from "date-fns";
import { cs } from "date-fns/locale";
import type { BoardData, Company } from "@/types";
import { CHANNELS, STAGES, type StageId } from "@/lib/meta";
import { capitalizeFirst, toDate } from "@/lib/format";

/** Jeden bod časové řady (měsíc, týden). */
export interface SeriesPoint {
  key: string;
  label: string;
  /** Delší popisek do tooltipu ("Listopad 2026"). */
  title: string;
  value: number;
  count: number;
}

export interface HeatCell {
  key: string;
  date: Date;
  count: number;
  future: boolean;
}

export const HEAT_WEEKS = 26;

const revenue = (c: Company) => Number(c.revenue) || 0;
const sum = (list: Company[]) => list.reduce((acc, c) => acc + revenue(c), 0);

function inRange(value: string | undefined, from: Date, to?: Date): boolean {
  const d = toDate(value);
  if (!d) return false;
  return d >= from && (to === undefined || d < to);
}

/**
 * Podrobnější statistiky pro stránku Statistiky.
 * `months` určuje délku měsíčních řad a období pro rozpad kontaktů.
 */
export function computeInsights(board: BoardData, months: number, now = new Date()) {
  const all = Object.values(board.companies);
  const active = all.filter((c) => !c.isRejected);
  const won = active.filter((c) => c.status === "done");
  const rejected = all.filter((c) => c.isRejected);
  const activity = board.activity ?? [];
  const tasks = Object.values(board.tasks ?? {});

  /* ---- měsíční řady ---- */
  const monthStarts = Array.from({ length: months }, (_, i) => startOfMonth(subMonths(now, months - 1 - i)));
  const monthMeta = (m: Date) => ({
    key: format(m, "yyyy-MM"),
    label: format(m, "LLL", { locale: cs }).replace(".", ""),
    title: capitalizeFirst(format(m, "LLLL yyyy", { locale: cs })),
  });

  const wonByMonth: SeriesPoint[] = monthStarts.map((m) => {
    const list = won.filter((c) => {
      const d = toDate(c.wonAt);
      return d ? isSameMonth(d, m) : false;
    });
    return { ...monthMeta(m), value: sum(list), count: list.length };
  });

  const newByMonth: SeriesPoint[] = monthStarts.map((m) => {
    const count = all.filter((c) => {
      const d = toDate(c.createdAt);
      return d ? isSameMonth(d, m) : false;
    }).length;
    return { ...monthMeta(m), value: count, count };
  });

  const periodStart = monthStarts[0];

  /* ---- týdenní řady (12 týdnů) ---- */
  const weekStarts = Array.from({ length: 12 }, (_, i) => startOfWeek(subWeeks(now, 11 - i), { weekStartsOn: 1 }));
  const weekMeta = (w: Date) => ({
    key: format(w, "yyyy-MM-dd"),
    label: format(w, "d. M."),
    title: `Týden od ${format(w, "d. M.", { locale: cs })}`,
  });

  const contactEntries = activity.filter((a) => a.type === "contact_logged");
  const contactsByWeek: SeriesPoint[] = weekStarts.map((w) => {
    const count = contactEntries.filter((a) => inRange(a.at, w, addDays(w, 7))).length;
    return { ...weekMeta(w), value: count, count };
  });

  const tasksByWeek: SeriesPoint[] = weekStarts.map((w) => {
    const count = tasks.filter((t) => t.isCompleted && inRange(t.completedAt, w, addDays(w, 7))).length;
    return { ...weekMeta(w), value: count, count };
  });

  /* ---- trychtýř: kolik klientů se dostalo aspoň do dané fáze ---- */
  const stageIndex = (status: string) => Math.max(0, STAGES.findIndex((s) => s.id === status));
  const funnel = STAGES.map((stage, i) => ({
    id: stage.id as StageId,
    reached: all.filter((c) => stageIndex(c.status) >= i).length,
  }));

  /* ---- zdroje ---- */
  const sourceMap = new Map<string, { count: number; won: number; rejected: number; wonValue: number }>();
  for (const c of all) {
    const key = c.source?.trim() || "Neuvedeno";
    const entry = sourceMap.get(key) ?? { count: 0, won: 0, rejected: 0, wonValue: 0 };
    entry.count += 1;
    if (c.isRejected) entry.rejected += 1;
    else if (c.status === "done") {
      entry.won += 1;
      entry.wonValue += revenue(c);
    }
    sourceMap.set(key, entry);
  }
  const sources = [...sourceMap.entries()]
    .map(([label, v]) => ({
      label,
      ...v,
      winRate: v.won + v.rejected > 0 ? v.won / (v.won + v.rejected) : null,
    }))
    .sort((a, b) => b.count - a.count || b.wonValue - a.wonValue);

  /* ---- rychlost ---- */
  const durations = won
    .map((c) => {
      const a = toDate(c.createdAt);
      const b = toDate(c.wonAt);
      return a && b ? Math.max(0, differenceInCalendarDays(b, a)) : null;
    })
    .filter((n): n is number => n !== null);
  const avgDaysToWin = durations.length ? durations.reduce((s, n) => s + n, 0) / durations.length : null;

  /* ---- kontakty podle kanálu (za zvolené období) ---- */
  const periodContacts = contactEntries.filter((a) => inRange(a.at, periodStart));
  const channels = [
    ...CHANNELS.map((ch) => ({
      id: ch.id as string,
      label: ch.label,
      count: periodContacts.filter((a) => a.channel === ch.id).length,
    })),
    {
      id: "other",
      label: "Neuvedeno",
      count: periodContacts.filter((a) => !CHANNELS.some((ch) => ch.id === a.channel)).length,
    },
  ];

  /* ---- heatmapa aktivity ---- */
  const heatStart = startOfWeek(subWeeks(now, HEAT_WEEKS - 1), { weekStartsOn: 1 });
  const dayCounts = new Map<string, number>();
  for (const a of activity) {
    const d = toDate(a.at);
    if (!d || d < heatStart) continue;
    const k = format(d, "yyyy-MM-dd");
    dayCounts.set(k, (dayCounts.get(k) ?? 0) + 1);
  }
  const todayEnd = endOfDay(now);
  const heat: HeatCell[] = Array.from({ length: HEAT_WEEKS * 7 }, (_, i) => {
    const date = addDays(heatStart, i);
    const key = format(date, "yyyy-MM-dd");
    return { key, date, count: dayCounts.get(key) ?? 0, future: date > todayEnd };
  });

  /* ---- úkoly ---- */
  const completedWithDue = tasks.filter((t) => t.isCompleted && toDate(t.completedAt) && toDate(t.dueDate));
  const onTime = completedWithDue.filter((t) => toDate(t.completedAt)! <= endOfDay(toDate(t.dueDate)!)).length;

  const topDeals = active
    .filter((c) => revenue(c) > 0)
    .sort((a, b) => revenue(b) - revenue(a))
    .slice(0, 6);

  return {
    wonByMonth,
    newByMonth,
    contactsByWeek,
    tasksByWeek,
    funnel,
    sources,
    avgDaysToWin,
    lostValue: sum(rejected),
    channels,
    periodContacts: periodContacts.length,
    heat,
    activeDays: heat.filter((c) => c.count > 0).length,
    onTimeRate: completedWithDue.length ? onTime / completedWithDue.length : null,
    completedTotal: tasks.filter((t) => t.isCompleted).length,
    topDeals,
    periodWonValue: wonByMonth.reduce((s, m) => s + m.value, 0),
    periodWonCount: wonByMonth.reduce((s, m) => s + m.count, 0),
    periodNew: newByMonth.reduce((s, m) => s + m.count, 0),
  };
}

export type Insights = ReturnType<typeof computeInsights>;
