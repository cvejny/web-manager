"use client";

import React, { createContext, useCallback, useContext, useMemo, useState } from "react";
import type { Company, Task } from "@/types";

interface CompanyEditorState {
  open: boolean;
  company: Company | null;
  status?: string;
  /** Mění se při každém otevření, aby se formulář vždy načetl znovu. */
  nonce: number;
}

interface TaskEditorState {
  open: boolean;
  task: Task | null;
  companyId?: string;
  dueDate?: string;
  nonce: number;
}

interface UIContextType {
  detailCompanyId: string | null;
  openCompany: (id: string) => void;
  closeCompany: () => void;
  /** Detail klienta jako velké okno místo bočního panelu. */
  detailExpanded: boolean;
  setDetailExpanded: (expanded: boolean) => void;

  companyEditor: CompanyEditorState;
  editCompany: (company: Company | null, options?: { status?: string }) => void;
  closeCompanyEditor: () => void;

  taskEditor: TaskEditorState;
  editTask: (task: Task | null, options?: { companyId?: string; dueDate?: string }) => void;
  closeTaskEditor: () => void;

  paletteOpen: boolean;
  setPaletteOpen: (open: boolean) => void;
}

const UIContext = createContext<UIContextType | undefined>(undefined);

export function UIProvider({ children }: { children: React.ReactNode }) {
  const [detailCompanyId, setDetailCompanyId] = useState<string | null>(null);
  const [companyEditor, setCompanyEditor] = useState<CompanyEditorState>({ open: false, company: null, nonce: 0 });
  const [taskEditor, setTaskEditor] = useState<TaskEditorState>({ open: false, task: null, nonce: 0 });
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [detailExpanded, setDetailExpandedState] = useState<boolean>(() => {
    try {
      return localStorage.getItem("web-manager:detail-expanded") === "1";
    } catch {
      return false;
    }
  });
  const setDetailExpanded = useCallback((expanded: boolean) => {
    setDetailExpandedState(expanded);
    try {
      localStorage.setItem("web-manager:detail-expanded", expanded ? "1" : "0");
    } catch {
      // jen pohodlí, bez úložiště to funguje taky
    }
  }, []);

  const openCompany = useCallback((id: string) => setDetailCompanyId(id), []);
  const closeCompany = useCallback(() => setDetailCompanyId(null), []);

  const editCompany = useCallback((company: Company | null, options?: { status?: string }) => {
    setCompanyEditor((prev) => ({ open: true, company, status: options?.status, nonce: prev.nonce + 1 }));
  }, []);
  const closeCompanyEditor = useCallback(() => setCompanyEditor((prev) => ({ ...prev, open: false })), []);

  const editTask = useCallback((task: Task | null, options?: { companyId?: string; dueDate?: string }) => {
    setTaskEditor((prev) => ({
      open: true,
      task,
      companyId: options?.companyId,
      dueDate: options?.dueDate,
      nonce: prev.nonce + 1,
    }));
  }, []);
  const closeTaskEditor = useCallback(() => setTaskEditor((prev) => ({ ...prev, open: false })), []);

  const value = useMemo(
    () => ({
      detailCompanyId,
      openCompany,
      closeCompany,
      detailExpanded,
      setDetailExpanded,
      companyEditor,
      editCompany,
      closeCompanyEditor,
      taskEditor,
      editTask,
      closeTaskEditor,
      paletteOpen,
      setPaletteOpen,
    }),
    [detailCompanyId, openCompany, closeCompany, detailExpanded, setDetailExpanded, companyEditor, editCompany, closeCompanyEditor, taskEditor, editTask, closeTaskEditor, paletteOpen]
  );

  return <UIContext.Provider value={value}>{children}</UIContext.Provider>;
}

export function useUI() {
  const context = useContext(UIContext);
  if (!context) throw new Error("useUI must be used within UIProvider");
  return context;
}
