"use client";

import React from "react";
import { Droppable } from "@hello-pangea/dnd";
import { Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { useUI } from "@/context/UIContext";
import { CompanyCard } from "@/components/board/CompanyCard";
import { StageDot } from "@/components/ui/bits";
import { formatCurrencyCompact } from "@/lib/format";
import type { StageMeta } from "@/lib/meta";
import type { Company } from "@/types";

export function Column({
  stage,
  companies,
  openTasksByCompany,
  filtered,
}: {
  stage: StageMeta;
  companies: Company[];
  openTasksByCompany: Map<string, number>;
  filtered: boolean;
}) {
  const { editCompany } = useUI();
  const total = companies.reduce((sum, c) => sum + (Number(c.revenue) || 0), 0);

  return (
    <div className="flex w-[280px] shrink-0 flex-col xl:w-auto xl:min-w-[250px] xl:flex-1">
      <div className="flex items-center gap-2 px-1 pb-2.5">
        <StageDot stage={stage.id} />
        <h2 className="text-sm font-medium">{stage.label}</h2>
        <span className="tabular text-xs text-subtle">{companies.length}</span>
        <span className="tabular ml-auto text-xs text-muted-foreground">{total > 0 ? formatCurrencyCompact(total) : ""}</span>
      </div>

      <Droppable droppableId={stage.id}>
        {(provided, snapshot) => (
          <div
            ref={provided.innerRef}
            {...provided.droppableProps}
            className={cn(
              "flex min-h-[200px] flex-1 flex-col rounded-xl bg-muted/50 p-1.5 transition-colors dark:bg-muted/40",
              snapshot.isDraggingOver && "bg-accent ring-1 ring-border-strong ring-inset"
            )}
          >
            {companies.map((company, index) => (
              <CompanyCard
                key={company.id}
                company={company}
                index={index}
                openTasks={openTasksByCompany.get(company.id) ?? 0}
              />
            ))}
            {provided.placeholder}

            {companies.length === 0 && !snapshot.isDraggingOver ? (
              <p className="px-2 py-6 text-center text-xs text-subtle">{filtered ? "Nic neodpovídá filtru" : "Sem přetáhni klienta"}</p>
            ) : null}

            <button
              type="button"
              onClick={() => editCompany(null, { status: stage.id })}
              className="mt-auto flex h-8 items-center gap-1.5 rounded-md px-2 text-xs text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
            >
              <Plus className="size-3.5" /> Přidat
            </button>
          </div>
        )}
      </Droppable>
    </div>
  );
}
