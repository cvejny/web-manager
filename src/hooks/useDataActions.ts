"use client";

import { useCallback, useRef } from "react";
import { useBoard } from "@/context/BoardContext";
import { looksLikeBoardData } from "@/lib/board";

/** Export / import zálohy a odhlášení - sdílené mezi sidebarem a příkazovou paletou. */
export function useDataActions() {
  const { boardData, replaceBoardData } = useBoard();
  const inputRef = useRef<HTMLInputElement | null>(null);

  const exportData = useCallback(() => {
    const stamp = new Date().toISOString().slice(0, 10);
    const blob = new Blob([JSON.stringify(boardData, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `web-manager-${stamp}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }, [boardData]);

  const importFile = useCallback(
    async (file: File) => {
      try {
        const parsed = JSON.parse(await file.text());
        if (!looksLikeBoardData(parsed)) {
          window.alert("Tenhle soubor nevypadá jako záloha Web Manageru.");
          return;
        }
        const companies = Object.keys(parsed.companies).length;
        const tasks = Object.keys(parsed.tasks).length;
        if (window.confirm(`Načíst ${companies} klientů a ${tasks} úkolů? Současná data se tím přepíší.`)) {
          replaceBoardData(parsed);
        }
      } catch {
        window.alert("Soubor se nepodařilo přečíst — není to platný JSON.");
      }
    },
    [replaceBoardData]
  );

  /** Otevře výběr souboru (vytvoří si skrytý input sám). */
  const pickImportFile = useCallback(() => {
    if (!inputRef.current) {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = "application/json,.json";
      input.addEventListener("change", () => {
        const file = input.files?.[0];
        input.value = "";
        if (file) void importFile(file);
      });
      inputRef.current = input;
    }
    inputRef.current.click();
  }, [importFile]);

  const logout = useCallback(async () => {
    await fetch("/api/login", { method: "DELETE" }).catch(() => null);
    // Celé znovunačtení: zahodí veškerý stav v paměti a ukáže přihlašovací obrazovku.
    window.location.reload();
  }, []);

  return { exportData, pickImportFile, logout };
}
