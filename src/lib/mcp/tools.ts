import type { ActivityEntry, BoardData, ChecklistItem, Company, Priority, RepeatRule, Task } from "@/types";
import { ACTIVITY_LIMIT, computeStats, emptyBoard, newActivity, nextOccurrence } from "@/lib/board";
import { describeActivity } from "@/lib/activity";
import { CHANNELS, CHECKLIST_TEMPLATE, getStage, type StageId } from "@/lib/meta";
import { displayDomain } from "@/lib/format";
import { commitChange, loadBoard, type BoardStore } from "@/lib/store";
import { diffBoards } from "@/lib/sync";

/**
 * Nástroje pro Clauda (MCP). Každá změna dělá totéž co odpovídající akce
 * v aplikaci (BoardContext) - stejné časové značky, aktivita i pravidla fází -
 * a ukládá se stejnou cestou jako změny z prohlížeče.
 */

/** Chyba, kterou má Claude vidět a umí na ni reagovat (špatný vstup, nenalezeno...). */
export class ToolError extends Error {}

export interface ToolContext {
  store: BoardStore;
}

type Args = Record<string, unknown>;
type JsonSchema = Record<string, unknown>;

export interface ToolDefinition {
  name: string;
  title: string;
  description: string;
  inputSchema: JsonSchema;
  annotations: {
    readOnlyHint: boolean;
    destructiveHint?: boolean;
    idempotentHint?: boolean;
    openWorldHint: boolean;
  };
  run: (args: Args, ctx: ToolContext) => Promise<unknown>;
}

/* ------------------------------------------------------------------ */
/* Pomocné funkce                                                      */
/* ------------------------------------------------------------------ */

const STAGE_IDS: StageId[] = ["lead", "contacted", "in-progress", "done"];
const PRIORITY_IDS: Priority[] = ["High", "Medium", "Low"];
const REPEAT_IDS: RepeatRule[] = ["weekly", "monthly", "quarterly", "yearly"];
const CHANNEL_IDS = CHANNELS.map((c) => c.id);

/** Dnešní datum v Česku (server na Vercelu běží v UTC). */
function today(): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Prague" }).format(new Date());
}

function czDate(isoDate: string): string {
  const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
  return `${d}. ${m}. ${y}`;
}

/** Bez diakritiky a velkých písmen - "Kavárna" najde i "kavarna". */
const fold = (value: string | undefined | null) =>
  (value ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

const digits = (value: string | undefined | null) => (value ?? "").replace(/\D/g, "");

function truncate(text: string | undefined, max: number): string | undefined {
  if (!text) return undefined;
  return text.length > max ? `${text.slice(0, max).trimEnd()}…` : text;
}

function str(args: Args, key: string, options?: { required?: boolean; max?: number }): string | undefined {
  const value = args[key];
  if (value === undefined || value === null) {
    if (options?.required) throw new ToolError(`Chybí povinný parametr "${key}".`);
    return undefined;
  }
  if (typeof value !== "string" && typeof value !== "number") throw new ToolError(`Parametr "${key}" musí být text.`);
  const text = String(value).trim();
  if (options?.required && !text) throw new ToolError(`Parametr "${key}" nesmí být prázdný.`);
  if (options?.max && text.length > options.max) throw new ToolError(`Parametr "${key}" je moc dlouhý (max. ${options.max} znaků).`);
  return text;
}

function oneOf<T extends string>(args: Args, key: string, allowed: readonly T[]): T | undefined {
  const value = str(args, key);
  if (value === undefined || value === "") return undefined;
  if (!allowed.includes(value as T)) throw new ToolError(`Parametr "${key}" musí být jedno z: ${allowed.join(", ")}.`);
  return value as T;
}

function amount(args: Args, key: string): number | undefined {
  const value = args[key];
  if (value === undefined || value === null || value === "") return undefined;
  const n = typeof value === "number" ? value : Number(String(value).replace(/[\s Kč,-]/g, ""));
  if (!Number.isFinite(n) || n < 0) throw new ToolError(`Parametr "${key}" musí být nezáporné číslo (Kč).`);
  return Math.round(n);
}

function isoDate(args: Args, key: string): string | undefined {
  const value = str(args, key);
  if (!value) return undefined;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) {
    throw new ToolError(`Parametr "${key}" musí být datum ve tvaru RRRR-MM-DD.`);
  }
  return value;
}

