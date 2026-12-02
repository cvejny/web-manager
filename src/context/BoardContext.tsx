"use client";

import React, { createContext, useCallback, useContext, useEffect, useRef, useState, ReactNode } from "react";
import { BoardData, ChecklistItem, Company, Task } from "@/types";
import { boardHasContent, emptyBoard, nextOccurrence, normalizeBoardData, pushActivity } from "@/lib/board";
import { diffBoards, isEmptyChange, mergeBoards } from "@/lib/sync";
import { todayISODate } from "@/lib/format";
import { CHECKLIST_TEMPLATE } from "@/lib/meta";

/** Klíč, pod kterým data ležela dřív jen v prohlížeči. Používá se k jednorázové migraci. */
const LEGACY_STORAGE_KEY = "crm-board-data";
/** Lokální kopie pro případ, že server zrovna není dostupný. */
const LOCAL_BACKUP_KEY = "web-manager:last-known-board";
const SAVE_DEBOUNCE_MS = 600;

export type SyncState = "loading" | "idle" | "saving" | "error";

export type NewCompany = Omit<Company, "id" | "status">;
export type NewTask = Omit<Task, "id" | "isCompleted" | "createdAt">;

interface BoardContextType {
  boardData: BoardData;
  syncState: SyncState;
  syncError: string | null;
  /** Jednorázové upozornění pro UI (např. data obnovená z prohlížeče). */
  notice: SyncNotice;
  clearNotice: () => void;
  replaceBoardData: (data: BoardData) => void;

  addCompany: (company: NewCompany, status?: string) => string;
  updateCompany: (id: string, updatedFields: Partial<Company>) => void;
  deleteCompany: (id: string) => void;
  /** Přesune firmu do sloupce; `beforeId` = firma, před kterou se má zařadit (jinak na konec). */
  moveCompany: (companyId: string, destCol: string, beforeId?: string | null) => void;
  logContact: (id: string, details?: { note?: string; channel?: string }) => void;
  rejectCompany: (id: string) => void;
  restoreCompany: (id: string) => void;

  addTask: (task: NewTask) => string;
  updateTask: (id: string, updatedFields: Partial<Task>) => void;
  deleteTask: (id: string) => void;
  toggleTaskStatus: (id: string) => void;

  startChecklist: (companyId: string) => void;
  addChecklistItem: (companyId: string, label: string) => void;
  toggleChecklistItem: (companyId: string, itemId: string) => void;
  renameChecklistItem: (companyId: string, itemId: string, label: string) => void;
  removeChecklistItem: (companyId: string, itemId: string) => void;

  /** Aktuální stav dat - pro "Vrátit" po smazání. */
  getSnapshot: () => BoardData;
}

const BoardContext = createContext<BoardContextType | undefined>(undefined);

