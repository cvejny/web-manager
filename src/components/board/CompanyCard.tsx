"use client";

import React from "react";
import { Draggable } from "@hello-pangea/dnd";
import { Clock, ListChecks, User } from "lucide-react";
import { cn } from "@/lib/utils";
import { useUI } from "@/context/UIContext";
import { PriorityIcon } from "@/components/ui/bits";
import { displayDomain, formatCurrency, formatRelative } from "@/lib/format";
import { isStale } from "@/lib/board";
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

  return (
    <Draggable draggableId={company.id} index={index}>
      {(provided, snapshot) => (
        <div
          ref={provided.innerRef}
          {...provided.draggableProps}
          {...provided.dragHandleProps}
          onClick={() => openCompany(company.id)}
          className={cn(
            "mb-1.5 cursor-pointer rounded-lg border border-border bg-card p-3 text-left shadow-card transition-[border-color,box-shadow] outline-none select-none hover:border-border-strong focus-visible:ring-2 focus-visible:ring-ring/50",
            snapshot.isDragging && "border-border-strong shadow-pop"
          )}
        >
          <div className="flex items-start justify-between gap-2">
            <p className="line-clamp-2 text-sm leading-snug font-medium">{company.name}</p>
            <PriorityIcon priority={company.priority} className="mt-0.5" />
          </div>

          {company.website || company.contactPerson ? (
            <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted-foreground">
              {company.contactPerson ? (
                <>
                  <User className="size-3 shrink-0 text-subtle" />
                  <span className="truncate">{company.contactPerson}</span>
                </>
              ) : (
                <span className="truncate">{displayDomain(company.website)}</span>
              )}
            </p>
          ) : null}

          <div className="mt-3 flex items-center gap-3 text-xs text-muted-foreground">
            <span
              className={cn("inline-flex items-center gap-1", stale && "text-warning")}
              title={company.isContacted ? `Poslední kontakt: ${company.lastContact}` : "Zatím nekontaktováno"}
            >
              <Clock className="size-3" />
              {company.isContacted && company.lastContact ? formatRelative(company.lastContact) : "bez kontaktu"}
            </span>
            {openTasks > 0 ? (
              <span className="inline-flex items-center gap-1" title={`${openTasks} otevřených úkolů`}>
                <ListChecks className="size-3" />
                {openTasks}
              </span>
            ) : null}
            <span className="tabular ml-auto font-medium text-foreground">
              {company.revenue ? formatCurrency(company.revenue) : <span className="text-subtle">—</span>}
            </span>
          </div>
        </div>
      )}
    </Draggable>
  );
}