function clock(args: Args, key: string): string | undefined {
  const value = str(args, key);
  if (!value) return undefined;
  const match = value.match(/^(\d{1,2}):(\d{2})$/);
  if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) throw new ToolError(`Parametr "${key}" musí být čas ve tvaru HH:MM.`);
  return `${match[1].padStart(2, "0")}:${match[2]}`;
}

function limit(args: Args, fallback: number): number {
  const value = Number(args.limit ?? fallback);
  return Number.isFinite(value) ? Math.min(Math.max(Math.round(value), 1), 200) : fallback;
}

function findCompany(board: BoardData, ref: string): Company {
  const byId = board.companies[ref];
  if (byId) return byId;

  const all = Object.values(board.companies);
  const q = fold(ref);
  const exact = all.filter((c) => fold(c.name) === q);
  if (exact.length === 1) return exact[0];
  const candidates = exact.length > 1 ? exact : all.filter((c) => fold(c.name).includes(q));
  if (candidates.length === 1) return candidates[0];
  if (candidates.length === 0) throw new ToolError(`Klient „${ref}“ nenalezen. Zkus search_clients.`);
  throw new ToolError(
    `Názvu „${ref}“ odpovídá víc klientů: ${candidates
      .slice(0, 10)
      .map((c) => `${c.name} (id ${c.id})`)
      .join(", ")}. Zopakuj to s id.`
  );
}

function findTask(board: BoardData, ref: string): Task {
  const byId = board.tasks[ref];
  if (byId) return byId;

  const q = fold(ref);
  const all = Object.values(board.tasks);
  const matches = all.filter((t) => fold(t.title) === q);
  const open = matches.filter((t) => !t.isCompleted);
  const pick = open.length === 1 ? open : matches;
  if (pick.length === 1) return pick[0];
  if (pick.length === 0) throw new ToolError(`Úkol „${ref}“ nenalezen. Zkus list_tasks (vrací id).`);
  throw new ToolError(
    `Názvu „${ref}“ odpovídá víc úkolů: ${pick
      .slice(0, 10)
      .map((t) => `${t.title} – ${t.dueDate.slice(0, 10)} (id ${t.id})`)
      .join(", ")}. Zopakuj to s id.`
  );
}

function companySummary(board: BoardData, c: Company, full = false) {
  const tasks = Object.values(board.tasks).filter((t) => t.companyId === c.id);
  return {
    id: c.id,
    name: c.name,
    stage: c.status,
    stageLabel: getStage(c.status).label,
    rejected: c.isRejected ? true : undefined,
    contactPerson: c.contactPerson || undefined,
    email: c.email || undefined,
    phone: c.phone || undefined,
    website: c.website || undefined,
    address: c.address || undefined,
    source: c.source || undefined,
    priority: c.priority,
    revenueCzk: Number(c.revenue) || 0,
    lastContact: c.isContacted ? c.lastContact || undefined : "zatím nekontaktováno",
    openTasks: tasks.filter((t) => !t.isCompleted).length,
    notes: full ? c.notes || undefined : truncate(c.notes, 160),
    createdAt: c.createdAt,
    ...(full
      ? {
          updatedAt: c.updatedAt,
          wonAt: c.wonAt,
          rejectedAt: c.rejectedAt,
          checklist: c.checklist?.map((i) => ({ label: i.label, done: i.done })),
        }
      : {}),
  };
}

function taskSummary(board: BoardData, t: Task) {
  return {
    id: t.id,
    title: t.title,
    client: board.companies[t.companyId]?.name ?? "(smazaný klient)",
    clientId: t.companyId,
    dueDate: t.dueDate.slice(0, 10),
    dueTime: t.isAllDay ? undefined : t.dueTime,
    priority: t.priority,
    done: t.isCompleted || undefined,
    completedAt: t.completedAt,
    repeat: t.repeat,
    description: truncate(t.description, 200),
  };
}

const byDue = (a: Task, b: Task) =>
  (a.dueDate.slice(0, 10) + (a.isAllDay ? "" : a.dueTime ?? "")).localeCompare(b.dueDate.slice(0, 10) + (b.isAllDay ? "" : b.dueTime ?? ""));

function withActivity(board: BoardData, entry: Omit<ActivityEntry, "id" | "at">): ActivityEntry[] {
  return [newActivity(entry), ...(board.activity ?? [])].slice(0, ACTIVITY_LIMIT);
}

function templateChecklist(): ChecklistItem[] {
  return CHECKLIST_TEMPLATE.map((label) => ({ id: crypto.randomUUID(), label, done: false }));
}

async function readBoard(store: BoardStore): Promise<BoardData> {
  return (await loadBoard(store)) ?? emptyBoard();
}

