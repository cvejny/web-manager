"use client";

import React, { useState } from "react";
import { Check, ListTodo, Plus, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useBoard } from "@/context/BoardContext";
import { Button } from "@/components/ui/button";
import { checklistProgress } from "@/lib/board";
import type { Company } from "@/types";

export function ProjectChecklist({ company }: { company: Company }) {
  const { startChecklist, addChecklistItem, toggleChecklistItem, renameChecklistItem, removeChecklistItem } = useBoard();
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const items = company.checklist ?? [];
  const progress = checklistProgress(company);

  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border-strong p-4 text-center">
        <p className="text-sm font-medium">Žádný postup projektu</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Kroky od podkladů po spuštění webu. Při přesunu do „V realizaci“ se vytvoří samy.
        </p>
        <Button size="sm" variant="outline" className="mt-3" onClick={() => startChecklist(company.id)}>
          <ListTodo /> Začít podle šablony
        </Button>
      </div>
    );
  }

  const finishEdit = (itemId: string) => {
    renameChecklistItem(company.id, itemId, editText);
    setEditing(null);
  };

  return (
    <div>
      <div className="mb-2 flex items-center gap-3">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
          <div
            className={cn("h-full rounded-full transition-[width,background-color] duration-500 ease-out", progress.ratio === 1 ? "bg-stage-done" : "bg-stage-progress")}
            style={{ width: `${progress.ratio * 100}%` }}
          />
        </div>
        <span className="tabular text-xs font-medium text-muted-foreground">
          {progress.done}/{progress.total}
        </span>
      </div>

      <ul className="-mx-2">
        {items.map((item) => (
          <li key={item.id} className="group flex min-h-8 items-center gap-2.5 rounded-md px-2 hover:bg-accent/60">
            <button
              type="button"
              onClick={() => toggleChecklistItem(company.id, item.id)}
              aria-label={item.done ? "Označit jako nehotové" : "Označit jako hotové"}
              className={cn(
                "flex size-4 shrink-0 items-center justify-center rounded-[5px] border transition-[color,background-color,border-color,transform] duration-200 active:scale-90",
                item.done ? "border-stage-done bg-stage-done text-white" : "border-border-strong text-transparent hover:border-stage-done"
              )}
            >
              <Check key={item.done ? "done" : "open"} className={cn("size-3", item.done && "animate-pop")} strokeWidth={3} />
            </button>

            {editing === item.id ? (
              <input
                autoFocus
                value={editText}
                onChange={(e) => setEditText(e.target.value)}
                onBlur={() => finishEdit(item.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") finishEdit(item.id);
                  if (e.key === "Escape") setEditing(null);
                }}
                className="h-7 flex-1 rounded border border-ring bg-background px-1.5 text-sm outline-none"
              />
            ) : (
              <button
                type="button"
                onDoubleClick={() => {
                  setEditing(item.id);
                  setEditText(item.label);
                }}
                onClick={() => toggleChecklistItem(company.id, item.id)}
                title="Dvojklikem přejmenuješ"
                className={cn("min-w-0 flex-1 truncate py-1 text-left text-sm", item.done && "text-muted-foreground line-through")}
              >
                {item.label}
              </button>
            )}

            <button
              type="button"
              onClick={() => removeChecklistItem(company.id, item.id)}
              aria-label="Odebrat krok"
              className="rounded p-0.5 text-subtle opacity-0 transition group-hover:opacity-100 hover:text-danger"
            >
              <X className="size-3.5" />
            </button>
          </li>
        ))}
      </ul>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          addChecklistItem(company.id, draft);
          setDraft("");
        }}
        className="mt-1 flex items-center gap-2.5"
      >
        <Plus className="size-4 shrink-0 text-subtle" />
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Přidat krok…"
          className="h-8 flex-1 bg-transparent text-sm outline-none placeholder:text-subtle"
        />
      </form>
    </div>
  );
}
