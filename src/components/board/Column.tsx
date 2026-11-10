"use client";

import React from "react";
import { Droppable } from "@hello-pangea/dnd";
import { Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { useUI } from "@/context/UIContext";
import { CompanyCard } from "@/components/board/CompanyCard";
import { StageDot } from "@/components/ui/bits";
import { formatCurrencyCompact } from "@/lib/format";
import { STAGES, type StageMeta } from "@/lib/meta";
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
    <div
      className="animate-rise flex w-[288px] shrink-0 flex-col xl:w-auto xl:min-w-[256px] xl:flex-1"
      style={{ ["--i" as string]: Math.max(0, STAGES.findIndex((s) => s.id === stage.id)) }}
    >
      <Droppable droppableId={stage.id}>
        {(provided, snapshot) => (
          <div
            ref={provided.innerRef}
            {...provided.droppableProps}
            className={cn(
              "relative flex min-h-[220px] flex-1 flex-col overflow-hidden rounded-2xl border border-border p-2 transition-[background-color,box-shadow]",
              snapshot.isDraggingOver && "ring-2 ring-inset"
            )}
            style={{
              background: `color-mix(in oklab, var(${stage.cssVar}) ${snapshot.isDraggingOver ? 14 : 7}%, var(--muted))`,
              ["--tw-ring-color" as string]: `color-mix(in oklab, var(${stage.cssVar}) 45%, transparent)`,
            }}
          >
            <span aria-hidden className={cn("absolute inset-x-0 top-0 h-[3px]", stage.bar)} />

            <div className="flex items-center gap-2 px-1.5 pt-1.5 pb-3">
              <StageDot stage={stage.id} />
              <h2 className="text-sm font-semibold">{stage.label}</h2>
              <span className={cn("tabular rounded-full px-1.5 text-xs font-medium", stage.soft)}>{companies.length}</span>
              <span className="tabular ml-auto text-xs font-medium text-muted-foreground">
                {total > 0 ? formatCurrencyCompact(total) : ""}
              </span>
            </div>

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
              <div className="mx-1 mb-2 rounded-xl border border-dashed border-border-strong px-3 py-6 text-center text-xs text-muted-foreground">
                {filtered ? "Nic neodpovídá filtru" : "Sem přetáhni klienta"}
              </div>
            ) : null}

            <button
              type="button"
              onClick={() => editCompany(null, { status: stage.id })}
              className="mt-auto flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs text-muted-foreground transition-colors hover:bg-card hover:text-foreground hover:shadow-card"
            >
              <Plus className="size-3.5" /> Přidat
            </button>
          </div>
        )}
      </Droppable>
    </div>
  );
}
