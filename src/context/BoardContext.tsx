"use client";

import React, { createContext, useContext, useState, useEffect, useRef, useCallback, ReactNode } from "react";
import { BoardData, Company, Task, initialBoardData } from "@/types";

/** Klíč, pod kterým data ležela dřív jen v prohlížeči. Používá se k jednorázové migraci. */
const LEGACY_STORAGE_KEY = "crm-board-data";
/** Lokální kopie pro případ, že server zrovna není dostupný. */
const LOCAL_BACKUP_KEY = "web-manager:last-known-board";
const SAVE_DEBOUNCE_MS = 600;

export type SyncState = "loading" | "idle" | "saving" | "error";

interface BoardContextType {
  boardData: BoardData;
  syncState: SyncState;
  syncError: string | null;
  replaceBoardData: (data: BoardData) => void;
  addCompany: (company: Omit<Company, "id" | "status">, status?: string) => void;
  updateCompany: (id: string, updatedFields: Partial<Company>) => void;
  deleteCompany: (id: string) => void;
  moveCompany: (companyId: string, sourceCol: string, destCol: string, sourceIndex: number, destIndex: number) => void;
  addTask: (task: Omit<Task, "id" | "isCompleted" | "createdAt">) => void;
  updateTask: (id: string, updatedFields: Partial<Task>) => void;
  deleteTask: (id: string) => void;
  toggleTaskStatus: (id: string) => void;
  rejectCompany: (id: string) => void;
  restoreCompany: (id: string) => void;
}

const BoardContext = createContext<BoardContextType | undefined>(undefined);

function readLocalBackup(): BoardData | null {
  try {
    const raw =
      localStorage.getItem(LOCAL_BACKUP_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as BoardData) : null;
  } catch {
    return null;
  }
}

