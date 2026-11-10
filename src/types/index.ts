export type Priority = "High" | "Medium" | "Low";

export interface Company {
  id: string;
  name: string;
  website: string;
  email?: string;
  address: string;
  phone: string;
  isContacted: boolean;
  lastContact: string; // ISO date string or just string
  notes: string;
  priority: Priority;
  revenue: number; // Předpokládaná cena zakázky
  status: string; // References Column ID
  isRejected?: boolean;
  /** Kontaktní osoba u klienta. */
  contactPerson?: string;
  /** Odkud klient přišel (doporučení, oslovení, web...). */
  source?: string;
  /** ISO timestamp vytvoření. Starší záznamy ho nemají. */
  createdAt?: string;
  /** ISO timestamp poslední úpravy. */
  updatedAt?: string;
  /** ISO timestamp přesunu do "Hotovo". Slouží pro statistiku výher po měsících. */
  wonAt?: string;
  /** ISO timestamp odmítnutí. */
  rejectedAt?: string;
  /** Postup projektu (kroky webu), hlavně ve fázi "V realizaci". */
  checklist?: ChecklistItem[];
}

export interface ChecklistItem {
  id: string;
  label: string;
  done: boolean;
  /** ISO timestamp splnění. */
  doneAt?: string;
}

export type RepeatRule = "weekly" | "monthly" | "quarterly" | "yearly";

export interface ColumnData {
  id: string;
  title: string;
  companyIds: string[];
}

export interface Task {
  id: string;
  companyId: string;
  title: string;
  description: string;
  priority: Priority;
  dueDate: string; // ISO date string
  dueTime?: string; // HH:mm
  isAllDay: boolean;
  isCompleted: boolean;
  createdAt: string;
  /** ISO timestamp dokončení. Starší úkoly ho nemají. */
  completedAt?: string;
  /** Opakování - po splnění se naplánuje další výskyt. */
  repeat?: RepeatRule;
  /** Id úkolu, který vznikl splněním tohohle (kvůli "Vrátit"). */
  nextTaskId?: string;
}

export type ActivityType =
  | "company_created"
  | "stage_changed"
  | "contact_logged"
  | "rejected"
  | "restored"
  | "company_deleted"
  | "task_created"
  | "task_completed"
  | "task_reopened";

export interface ActivityEntry {
  id: string;
  type: ActivityType;
  /** ISO timestamp. */
  at: string;
  companyId?: string;
  taskId?: string;
  /** Název firmy/úkolu v době události (přežije smazání). */
  label?: string;
  from?: string;
  to?: string;
  /** Poznámka ke kontaktu (co se domluvilo). */
  note?: string;
  /** Kanál kontaktu: phone | email | meeting | message. */
  channel?: string;
}

/** Místo pro budoucí nastavení aplikace (zatím prázdné). */
export type BoardSettings = Record<string, unknown>;

export interface BoardData {
  companies: Record<string, Company>;
  columns: Record<string, ColumnData>;
  tasks: Record<string, Task>;
  columnOrder: string[];
  /** Nejnovější první, s pevným stropem. Starší data ho nemají. */
  activity?: ActivityEntry[];
  settings?: BoardSettings;
}

export const initialBoardData: BoardData = {
  companies: {},
  tasks: {},
  columns: {
    "lead": { id: "lead", title: "Potenciální (Lead)", companyIds: [] },
    "contacted": { id: "contacted", title: "Kontaktováno", companyIds: [] },
    "in-progress": { id: "in-progress", title: "V realizaci", companyIds: [] },
    "done": { id: "done", title: "Hotovo", companyIds: [] },
  },
  columnOrder: ["lead", "contacted", "in-progress", "done"],
  activity: [],
};