function readLocalBackup(): BoardData | null {
  try {
    const raw =
      localStorage.getItem(LOCAL_BACKUP_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
    return raw ? normalizeBoardData(JSON.parse(raw) as BoardData) : null;
  } catch {
    return null;
  }
}

/**
 * Starší kopie dat, které by se jinak přepsaly (max. 5 nejnovějších).
 * Když se prohlížeč a server rozejdou, nic se tím nezahodí.
 */
const BACKUP_HISTORY_KEY = "web-manager:backup-history";

export interface StashedBackup {
  savedAt: string;
  reason: "local-before-sync" | "server-before-restore";
  companies: number;
  tasks: number;
  data: BoardData;
}

function stashCopy(data: BoardData, reason: StashedBackup["reason"]) {
  try {
    const raw = localStorage.getItem(BACKUP_HISTORY_KEY);
    const list: StashedBackup[] = raw ? JSON.parse(raw) : [];
    const entry: StashedBackup = {
      savedAt: new Date().toISOString(),
      reason,
      companies: Object.keys(data.companies).length,
      tasks: Object.keys(data.tasks).length,
      data,
    };
    localStorage.setItem(BACKUP_HISTORY_KEY, JSON.stringify([entry, ...(Array.isArray(list) ? list : [])].slice(0, 5)));
  } catch {
    // plné úložiště - hlavní kopie zůstává v LOCAL_BACKUP_KEY
  }
}

/** Čas poslední změny, kterou data obsahují (aktivita, úpravy firem, úkoly). */
function lastChange(board: BoardData): number {
  let max = 0;
  const bump = (value?: string) => {
    const t = value ? Date.parse(value) : NaN;
    if (!Number.isNaN(t) && t > max) max = t;
  };
  for (const a of board.activity ?? []) bump(a.at);
  for (const c of Object.values(board.companies)) {
    bump(c.updatedAt);
    bump(c.createdAt);
  }
  for (const t of Object.values(board.tasks)) {
    bump(t.createdAt);
    bump(t.completedAt);
  }
  return max;
}

export type SyncNotice = { kind: "restored-local"; companies: number; tasks: number } | null;

const nowISO = () => new Date().toISOString();

function templateChecklist(): ChecklistItem[] {
  return CHECKLIST_TEMPLATE.map((label) => ({ id: crypto.randomUUID(), label, done: false }));
}

export function BoardProvider({ children }: { children: ReactNode }) {
  const [boardData, setBoardData] = useState<BoardData>(emptyBoard);
  const [isLoaded, setIsLoaded] = useState(false);
  const [syncState, setSyncState] = useState<SyncState>("loading");
  const [syncError, setSyncError] = useState<string | null>(null);
  const [notice, setNotice] = useState<SyncNotice>(null);

  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Poslední podoba dat, o které víme, že je na serveru. Posílá se jen rozdíl proti ní. */
  const synced = useRef<BoardData | null>(null);
  const latestData = useRef<BoardData>(boardData);
  /**
   * Na server smíme zapisovat až ve chvíli, kdy víme, co na něm je.
   * Když se načtení nepovede, nesmí se prázdný (nebo starý) stav z prohlížeče
   * propsat přes data na serveru.
   */
  const canSave = useRef(false);
  /** Uživatel právě smazal poslední data - jen tehdy smí na server odejít prázdný stav. */
  const allowEmptyOnce = useRef(false);
  const loading = useRef(false);

  const persist = useCallback(async (data: BoardData, options?: { keepalive?: boolean }) => {
    if (!canSave.current) return;
    const change = diffBoards(synced.current ?? emptyBoard(), data);
    if (isEmptyChange(change)) return;

    const allowEmpty = allowEmptyOnce.current;
    setSyncState("saving");
    try {
      const response = await fetch("/api/data", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...(allowEmpty ? { "x-allow-empty": "1" } : {}) },
        body: JSON.stringify(change),
        keepalive: options?.keepalive,
      });

      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.error ?? "Uložení na server selhalo.");
      }

      synced.current = data;
      if (allowEmpty) allowEmptyOnce.current = false;
      setSyncError(null);
      setSyncState("idle");
    } catch (error) {
      setSyncError(error instanceof Error ? error.message : "Uložení na server selhalo.");
      setSyncState("error");
    }
  }, []);

  // Načtení dat ze serveru a porovnání s kopií v prohlížeči.
  const load = useCallback(async () => {
    if (loading.current) return;
    loading.current = true;
    try {
      const response = await fetch("/api/data", { cache: "no-store" });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.error ?? "Načtení dat ze serveru selhalo.");
      }

      const body = await response.json();
      const raw: BoardData | null = body?.data ?? null;
      const server = raw ? normalizeBoardData(raw) : null;
      const local = readLocalBackup();
      synced.current = server;

      // Prohlížeč má data a server ne (nebo starší) -> obnovíme server z prohlížeče.
      const localIsNewer =
        local !== null &&
        boardHasContent(local) &&
        (!server || !boardHasContent(server) || lastChange(local) > lastChange(server));

      if (localIsNewer && local) {
        // Sloučíme: nic ze serveru se nezahodí, u stejných záznamů vyhrává novější kopie v prohlížeči.
        if (server && boardHasContent(server)) stashCopy(server, "server-before-restore");
        const merged = server ? mergeBoards(server, local) : local;
        canSave.current = true;
        setBoardData(merged);
        if (!server || !boardHasContent(server)) {
          setNotice({
            kind: "restored-local",
            companies: Object.keys(merged.companies).length,
            tasks: Object.keys(merged.tasks).length,
          });
        }
        await persist(merged);
        return;
      }

      if (server) {
        // Kopie v prohlížeči se teď přepíše daty ze serveru - starší verzi si necháme stranou.
        if (local && boardHasContent(local) && JSON.stringify(local) !== JSON.stringify(server)) {
          stashCopy(local, "local-before-sync");
        }
        setBoardData(server);
      }
      canSave.current = true;
      setSyncError(null);
      setSyncState("idle");
    } catch (error) {
      canSave.current = false;
      const local = readLocalBackup();
      if (local) setBoardData(local);
      setSyncError(error instanceof Error ? error.message : "Načtení dat ze serveru selhalo.");
      setSyncState("error");
    } finally {
      loading.current = false;
      setIsLoaded(true);
    }
  }, [persist]);

  useEffect(() => {
    // load() je asynchronní: stav nastavuje až po odpovědi serveru, ne synchronně v efektu.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  /**
   * Dotažení změn, které na server zapsal někdo jiný (Claude přes MCP, telefon).
   * Běží jen když tu nic nečeká na uložení, aby se nepřepsala rozdělaná práce.
   */
  const refreshing = useRef(false);
  const refresh = useCallback(async () => {
    if (!canSave.current || loading.current || refreshing.current || !synced.current) return;
    const before = latestData.current;
    if (!isEmptyChange(diffBoards(synced.current, before))) return;

    refreshing.current = true;
    try {
      const response = await fetch("/api/data", { cache: "no-store" });
      if (!response.ok) return;
      const body = await response.json();
      if (!body?.data) return;
      const server = normalizeBoardData(body.data as BoardData);
      // Mezitím se tu něco změnilo - zkusíme to příště.
      if (latestData.current !== before || !synced.current) return;
      if (isEmptyChange(diffBoards(synced.current, server))) return;
      synced.current = server;
      setBoardData(server);
    } catch {
      // bez sítě nevadí, zkusí se to při dalším návratu do okna
    } finally {
      refreshing.current = false;
    }
  }, []);

  // Návrat do okna: když se načtení nepovedlo, zkusíme ho znovu, jinak dotáhneme novinky.
  // Dokud je okno aktivní, kontrolujeme to i průběžně.
  useEffect(() => {
    const wake = () => {
      if (document.visibilityState !== "visible") return;
      if (!canSave.current) void load();
      else void refresh();
    };
    const tick = () => {
      if (!canSave.current) wake();
      else if (document.hasFocus()) void refresh();
    };
    window.addEventListener("focus", wake);
    document.addEventListener("visibilitychange", wake);
    const id = setInterval(tick, 15_000);
    return () => {
      window.removeEventListener("focus", wake);
      document.removeEventListener("visibilitychange", wake);
      clearInterval(id);
    };
  }, [load, refresh]);

  // Každá změna se zazálohuje lokálně a se zpožděním odešle na server.
  useEffect(() => {
    latestData.current = boardData;
    if (!isLoaded) return;

    // Prázdný stav nikdy nepřepíše neprázdnou kopii v prohlížeči (kromě smazání uživatelem).
    try {
      const existing = canSave.current ? null : readLocalBackup();
      if (boardHasContent(boardData) || allowEmptyOnce.current || !boardHasContent(existing)) {
        localStorage.setItem(LOCAL_BACKUP_KEY, JSON.stringify(boardData));
      }
    } catch {
      // např. plné nebo zakázané úložiště - server je stejně hlavní zdroj
    }

    if (!canSave.current) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      void persist(boardData);
    }, SAVE_DEBOUNCE_MS);

    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [boardData, isLoaded, persist]);

  // Když se zavírá karta, dourovnáme rozdělanou změnu, ať se neztratí.
  useEffect(() => {
    const flush = () => {
      if (document.visibilityState !== "hidden" || !canSave.current) return;
      if (saveTimer.current) clearTimeout(saveTimer.current);
      void persist(latestData.current, { keepalive: true });
    };

    document.addEventListener("visibilitychange", flush);
    return () => document.removeEventListener("visibilitychange", flush);
  }, [persist]);

  /* ---------------------------------------------------------------- */
  /* Firmy                                                             */
  /* ---------------------------------------------------------------- */

  const replaceBoardData = (data: BoardData) => {
    allowEmptyOnce.current = true;
    setBoardData(normalizeBoardData(data));
  };

  const addCompany = (companyData: NewCompany, status: string = "lead") => {
    const id = crypto.randomUUID();
    const now = nowISO();
    const company: Company = {
      ...companyData,
      id,
      status,
      createdAt: now,
      updatedAt: now,
      wonAt: status === "done" ? now : undefined,
      checklist: status === "in-progress" && !companyData.checklist?.length ? templateChecklist() : companyData.checklist,
    };

    setBoardData((prev) => {
      const column = prev.columns[status] ?? prev.columns.lead;
      return {
        ...prev,
        companies: { ...prev.companies, [id]: company },
        columns: {
          ...prev.columns,
          [column.id]: { ...column, companyIds: [...column.companyIds, id] },
        },
        activity: pushActivity(prev, { type: "company_created", companyId: id, label: company.name, to: column.id }),
      };
    });

    return id;
  };

  const updateCompany = (id: string, updatedFields: Partial<Company>) => {
    setBoardData((prev) => {
      if (!prev.companies[id]) return prev;
      return {
        ...prev,
        companies: {
          ...prev.companies,
          [id]: { ...prev.companies[id], ...updatedFields, updatedAt: nowISO() },
        },
      };
    });
  };

  const deleteCompany = (id: string) => {
    allowEmptyOnce.current = true;
    setBoardData((prev) => {
      const company = prev.companies[id];
      if (!company) return prev;

      const companies = { ...prev.companies };
      delete companies[id];

      // Úkoly smazané firmy by jinak visely jako "Neznámá firma".
      const tasks = Object.fromEntries(
        Object.entries(prev.tasks).filter(([, task]) => task.companyId !== id)
      );

      const column = prev.columns[company.status];
      return {
        ...prev,
        companies,
        tasks,
        columns: column
          ? { ...prev.columns, [column.id]: { ...column, companyIds: column.companyIds.filter((c) => c !== id) } }
          : prev.columns,
        activity: pushActivity(prev, { type: "company_deleted", label: company.name }),
      };
    });
  };

  const moveCompany = (companyId: string, destCol: string, beforeId?: string | null) => {
    setBoardData((prev) => {
      const company = prev.companies[companyId];
      const target = prev.columns[destCol];
      if (!company || !target) return prev;

      const fromCol = company.status;
      const columns = { ...prev.columns };

      if (columns[fromCol]) {
        columns[fromCol] = {
          ...columns[fromCol],
          companyIds: columns[fromCol].companyIds.filter((c) => c !== companyId),
        };
      }

      const base = columns[destCol].companyIds.filter((c) => c !== companyId);
      const at = beforeId ? base.indexOf(beforeId) : -1;
      columns[destCol] = {
        ...columns[destCol],
        companyIds: at >= 0 ? [...base.slice(0, at), companyId, ...base.slice(at)] : [...base, companyId],
      };

      if (fromCol === destCol) {
        return { ...prev, columns };
      }

      const now = nowISO();
      const updated: Company = {
        ...company,
        status: destCol,
        updatedAt: now,
        wonAt: destCol === "done" ? now : undefined,
      };
      // Vstup do realizace = rovnou připravit kroky projektu.
      if (destCol === "in-progress" && !company.checklist?.length) {
        updated.checklist = templateChecklist();
      }
      // Přesun do "Kontaktováno" u dosud nekontaktované firmy = kontakt proběhl dnes.
      if (destCol === "contacted" && !company.isContacted) {
        updated.isContacted = true;
        updated.lastContact = todayISODate();
      }

      return {
        ...prev,
        columns,
        companies: { ...prev.companies, [companyId]: updated },
        activity: pushActivity(prev, {
          type: "stage_changed",
          companyId,
          label: company.name,
          from: fromCol,
          to: destCol,
        }),
      };
    });
  };

  const logContact = (id: string, details?: { note?: string; channel?: string }) => {
    setBoardData((prev) => {
      const company = prev.companies[id];
      if (!company) return prev;
      const note = details?.note?.trim() || undefined;
      return {
        ...prev,
        companies: {
          ...prev.companies,
          [id]: { ...company, isContacted: true, lastContact: todayISODate(), updatedAt: nowISO() },
        },
        activity: pushActivity(prev, {
          type: "contact_logged",
          companyId: id,
          label: company.name,
          note,
          channel: details?.channel,
        }),
      };
    });
  };

  const rejectCompany = (id: string) => {
    setBoardData((prev) => {
      const company = prev.companies[id];
      if (!company) return prev;
      const now = nowISO();
      return {
        ...prev,
        companies: { ...prev.companies, [id]: { ...company, isRejected: true, rejectedAt: now, updatedAt: now } },
        activity: pushActivity(prev, { type: "rejected", companyId: id, label: company.name }),
      };
    });
  };

  const restoreCompany = (id: string) => {
    setBoardData((prev) => {
      const company = prev.companies[id];
      if (!company) return prev;
      return {
        ...prev,
        companies: {
          ...prev.companies,
          [id]: { ...company, isRejected: false, rejectedAt: undefined, updatedAt: nowISO() },
        },
        activity: pushActivity(prev, { type: "restored", companyId: id, label: company.name }),
      };
    });
  };

  /* ---------------------------------------------------------------- */
  /* Úkoly                                                             */
  /* ---------------------------------------------------------------- */

  const addTask = (taskData: NewTask) => {
    const id = crypto.randomUUID();
    const task: Task = { ...taskData, id, isCompleted: false, createdAt: nowISO() };

    setBoardData((prev) => ({
      ...prev,
      tasks: { ...prev.tasks, [id]: task },
      activity: pushActivity(prev, { type: "task_created", taskId: id, companyId: task.companyId, label: task.title }),
    }));

    return id;
  };

  const updateTask = (id: string, updatedFields: Partial<Task>) => {
    setBoardData((prev) => {
      if (!prev.tasks[id]) return prev;
      return { ...prev, tasks: { ...prev.tasks, [id]: { ...prev.tasks[id], ...updatedFields } } };
    });
  };

  const deleteTask = (id: string) => {
    allowEmptyOnce.current = true;
    setBoardData((prev) => {
      const tasks = { ...prev.tasks };
      delete tasks[id];
      return { ...prev, tasks };
    });
  };

  const toggleTaskStatus = (id: string) => {
    setBoardData((prev) => {
      const task = prev.tasks[id];
      if (!task) return prev;
      const isCompleted = !task.isCompleted;
      const tasks = { ...prev.tasks };

      let nextTaskId: string | undefined = task.nextTaskId;
      if (isCompleted && task.repeat) {
        // Splněný opakovaný úkol rovnou naplánuje další výskyt.
        nextTaskId = crypto.randomUUID();
        tasks[nextTaskId] = {
          ...task,
          id: nextTaskId,
          dueDate: nextOccurrence(task.dueDate, task.repeat),
          isCompleted: false,
          completedAt: undefined,
          nextTaskId: undefined,
          createdAt: nowISO(),
        };
      } else if (!isCompleted && task.nextTaskId) {
        // Vrácení splnění zruší i výskyt, který tím vznikl (pokud se na něm ještě nepracovalo).
        if (tasks[task.nextTaskId] && !tasks[task.nextTaskId].isCompleted) delete tasks[task.nextTaskId];
        nextTaskId = undefined;
      }

      tasks[id] = { ...task, isCompleted, completedAt: isCompleted ? nowISO() : undefined, nextTaskId };

      return {
        ...prev,
        tasks,
        activity: pushActivity(prev, {
          type: isCompleted ? "task_completed" : "task_reopened",
          taskId: id,
          companyId: task.companyId,
          label: task.title,
        }),
      };
    });
  };

  /* ---------------------------------------------------------------- */
  /* Checklist projektu                                                */
  /* ---------------------------------------------------------------- */

  const updateChecklist = (companyId: string, fn: (items: ChecklistItem[]) => ChecklistItem[]) => {
    setBoardData((prev) => {
      const company = prev.companies[companyId];
      if (!company) return prev;
      return {
        ...prev,
        companies: {
          ...prev.companies,
          [companyId]: { ...company, checklist: fn(company.checklist ?? []), updatedAt: nowISO() },
        },
      };
    });
  };

  const startChecklist = (companyId: string) => updateChecklist(companyId, (items) => (items.length ? items : templateChecklist()));

  const addChecklistItem = (companyId: string, label: string) => {
    const text = label.trim();
    if (!text) return;
    updateChecklist(companyId, (items) => [...items, { id: crypto.randomUUID(), label: text, done: false }]);
  };

  const toggleChecklistItem = (companyId: string, itemId: string) =>
    updateChecklist(companyId, (items) =>
      items.map((i) => (i.id === itemId ? { ...i, done: !i.done, doneAt: !i.done ? nowISO() : undefined } : i))
    );

  const renameChecklistItem = (companyId: string, itemId: string, label: string) => {
    const text = label.trim();
    if (!text) return;
    updateChecklist(companyId, (items) => items.map((i) => (i.id === itemId ? { ...i, label: text } : i)));
  };

  const removeChecklistItem = (companyId: string, itemId: string) =>
    updateChecklist(companyId, (items) => items.filter((i) => i.id !== itemId));

  const getSnapshot = useCallback(() => latestData.current, []);
  const clearNotice = useCallback(() => setNotice(null), []);

  if (!isLoaded) return null;

  return (
    <BoardContext.Provider
      value={{
        boardData,
        syncState,
        syncError,
        notice,
        clearNotice,
        replaceBoardData,
        addCompany,
        updateCompany,
        deleteCompany,
        moveCompany,
        logContact,
        rejectCompany,
        restoreCompany,
        addTask,
        updateTask,
        deleteTask,
        toggleTaskStatus,
        startChecklist,
        addChecklistItem,
        toggleChecklistItem,
        renameChecklistItem,
        removeChecklistItem,
        getSnapshot,
      }}
    >
      {children}
    </BoardContext.Provider>
  );
}

export function useBoard() {
  const context = useContext(BoardContext);
  if (context === undefined) {
    throw new Error("useBoard must be used within a BoardProvider");
  }
  return context;
}
