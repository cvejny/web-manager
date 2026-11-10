import type { Priority } from "@/types";

export type StageId = "lead" | "contacted" | "in-progress" | "done";

export interface StageMeta {
  id: StageId;
  label: string;
  short: string;
  /** Tailwind třída pro tečku/indikátor fáze. */
  dot: string;
  text: string;
  /** Jemné podbarvení (štítky, hlavičky sloupců). */
  soft: string;
  /** Barevný proužek (horní hrana sloupce). */
  bar: string;
  /** CSS proměnná s barvou fáze (pro jemné míchání barev). */
  cssVar: string;
}

export const STAGES: StageMeta[] = [
  { id: "lead", label: "Potenciální", short: "Lead", dot: "bg-stage-lead", text: "text-stage-lead", soft: "bg-stage-lead/14", bar: "bg-stage-lead", cssVar: "--stage-lead" },
  { id: "contacted", label: "Kontaktováno", short: "Kontakt", dot: "bg-stage-contacted", text: "text-stage-contacted", soft: "bg-stage-contacted/12", bar: "bg-stage-contacted", cssVar: "--stage-contacted" },
  { id: "in-progress", label: "V realizaci", short: "Realizace", dot: "bg-stage-progress", text: "text-stage-progress", soft: "bg-stage-progress/14", bar: "bg-stage-progress", cssVar: "--stage-progress" },
  { id: "done", label: "Hotovo", short: "Hotovo", dot: "bg-stage-done", text: "text-stage-done", soft: "bg-stage-done/13", bar: "bg-stage-done", cssVar: "--stage-done" },
];

export const REJECTED_META = {
  label: "Odmítnuto",
  dot: "bg-stage-rejected",
  text: "text-stage-rejected",
  soft: "bg-stage-rejected/12",
  bar: "bg-stage-rejected",
};

export type ContactChannel = "phone" | "email" | "meeting" | "message";

export const CHANNELS: { id: ContactChannel; label: string; verb: string }[] = [
  { id: "phone", label: "Telefon", verb: "Telefonát" },
  { id: "email", label: "E-mail", verb: "E-mail" },
  { id: "meeting", label: "Schůzka", verb: "Schůzka" },
  { id: "message", label: "Zpráva", verb: "Zpráva" },
];

export function getChannel(id?: string) {
  return CHANNELS.find((c) => c.id === id);
}

/** Výchozí kroky projektu - vloží se, když se klient přesune do "V realizaci". */
export const CHECKLIST_TEMPLATE = [
  "Podklady od klienta",
  "Návrh / wireframe",
  "Schválení návrhu",
  "Vývoj webu",
  "Texty a obsah",
  "Testování",
  "Spuštění webu",
];

export const REPEAT_OPTIONS: { id: "none" | "weekly" | "monthly" | "quarterly" | "yearly"; label: string; short: string }[] = [
  { id: "none", label: "Neopakovat", short: "" },
  { id: "weekly", label: "Každý týden", short: "týdně" },
  { id: "monthly", label: "Každý měsíc", short: "měsíčně" },
  { id: "quarterly", label: "Každé čtvrtletí", short: "čtvrtletně" },
  { id: "yearly", label: "Každý rok", short: "ročně" },
];

export function getRepeat(id?: string) {
  return REPEAT_OPTIONS.find((r) => r.id === id);
}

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