/** Načte data, provede změnu a uloží jen to, co se opravdu změnilo. */
async function mutate(store: BoardStore, fn: (board: BoardData) => { next: BoardData; result: unknown }): Promise<unknown> {
  const current = await readBoard(store);
  const { next, result } = fn(current);
  const saved = await commitChange(store, diffBoards(current, next), { current });
  if (!saved.ok) throw new ToolError("Server odmítl změnu, která by smazala všechna data.");
  return result;
}

function moveTo(board: BoardData, company: Company, stage: StageId): BoardData {
  const from = company.status;
  const columns = { ...board.columns };
  if (columns[from]) columns[from] = { ...columns[from], companyIds: columns[from].companyIds.filter((id) => id !== company.id) };
  columns[stage] = { ...columns[stage], companyIds: [...columns[stage].companyIds.filter((id) => id !== company.id), company.id] };

  const now = new Date().toISOString();
  const updated: Company = { ...company, status: stage, updatedAt: now, wonAt: stage === "done" ? now : undefined };
  if (stage === "in-progress" && !company.checklist?.length) updated.checklist = templateChecklist();
  if (stage === "contacted" && !company.isContacted) {
    updated.isContacted = true;
    updated.lastContact = today();
  }

  return {
    ...board,
    columns,
    companies: { ...board.companies, [company.id]: updated },
    activity: withActivity(board, { type: "stage_changed", companyId: company.id, label: company.name, from, to: stage }),
  };
}

/** Možné duplicity: stejný název, e-mail, web nebo telefon. */
function duplicatesOf(board: BoardData, input: { name: string; email?: string; website?: string; phone?: string }): Company[] {
  const name = fold(input.name);
  const email = fold(input.email);
  const domain = input.website ? fold(displayDomain(input.website)) : "";
  const phone = digits(input.phone).slice(-9);
  return Object.values(board.companies).filter(
    (c) =>
      fold(c.name) === name ||
      (email && fold(c.email) === email) ||
      (domain && c.website && fold(displayDomain(c.website)) === domain) ||
      (phone.length >= 9 && digits(c.phone).slice(-9) === phone)
  );
}

/* ------------------------------------------------------------------ */
/* Schémata parametrů                                                  */
/* ------------------------------------------------------------------ */