export function BoardProvider({ children }: { children: ReactNode }) {
  const [boardData, setBoardData] = useState<BoardData>(initialBoardData);
  const [isLoaded, setIsLoaded] = useState(false);
  const [syncState, setSyncState] = useState<SyncState>("loading");
  const [syncError, setSyncError] = useState<string | null>(null);

  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Poslední podoba dat, o které víme, že je na serveru. Brání zbytečným zápisům. */
  const lastSynced = useRef<string | null>(null);
  const latestData = useRef<BoardData>(initialBoardData);

  const persist = useCallback(async (data: BoardData, options?: { keepalive?: boolean }) => {
    const serialized = JSON.stringify(data);
    if (serialized === lastSynced.current) return;

    setSyncState("saving");
    try {
      const response = await fetch("/api/data", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: serialized,
        keepalive: options?.keepalive,
      });

      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.error ?? "Uložení na server selhalo.");
      }

      lastSynced.current = serialized;
      setSyncError(null);
      setSyncState("idle");
    } catch (error) {
      setSyncError(error instanceof Error ? error.message : "Uložení na server selhalo.");
      setSyncState("error");
    }
  }, []);

  // Načtení dat ze serveru (a jednorázová migrace z prohlížeče).
  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const response = await fetch("/api/data", { cache: "no-store" });
        if (!response.ok) {
          const body = await response.json().catch(() => null);
          throw new Error(body?.error ?? "Načtení dat ze serveru selhalo.");
        }

        const body = await response.json();
        if (cancelled) return;

        if (body?.data) {
          setBoardData(body.data);
          lastSynced.current = JSON.stringify(body.data);
          setSyncState("idle");
          return;
        }

        // V úložišti zatím nic není - vezmeme, co leží v prohlížeči, a vytlačíme to nahoru.
        const local = readLocalBackup();
        if (local) {
          setBoardData(local);
          await persist(local);
        } else {
          setSyncState("idle");
        }
      } catch (error) {
        if (cancelled) return;

        const local = readLocalBackup();
        if (local) setBoardData(local);
        setSyncError(
          error instanceof Error ? error.message : "Načtení dat ze serveru selhalo."
        );
        setSyncState("error");
      } finally {
        if (!cancelled) setIsLoaded(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [persist]);

  // Každá změna se zazálohuje lokálně a se zpožděním odešle na server.
  useEffect(() => {
    latestData.current = boardData;
    if (!isLoaded) return;

    try {
      localStorage.setItem(LOCAL_BACKUP_KEY, JSON.stringify(boardData));
    } catch {
      // např. plné nebo zakázané úložiště - server je stejně hlavní zdroj
    }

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
      if (document.visibilityState !== "hidden") return;
      if (saveTimer.current) clearTimeout(saveTimer.current);
      void persist(latestData.current, { keepalive: true });
    };

    document.addEventListener("visibilitychange", flush);
    return () => document.removeEventListener("visibilitychange", flush);
  }, [persist]);

  const replaceBoardData = (data: BoardData) => {
    setBoardData(data);
  };

  const addCompany = (companyData: Omit<Company, "id" | "status">, status: string = "lead") => {
    const newId = crypto.randomUUID();
    const newCompany: Company = {
      ...companyData,
      id: newId,
      status,
    };

    setBoardData((prev) => {
      const newCompanies = { ...prev.companies, [newId]: newCompany };
      const newCol = {
        ...prev.columns[status],
        companyIds: [...prev.columns[status].companyIds, newId],
      };
      return {
        ...prev,
        companies: newCompanies,
        columns: { ...prev.columns, [status]: newCol },
      };
    });
  };

  const updateCompany = (id: string, updatedFields: Partial<Company>) => {
    setBoardData((prev) => ({
      ...prev,
      companies: {
        ...prev.companies,
        [id]: { ...prev.companies[id], ...updatedFields },
      },
    }));
  };

  const deleteCompany = (id: string) => {
    setBoardData((prev) => {
      const company = prev.companies[id];
      if (!company) return prev;
      
      const newCompanies = { ...prev.companies };
      delete newCompanies[id];

      const status = company.status;
      const newCol = {
        ...prev.columns[status],
        companyIds: prev.columns[status].companyIds.filter((cId) => cId !== id),
      };

      return {
        ...prev,
        companies: newCompanies,
        columns: { ...prev.columns, [status]: newCol },
      };
    });
  };

  const moveCompany = (companyId: string, sourceCol: string, destCol: string, sourceIndex: number, destIndex: number) => {
    setBoardData((prev) => {
      if (sourceCol === destCol) {
        const column = prev.columns[sourceCol];
        const newCompanyIds = Array.from(column.companyIds);
        newCompanyIds.splice(sourceIndex, 1);
        newCompanyIds.splice(destIndex, 0, companyId);
        
        return {
          ...prev,
          columns: {
            ...prev.columns,
            [sourceCol]: { ...column, companyIds: newCompanyIds },
          },
        };
      } else {
        const srcCol = prev.columns[sourceCol];
        const dstCol = prev.columns[destCol];
        
        const newSrcIds = Array.from(srcCol.companyIds);
        newSrcIds.splice(sourceIndex, 1);
        
        const newDstIds = Array.from(dstCol.companyIds);
        newDstIds.splice(destIndex, 0, companyId);
        
        return {
          ...prev,
          companies: {
            ...prev.companies,
            [companyId]: { ...prev.companies[companyId], status: destCol },
          },
          columns: {
            ...prev.columns,
            [sourceCol]: { ...srcCol, companyIds: newSrcIds },
            [destCol]: { ...dstCol, companyIds: newDstIds },
          },
        };
      }
    });
  };

  const addTask = (taskData: Omit<Task, "id" | "isCompleted" | "createdAt">) => {
    const newId = crypto.randomUUID();
    const newTask: Task = {
      ...taskData,
      id: newId,
      isCompleted: false,
      createdAt: new Date().toISOString(),
    };

    setBoardData((prev) => ({
      ...prev,
      tasks: { ...prev.tasks, [newId]: newTask },
    }));
  };

  const updateTask = (id: string, updatedFields: Partial<Task>) => {
    setBoardData((prev) => ({
      ...prev,
      tasks: {
        ...prev.tasks,
        [id]: { ...prev.tasks[id], ...updatedFields },
      },
    }));
  };

  const deleteTask = (id: string) => {
    setBoardData((prev) => {
      const newTasks = { ...prev.tasks };
      delete newTasks[id];
      return { ...prev, tasks: newTasks };
    });
  };

  const toggleTaskStatus = (id: string) => {
    setBoardData((prev) => ({
      ...prev,
      tasks: {
        ...prev.tasks,
        [id]: { ...prev.tasks[id], isCompleted: !prev.tasks[id].isCompleted },
      },
    }));
  };

  const rejectCompany = (id: string) => {
    updateCompany(id, { isRejected: true });
  };

  const restoreCompany = (id: string) => {
    updateCompany(id, { isRejected: false });
  };

  if (!isLoaded) return null;

  return (
    <BoardContext.Provider value={{ 
      boardData, 
      syncState,
      syncError,
      replaceBoardData,
      addCompany, 
      updateCompany, 
      deleteCompany, 
      moveCompany,
      addTask,
      updateTask,
      deleteTask,
      toggleTaskStatus,
      rejectCompany,
      restoreCompany
    }}>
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
