import type { Priority } from "@/types";

export type StageId = "lead" | "contacted" | "in-progress" | "done";

export interface StageMeta {
  id: StageId;
  label: string;
  short: string;
  /** Tailwind třída pro tečku/indikátor fáze. */
  dot: string;
  text: string;
}

export const STAGES: StageMeta[] = [
  { id: "lead", label: "Potenciální", short: "Lead", dot: "bg-stage-lead", text: "text-stage-lead" },
  { id: "contacted", label: "Kontaktováno", short: "Kontakt", dot: "bg-stage-contacted", text: "text-stage-contacted" },
  { id: "in-progress", label: "V realizaci", short: "Realizace", dot: "bg-stage-progress", text: "text-stage-progress" },
  { id: "done", label: "Hotovo", short: "Hotovo", dot: "bg-stage-done", text: "text-stage-done" },
];

export const REJECTED_META = {
  label: "Odmítnuto",
  dot: "bg-stage-rejected",
  text: "text-stage-rejected",
};

export const OPEN_STAGES: StageId[] = ["lead", "contacted", "in-progress"];

export function getStage(id: string): StageMeta {
  return STAGES.find((s) => s.id === id) ?? STAGES[0];
}

export const PRIORITIES: { id: Priority; label: string; level: number }[] = [
  { id: "High", label: "Vysoká", level: 3 },
  { id: "Medium", label: "Střední", level: 2 },
  { id: "Low", label: "Nízká", level: 1 },
];

export function getPriority(id: string) {
  return PRIORITIES.find((p) => p.id === id) ?? PRIORITIES[1];
}

export const PRIORITY_RANK: Record<string, number> = { High: 3, Medium: 2, Low: 1 };

/** Návrhy pro pole "Zdroj". Uživatel může napsat i vlastní. */
export const SOURCES = [
  "Doporučení",
  "Oslovení",
  "Web / Google",
  "Sociální sítě",
  "Stávající klient",
  "Jiné",
];

/** Kolik dní bez kontaktu už je "potřeba se ozvat". */
export const FOLLOW_UP_DAYS = 14;