const CLIENT_REF = { type: "string", description: "Id klienta, nebo jeho název (stačí jednoznačná část)." };
const TASK_REF = { type: "string", description: "Id úkolu (z list_tasks / get_client), nebo jeho přesný název." };
const STAGE = {
  type: "string",
  enum: STAGE_IDS,
  description: "Fáze: lead = Potenciální, contacted = Kontaktováno, in-progress = V realizaci, done = Hotovo.",
};
const PRIORITY = { type: "string", enum: PRIORITY_IDS, description: "Priorita (výchozí Medium)." };
const DATE = (description: string) => ({ type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$", description });

const COMPANY_FIELDS = {
  contactPerson: { type: "string", description: "Kontaktní osoba." },
  email: { type: "string", description: "E-mail." },
  phone: { type: "string", description: "Telefon." },
  website: { type: "string", description: "Současný web klienta." },
  address: { type: "string", description: "Adresa / město." },
  source: {
    type: "string",
    description: "Odkud klient přišel, např. Doporučení, Oslovení, Web / Google, Sociální sítě, Stávající klient, Jiné.",
  },
  priority: PRIORITY,
  revenue: { type: "number", minimum: 0, description: "Předpokládaná cena zakázky v Kč." },
  lastContact: DATE("Datum posledního kontaktu (RRRR-MM-DD)."),
};

/* ------------------------------------------------------------------ */
/* Nástroje                                                            */
/* ------------------------------------------------------------------ */

const READ_ONLY = { readOnlyHint: true, openWorldHint: false } as const;
const WRITE = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false } as const;

export const TOOLS: ToolDefinition[] = [
  {
    name: "get_overview",
    title: "Přehled",
    description:
      "Celkový přehled CRM: počty a hodnota zakázek ve fázích, výhry tento měsíc, úkoly po termínu / dnes / na příští týden, klienti, kterým je potřeba se ozvat, a poslední aktivita.",
    inputSchema: { type: "object", properties: {} },
    annotations: READ_ONLY,
    async run(_args, { store }) {
      const board = await readBoard(store);
      const stats = computeStats(board);
      return {
        today: today(),
        pipeline: stats.byStage.map((s) => ({ stage: s.id, label: getStage(s.id).label, count: s.count, valueCzk: s.value })),
        openDeals: { count: stats.openCount, valueCzk: stats.openValue },
        wonThisMonth: { count: stats.wonThisMonthCount, valueCzk: stats.wonThisMonthValue },
        rejected: stats.rejectedCount,
        tasks: {
          overdue: stats.overdueTasks.map((t) => taskSummary(board, t)),
          today: stats.todayTasks.map((t) => taskSummary(board, t)),
          next7Days: stats.upcomingTasks.map((t) => taskSummary(board, t)),
        },
        needsFollowUp: stats.needsAttention.slice(0, 10).map(({ company, days }) => ({
          id: company.id,
          name: company.name,
          stage: getStage(company.status).label,
          daysSinceContact: days ?? "zatím nekontaktováno",
        })),
        recentActivity: (board.activity ?? []).slice(0, 10).map((a) => ({ at: a.at, text: describeActivity(a), note: a.note })),
      };
    },
  },

  {
    name: "search_clients",
    title: "Hledat klienty",
    description:
      "Vyhledá klienty podle textu (název, kontaktní osoba, e-mail, telefon, web, adresa, poznámky, zdroj) a/nebo fáze. Bez parametrů vrátí všechny klienty.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Hledaný text (na diakritice a velikosti písmen nezáleží)." },
        stage: { type: "string", enum: [...STAGE_IDS, "rejected"], description: "Jen klienti v této fázi; rejected = odmítnutí." },
        limit: { type: "integer", minimum: 1, maximum: 200, description: "Max. počet výsledků (výchozí 50)." },
      },
    },
    annotations: READ_ONLY,
    async run(args, { store }) {
      const board = await readBoard(store);
      const query = fold(str(args, "query"));
      const queryDigits = digits(query);
      const stage = oneOf(args, "stage", [...STAGE_IDS, "rejected"] as const);

      const found = Object.values(board.companies)
        .filter((c) => {
          if (stage === "rejected" && !c.isRejected) return false;
          if (stage && stage !== "rejected" && (c.status !== stage || c.isRejected)) return false;
          if (!query) return true;
          const haystack = fold([c.name, c.contactPerson, c.email, c.phone, c.website, c.address, c.notes, c.source].join(" "));
          return haystack.includes(query) || (queryDigits.length >= 4 && digits(c.phone).includes(queryDigits));
        })
        .sort((a, b) => a.name.localeCompare(b.name, "cs"));

      const max = limit(args, 50);
      return { total: found.length, shown: Math.min(found.length, max), clients: found.slice(0, max).map((c) => companySummary(board, c)) };
    },
  },

  {
    name: "get_client",
    title: "Detail klienta",
    description: "Všechno o jednom klientovi: kontakty, poznámky, postup projektu, úkoly a historie aktivity.",
    inputSchema: { type: "object", properties: { client: CLIENT_REF }, required: ["client"] },
    annotations: READ_ONLY,
    async run(args, { store }) {
      const board = await readBoard(store);
      const company = findCompany(board, str(args, "client", { required: true })!);
      const tasks = Object.values(board.tasks).filter((t) => t.companyId === company.id);
      return {
        ...companySummary(board, company, true),
        openTasks: tasks.filter((t) => !t.isCompleted).sort(byDue).map((t) => taskSummary(board, t)),
        completedTasks: tasks
          .filter((t) => t.isCompleted)
          .sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? ""))
          .slice(0, 10)
          .map((t) => taskSummary(board, t)),
        activity: (board.activity ?? [])
          .filter((a) => a.companyId === company.id)
          .slice(0, 20)
          .map((a) => ({ at: a.at, text: describeActivity(a, false), note: a.note })),
      };
    },
  },

  {
    name: "add_client",
    title: "Přidat klienta",
    description:
      "Přidá nového klienta (firmu). Stačí název, ostatní je volitelné. Když už podobný klient existuje (stejný název, e-mail, web nebo telefon), nepřidá ho a vrátí existující záznam - pokud jde opravdu o jiného klienta, zavolej znovu s allowDuplicate: true.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string", description: "Název firmy / klienta." },
        ...COMPANY_FIELDS,
        notes: { type: "string", description: "Poznámky (co klient chce, rozpočet, domluva...)." },
        stage: { ...STAGE, description: `${STAGE.description} Výchozí lead.` },
        allowDuplicate: { type: "boolean", description: "Přidat i přes podobného existujícího klienta." },
      },
      required: ["name"],
    },
    annotations: WRITE,
    async run(args, { store }) {
      const name = str(args, "name", { required: true, max: 200 })!;
      const input = {
        name,
        contactPerson: str(args, "contactPerson", { max: 200 }),
        email: str(args, "email", { max: 200 }),
        phone: str(args, "phone", { max: 60 }),
        website: str(args, "website", { max: 300 }),
        address: str(args, "address", { max: 300 }),
        source: str(args, "source", { max: 100 }),
        notes: str(args, "notes", { max: 10000 }),
        priority: oneOf(args, "priority", PRIORITY_IDS) ?? "Medium",
        revenue: amount(args, "revenue") ?? 0,
        stage: oneOf(args, "stage", STAGE_IDS) ?? "lead",
        lastContact: isoDate(args, "lastContact"),
      };

      return mutate(store, (board) => {
        const duplicates = args.allowDuplicate === true ? [] : duplicatesOf(board, input);
        if (duplicates.length > 0) {
          throw new ToolError(
            `Nepřidáno - podobný klient už existuje: ${duplicates
              .map((c) => `${c.name} (id ${c.id}, ${getStage(c.status).label})`)
              .join("; ")}. Pokud jde o jiného klienta, zavolej add_client znovu s allowDuplicate: true; jinak uprav existujícího přes update_client.`
          );
        }

        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        const lastContact = input.lastContact ?? (input.stage === "contacted" ? today() : undefined);
        const company: Company = {
          id,
          name: input.name,
          website: input.website ?? "",
          email: input.email ?? "",
          address: input.address ?? "",
          phone: input.phone ?? "",
          isContacted: !!lastContact,
          lastContact: lastContact ?? "",
          notes: input.notes ?? "",
          priority: input.priority,
          revenue: input.revenue,
          status: input.stage,
          contactPerson: input.contactPerson || undefined,
          source: input.source || undefined,
          createdAt: now,
          updatedAt: now,
          wonAt: input.stage === "done" ? now : undefined,
          checklist: input.stage === "in-progress" ? templateChecklist() : undefined,
        };

        const column = board.columns[input.stage];
        const next: BoardData = {
          ...board,
          companies: { ...board.companies, [id]: company },
          columns: { ...board.columns, [column.id]: { ...column, companyIds: [...column.companyIds, id] } },
          activity: withActivity(board, { type: "company_created", companyId: id, label: company.name, to: column.id }),
        };
        return { next, result: { added: companySummary(next, company, true) } };
      });
    },
  },

  {
    name: "update_client",
    title: "Upravit klienta",
    description:
      "Změní údaje klienta. Pošli jen pole, která se mají změnit (prázdný text pole vymaže). Pro přidání poznámky bez přepsání stávajících použij appendNote. Fázi měň přes move_client, kontakt zapisuj přes log_contact.",
    inputSchema: {
      type: "object",
      properties: {
        client: CLIENT_REF,
        name: { type: "string", description: "Nový název." },
        ...COMPANY_FIELDS,
        notes: { type: "string", description: "Nahradí celé poznámky." },
        appendNote: { type: "string", description: "Připíše poznámku s dnešním datem na konec stávajících poznámek." },
      },
      required: ["client"],
    },
    annotations: WRITE,
    async run(args, { store }) {
      const ref = str(args, "client", { required: true })!;
      return mutate(store, (board) => {
        const company = findCompany(board, ref);
        const changes: Partial<Company> = {};

        const text = (key: keyof Company & string, max: number) => {
          const value = str(args, key, { max });
          if (value !== undefined) (changes as Record<string, unknown>)[key] = value;
        };
        const name = str(args, "name", { max: 200 });
        if (name) changes.name = name;
        text("email", 200);
        text("phone", 60);
        text("website", 300);
        text("address", 300);
        text("notes", 10000);
        const contactPerson = str(args, "contactPerson", { max: 200 });
        if (contactPerson !== undefined) changes.contactPerson = contactPerson || undefined;
        const source = str(args, "source", { max: 100 });
        if (source !== undefined) changes.source = source || undefined;
        const priority = oneOf(args, "priority", PRIORITY_IDS);
        if (priority) changes.priority = priority;
        const revenue = amount(args, "revenue");
        if (revenue !== undefined) changes.revenue = revenue;
        const lastContact = isoDate(args, "lastContact");
        if (lastContact) {
          changes.lastContact = lastContact;
          changes.isContacted = true;
        }
        const note = str(args, "appendNote", { max: 5000 });
        if (note) {
          const base = changes.notes ?? company.notes ?? "";
          changes.notes = `${base.trimEnd()}${base.trim() ? "\n\n" : ""}${czDate(today())}: ${note}`;
        }

        if (Object.keys(changes).length === 0) throw new ToolError("Není co měnit - pošli aspoň jedno pole.");

        const updated: Company = { ...company, ...changes, updatedAt: new Date().toISOString() };
        const next = { ...board, companies: { ...board.companies, [company.id]: updated } };
        return { next, result: { updated: companySummary(next, updated, true) } };
      });
    },
  },

  {
    name: "move_client",
    title: "Přesunout do fáze",
    description:
      "Přesune klienta do jiné fáze. Přesun do Kontaktováno označí nekontaktovaného klienta jako kontaktovaného dnes, do V realizaci připraví kroky projektu, do Hotovo zapíše datum výhry.",
    inputSchema: { type: "object", properties: { client: CLIENT_REF, stage: STAGE }, required: ["client", "stage"] },
    annotations: WRITE,
    async run(args, { store }) {
      const ref = str(args, "client", { required: true })!;
      const stage = oneOf(args, "stage", STAGE_IDS);
      if (!stage) throw new ToolError('Chybí povinný parametr "stage".');
      return mutate(store, (board) => {
        const company = findCompany(board, ref);
        if (company.status === stage) {
          return { next: board, result: { message: `${company.name} už je ve fázi ${getStage(stage).label}.` } };
        }
        const next = moveTo(board, company, stage);
        return {
          next,
          result: {
            message: `${company.name}: ${getStage(company.status).label} → ${getStage(stage).label}`,
            client: companySummary(next, next.companies[company.id]),
          },
        };
      });
    },
  },

  {
    name: "log_contact",
    title: "Zapsat kontakt",
    description: "Zapíše, že proběhl kontakt s klientem (dnešní datum), s volitelnou poznámkou, co se domluvilo.",
    inputSchema: {
      type: "object",
      properties: {
        client: CLIENT_REF,
        channel: { type: "string", enum: CHANNEL_IDS, description: "phone = telefon, email, meeting = schůzka, message = zpráva." },
        note: { type: "string", description: "Co se domluvilo." },
      },
      required: ["client"],
    },
    annotations: WRITE,
    async run(args, { store }) {
      const ref = str(args, "client", { required: true })!;
      const channel = oneOf(args, "channel", CHANNEL_IDS);
      const note = str(args, "note", { max: 5000 }) || undefined;
      return mutate(store, (board) => {
        const company = findCompany(board, ref);
        const updated: Company = { ...company, isContacted: true, lastContact: today(), updatedAt: new Date().toISOString() };
        const next = {
          ...board,
          companies: { ...board.companies, [company.id]: updated },
          activity: withActivity(board, { type: "contact_logged", companyId: company.id, label: company.name, note, channel }),
        };
        return { next, result: { message: `Kontakt s ${company.name} zapsán (${czDate(today())}).` } };
      });
    },
  },

  {
    name: "set_client_rejected",
    title: "Odmítnuto / obnovit",
    description: "Označí klienta jako odmítnutého (rejected: true), nebo ho vrátí mezi aktivní (rejected: false).",
    inputSchema: {
      type: "object",
      properties: { client: CLIENT_REF, rejected: { type: "boolean", description: "true = odmítnuto, false = obnovit." } },
      required: ["client", "rejected"],
    },
    annotations: WRITE,
    async run(args, { store }) {
      const ref = str(args, "client", { required: true })!;
      if (typeof args.rejected !== "boolean") throw new ToolError('Parametr "rejected" musí být true nebo false.');
      const rejected = args.rejected;
      return mutate(store, (board) => {
        const company = findCompany(board, ref);
        if (!!company.isRejected === rejected) {
          return { next: board, result: { message: `${company.name} už ${rejected ? "je odmítnutý" : "je aktivní"}.` } };
        }
        const now = new Date().toISOString();
        const updated: Company = rejected
          ? { ...company, isRejected: true, rejectedAt: now, updatedAt: now }
          : { ...company, isRejected: false, rejectedAt: undefined, updatedAt: now };
        const next = {
          ...board,
          companies: { ...board.companies, [company.id]: updated },
          activity: withActivity(board, { type: rejected ? "rejected" : "restored", companyId: company.id, label: company.name }),
        };
        return { next, result: { message: rejected ? `${company.name} označen jako odmítnutý.` : `${company.name} je zase aktivní.` } };
      });
    },
  },

  {
    name: "list_tasks",
    title: "Úkoly",
    description: "Seznam úkolů. Výchozí jsou všechny nesplněné seřazené podle termínu.",
    inputSchema: {
      type: "object",
      properties: {
        filter: {
          type: "string",
          enum: ["open", "overdue", "today", "upcoming", "completed", "all"],
          description: "open = nesplněné (výchozí), overdue = po termínu, today = dnes, upcoming = příštích 7 dní, completed = splněné, all = vše.",
        },
        client: { ...CLIENT_REF, description: "Jen úkoly tohoto klienta (id nebo název)." },
        limit: { type: "integer", minimum: 1, maximum: 200, description: "Max. počet výsledků (výchozí 50)." },
      },
    },
    annotations: READ_ONLY,
    async run(args, { store }) {
      const board = await readBoard(store);
      const filter = oneOf(args, "filter", ["open", "overdue", "today", "upcoming", "completed", "all"] as const) ?? "open";
      const clientRef = str(args, "client");
      const companyId = clientRef ? findCompany(board, clientRef).id : undefined;

      const day = today();
      const weekLater = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Prague" }).format(new Date(Date.now() + 7 * 86_400_000));
      const due = (t: Task) => t.dueDate.slice(0, 10);

      let tasks = Object.values(board.tasks).filter((t) => !companyId || t.companyId === companyId);
      if (filter === "open") tasks = tasks.filter((t) => !t.isCompleted);
      if (filter === "overdue") tasks = tasks.filter((t) => !t.isCompleted && due(t) < day);
      if (filter === "today") tasks = tasks.filter((t) => !t.isCompleted && due(t) === day);
      if (filter === "upcoming") tasks = tasks.filter((t) => !t.isCompleted && due(t) > day && due(t) <= weekLater);
      if (filter === "completed") tasks = tasks.filter((t) => t.isCompleted);

      tasks.sort(filter === "completed" ? (a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? "") : byDue);
      const max = limit(args, 50);
      return { today: day, total: tasks.length, shown: Math.min(tasks.length, max), tasks: tasks.slice(0, max).map((t) => taskSummary(board, t)) };
    },
  },

  {
    name: "add_task",
    title: "Přidat úkol",
    description: "Přidá úkol ke klientovi (úkol se vždy váže ke klientovi). Bez data je termín dnes, bez času je to celodenní úkol.",
    inputSchema: {
      type: "object",
      properties: {
        client: CLIENT_REF,
        title: { type: "string", description: "Co je potřeba udělat." },
        description: { type: "string", description: "Podrobnosti." },
        dueDate: DATE("Termín (RRRR-MM-DD), výchozí dnes."),
        dueTime: { type: "string", pattern: "^\\d{1,2}:\\d{2}$", description: "Čas (HH:MM). Bez něj je úkol celodenní." },
        priority: PRIORITY,
        repeat: { type: "string", enum: REPEAT_IDS, description: "Opakování po splnění." },
      },
      required: ["client", "title"],
    },
    annotations: WRITE,
    async run(args, { store }) {
      const ref = str(args, "client", { required: true })!;
      const title = str(args, "title", { required: true, max: 300 })!;
      const description = str(args, "description", { max: 5000 }) ?? "";
      const dueDate = isoDate(args, "dueDate") ?? today();
      const dueTime = clock(args, "dueTime");
      const priority = oneOf(args, "priority", PRIORITY_IDS) ?? "Medium";
      const repeat = oneOf(args, "repeat", REPEAT_IDS);

      return mutate(store, (board) => {
        const company = findCompany(board, ref);
        const id = crypto.randomUUID();
        const task: Task = {
          id,
          companyId: company.id,
          title,
          description,
          priority,
          dueDate,
          dueTime,
          isAllDay: !dueTime,
          isCompleted: false,
          createdAt: new Date().toISOString(),
          repeat,
        };
        const next = {
          ...board,
          tasks: { ...board.tasks, [id]: task },
          activity: withActivity(board, { type: "task_created", taskId: id, companyId: company.id, label: title }),
        };
        return { next, result: { added: taskSummary(next, task) } };
      });
    },
  },

  {
    name: "update_task",
    title: "Upravit úkol",
    description: "Změní úkol (název, popis, termín, čas, prioritu, opakování nebo klienta). Pošli jen pole, která se mají změnit.",
    inputSchema: {
      type: "object",
      properties: {
        task: TASK_REF,
        title: { type: "string" },
        description: { type: "string" },
        dueDate: DATE("Nový termín (RRRR-MM-DD)."),
        dueTime: { type: "string", description: "Nový čas (HH:MM); prázdný text = celodenní úkol." },
        priority: PRIORITY,
        repeat: { type: "string", enum: [...REPEAT_IDS, "none"], description: "Opakování; none = neopakovat." },
        client: { ...CLIENT_REF, description: "Přesunout úkol k jinému klientovi." },
      },
      required: ["task"],
    },
    annotations: WRITE,
    async run(args, { store }) {
      const ref = str(args, "task", { required: true })!;
      return mutate(store, (board) => {
        const task = findTask(board, ref);
        const changes: Partial<Task> = {};
        const title = str(args, "title", { max: 300 });
        if (title) changes.title = title;
        const description = str(args, "description", { max: 5000 });
        if (description !== undefined) changes.description = description;
        const dueDate = isoDate(args, "dueDate");
        if (dueDate) changes.dueDate = dueDate;
        if (args.dueTime !== undefined) {
          const time = clock(args, "dueTime");
          changes.dueTime = time;
          changes.isAllDay = !time;
        }
        const priority = oneOf(args, "priority", PRIORITY_IDS);
        if (priority) changes.priority = priority;
        const repeat = oneOf(args, "repeat", [...REPEAT_IDS, "none"] as const);
        if (repeat) changes.repeat = repeat === "none" ? undefined : repeat;
        const clientRef = str(args, "client");
        if (clientRef) changes.companyId = findCompany(board, clientRef).id;

        if (Object.keys(changes).length === 0) throw new ToolError("Není co měnit - pošli aspoň jedno pole.");
        const updated: Task = { ...task, ...changes };
        const next = { ...board, tasks: { ...board.tasks, [task.id]: updated } };
        return { next, result: { updated: taskSummary(next, updated) } };
      });
    },
  },

  {
    name: "complete_task",
    title: "Splnit úkol",
    description: "Označí úkol jako splněný (done: false ho vrátí zpět). U opakovaného úkolu se rovnou naplánuje další výskyt.",
    inputSchema: {
      type: "object",
      properties: { task: TASK_REF, done: { type: "boolean", description: "Výchozí true." } },
      required: ["task"],
    },
    annotations: WRITE,
    async run(args, { store }) {
      const ref = str(args, "task", { required: true })!;
      const done = args.done === undefined ? true : args.done === true;
      return mutate(store, (board) => {
        const task = findTask(board, ref);
        if (task.isCompleted === done) {
          return { next: board, result: { message: `Úkol „${task.title}“ už ${done ? "je splněný" : "není splněný"}.` } };
        }

        const tasks = { ...board.tasks };
        let nextTaskId = task.nextTaskId;
        let scheduled: Task | undefined;
        if (done && task.repeat) {
          nextTaskId = crypto.randomUUID();
          scheduled = {
            ...task,
            id: nextTaskId,
            dueDate: nextOccurrence(task.dueDate, task.repeat),
            isCompleted: false,
            completedAt: undefined,
            nextTaskId: undefined,
            createdAt: new Date().toISOString(),
          };
          tasks[nextTaskId] = scheduled;
        } else if (!done && task.nextTaskId) {
          if (tasks[task.nextTaskId] && !tasks[task.nextTaskId].isCompleted) delete tasks[task.nextTaskId];
          nextTaskId = undefined;
        }
        tasks[task.id] = { ...task, isCompleted: done, completedAt: done ? new Date().toISOString() : undefined, nextTaskId };

        const next = {
          ...board,
          tasks,
          activity: withActivity(board, {
            type: done ? "task_completed" : "task_reopened",
            taskId: task.id,
            companyId: task.companyId,
            label: task.title,
          }),
        };
        return {
          next,
          result: {
            message: done ? `Splněno: ${task.title}` : `Znovu otevřeno: ${task.title}`,
            nextOccurrence: scheduled ? taskSummary(next, scheduled) : undefined,
          },
        };
      });
    },
  },
];

export const SERVER_INSTRUCTIONS = `Web Manager je osobní CRM pro zakázky na tvorbu webů.
Klient (firma) prochází fázemi lead (Potenciální) → contacted (Kontaktováno) → in-progress (V realizaci) → done (Hotovo) a může být označený jako odmítnutý.
Ceny jsou v Kč. Úkoly se vždy vážou ke klientovi. Klienty a úkoly lze zadat názvem nebo id; když název není jednoznačný, nástroj vrátí kandidáty s id.
add_client sám hlídá duplicity. Mazat klienty ani úkoly přes konektor nejde - to se dělá v aplikaci.
Změny se v otevřené aplikaci objeví po návratu do jejího okna.`;
