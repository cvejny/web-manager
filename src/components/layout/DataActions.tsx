"use client";

import React, { useRef, useState } from "react";
import { useBoard } from "@/context/BoardContext";
import { BoardData } from "@/types";
import { Download, Upload, LogOut, Cloud, CloudOff, Loader2 } from "lucide-react";

function looksLikeBoardData(value: unknown): value is BoardData {
  if (!value || typeof value !== "object") return false;
  const data = value as Partial<BoardData>;
  return (
    typeof data.companies === "object" && data.companies !== null &&
    typeof data.columns === "object" && data.columns !== null &&
    typeof data.tasks === "object" && data.tasks !== null &&
    Array.isArray(data.columnOrder)
  );
}

const buttonClass =
  "p-2 rounded-xl bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors border border-black/10 dark:border-transparent disabled:opacity-50";

export function DataActions() {
  const { boardData, syncState, syncError, replaceBoardData } = useBoard();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isImporting, setIsImporting] = useState(false);

  const handleExport = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    const blob = new Blob([JSON.stringify(boardData, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");
    link.href = url;
    link.download = `web-manager-${stamp}.json`;
    link.click();

    URL.revokeObjectURL(url);
  };

  const handleImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ""; // ať jde stejný soubor vybrat znovu
    if (!file) return;

    setIsImporting(true);
    try {
      const parsed = JSON.parse(await file.text());

      if (!looksLikeBoardData(parsed)) {
        window.alert("Tenhle soubor nevypadá jako záloha Web Manageru.");
        return;
      }

      const companies = Object.keys(parsed.companies).length;
      const tasks = Object.keys(parsed.tasks).length;
      const confirmed = window.confirm(
        `Načíst ${companies} firem a ${tasks} úkolů? Současná data se tím přepíší.`
      );
      if (confirmed) replaceBoardData(parsed);
    } catch {
      window.alert("Soubor se nepodařilo přečíst — není to platný JSON.");
    } finally {
      setIsImporting(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/login", { method: "DELETE" }).catch(() => null);
    window.location.reload();
  };

  return (
    <div className="flex items-center gap-2">
      <span
        title={syncError ?? undefined}
        className={`hidden sm:flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg border ${
          syncState === "error"
            ? "text-red-600 dark:text-red-400 border-red-500/30 bg-red-500/10"
            : "text-slate-600 dark:text-slate-400 border-black/10 dark:border-white/10"
        }`}
      >
        {syncState === "saving" || syncState === "loading" ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : syncState === "error" ? (
          <CloudOff className="h-3.5 w-3.5" />
        ) : (
          <Cloud className="h-3.5 w-3.5" />
        )}
        {syncState === "saving"
          ? "Ukládám"
          : syncState === "loading"
          ? "Načítám"
          : syncState === "error"
          ? "Neuloženo"
          : "Uloženo"}
      </span>

      <button onClick={handleExport} className={buttonClass} title="Stáhnout zálohu (JSON)">
        <Download className="h-5 w-5" />
      </button>

      <button
        onClick={() => fileInputRef.current?.click()}
        disabled={isImporting}
        className={buttonClass}
        title="Načíst zálohu ze souboru"
      >
        <Upload className="h-5 w-5" />
      </button>

      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        onChange={handleImport}
        className="hidden"
      />

      <button onClick={handleLogout} className={buttonClass} title="Odhlásit se">
        <LogOut className="h-5 w-5" />
      </button>
    </div>
  );
}
