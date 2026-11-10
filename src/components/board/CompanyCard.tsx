"use client";

import React from "react";
import { Draggable } from "@hello-pangea/dnd";
import { Clock, ListChecks, ListTodo, Trophy } from "lucide-react";
import { cn } from "@/lib/utils";
import { useUI } from "@/context/UIContext";
import { Avatar, PriorityIcon } from "@/components/ui/bits";
import { displayDomain, formatCurrency, formatRelative } from "@/lib/format";
import { checklistProgress, isStale } from "@/lib/board";
import type { Company } from "@/types";

export function CompanyCard({
  company,
  index,
  openTasks,
}: {
  company: Company;
  index: number;
  openTasks: number;
}) {
  const { openCompany } = useUI();
  const stale = isStale(company);
  const progress = checklistProgress(company);
  const subtitle = company.contactPerson || displayDomain(company.website);

  return (
    <Draggable draggableId={company.id} index={index}>
      {(provided, snapshot) => (
        <div
          ref={provided.innerRef}
          {...provided.draggableProps}
          {...provided.dragHandleProps}
          onClick={() => openCompany(company.id)}
          className={cn(
            "group mb-2 cursor-pointer rounded-xl border border-border bg-card p-3 text-left shadow-card transition-[border-color,box-shadow,transform] duration-150 outline-none select-none hover:-translate-y-px hover:border-border-strong hover:shadow-lift focus-visible:ring-2 focus-visible:ring-ring/50",
            snapshot.isDragging && "rotate-[1.5deg] border-brand/40 shadow-pop"
          )}
        >
          <div className="flex items-start gap-2.5">
            <Avatar name={company.name} />
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <p className="line-clamp-2 text-sm leading-snug font-medium">{company.name}</p>
                <PriorityIcon priority={company.priority} className="mt-1" />
              </div>
              {subtitle ? <p className="mt-0.5 truncate text-xs text-muted-foreground">{subtitle}</p> : null}
            </div>
          </div>

          <div className="mt-3 flex items-center gap-2.5 text-xs whitespace-nowrap text-muted-foreground">
            {company.status === "done" ? (
              <span className="inline-flex items-center gap-1 rounded-md bg-stage-done/12 px-1.5 py-0.5 text-foreground/80" title="Dokončeno">
                <Trophy className="size-3 text-stage-done" />
                {company.wonAt ? formatRelative(company.wonAt) : "hotovo"}
              </span>
            ) : (
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5",
                  stale ? "bg-warning/12 text-warning" : "bg-muted"
                )}
                title={company.isContacted ? `Poslední kontakt: ${company.lastContact}` : "Zatím nekontaktováno"}
              >
                <Clock className="size-3" />
                {company.isContacted && company.lastContact ? formatRelative(company.lastContact) : "bez kontaktu"}
              </span>
            )}
            {openTasks > 0 ? (
              <span className="inline-flex items-center gap-1" title={`${openTasks} otevřených úkolů`}>
                <ListChecks className="size-3" />
                {openTasks}
              </span>
            ) : null}
            {progress.total > 0 ? (
              <span className="inline-flex items-center gap-1" title={`Postup projektu: ${progress.done} z ${progress.total}`}>
                <ListTodo className="size-3" />
                {progress.done}/{progress.total}
              </span>
            ) : null}
            <span className="tabular ml-auto text-sm font-semibold text-foreground">
              {company.revenue ? formatCurrency(company.revenue) : <span className="text-xs font-normal text-subtle">—</span>}
            </span>
          </div>

          {progress.total > 0 && company.status !== "done" ? (
            <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-stage-progress transition-[width] duration-300"
                style={{ width: `${progress.ratio * 100}%` }}
              />
            </div>
          ) : null}
        </div>
      )}
    </Draggable>
  );
}
