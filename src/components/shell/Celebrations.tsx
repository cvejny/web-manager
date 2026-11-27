"use client";

import { useEffect, useRef } from "react";
import { useBoard } from "@/context/BoardContext";
import { useToast } from "@/components/ui/toast";
import { formatCurrency, formatDate } from "@/lib/format";

/**
 * Sleduje nejnovější záznam v historii a reaguje na něj:
 * výhra = konfety + gratulace, dokončený úkol = toast s "Vrátit".
 * Díky tomu nezáleží na tom, odkud změna přišla (tabule, detail, formulář).
 */
export function Celebrations() {
  const { boardData, toggleTaskStatus, notice, clearNotice } = useBoard();
  const { toast, celebrate } = useToast();

  useEffect(() => {
    if (!notice) return;
    if (notice.kind === "restored-local") {
      toast({
        title: "Data obnovena z tohoto prohlížeče",
        description: `Na serveru chyběla, teď jsou zpátky: ${notice.companies} klientů a ${notice.tasks} úkolů.`,
        tone: "success",
        duration: 8000,
      });
    }
    clearNotice();
  }, [notice, clearNotice, toast]);
  const head = boardData.activity?.[0];
  const lastSeen = useRef<string | undefined>(head?.id);

  useEffect(() => {
    if (!head || head.id === lastSeen.current) return;
    lastSeen.current = head.id;

    // Starší záznam (např. po importu nebo "Vrátit") neoslavujeme.
    if (Date.now() - new Date(head.at).getTime() > 10_000) return;

    if (head.type === "stage_changed" && head.to === "done") {
      const company = head.companyId ? boardData.companies[head.companyId] : undefined;
      celebrate();
      toast({
        title: "Zakázka vyhraná!",
        description: company?.revenue ? `${head.label} · ${formatCurrency(company.revenue)}` : head.label,
        tone: "celebrate",
        duration: 5000,
      });
    } else if (head.type === "task_completed" && head.taskId) {
      const taskId = head.taskId;
      const next = boardData.tasks[taskId]?.nextTaskId ? boardData.tasks[boardData.tasks[taskId].nextTaskId!] : undefined;
      toast({
        title: next ? "Hotovo, další termín naplánován" : "Úkol hotový",
        description: next ? `${head.label} · ${formatDate(next.dueDate, "d. M. yyyy")}` : head.label,
        tone: "success",
        action: { label: "Vrátit", onClick: () => toggleTaskStatus(taskId) },
      });
    }
  }, [head, boardData.companies, boardData.tasks, celebrate, toast, toggleTaskStatus]);

  return null;
}
