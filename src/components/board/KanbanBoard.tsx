"use client";

import React, { useMemo } from "react";
import { DragDropContext, DropResult } from "@hello-pangea/dnd";
import { RotateCcw } from "lucide-react";
import { useBoard } from "@/context/BoardContext";
import { useUI } from "@/context/UIContext";
import { Column } from "@/components/board/Column";
import { StageDot } from "@/components/ui/bits";
import { Button } from "@/components/ui/button";
import { STAGES, getStage } from "@/lib/meta";
import { formatCurrency, formatRelative } from "@/lib/format";
import type { Company } from "@/types";

export function KanbanBoard({
  matches,
  showRejected,
}: {
  matches: (company: Company) => boolean;
  showRejected: boolean;
}) {
  const { boardData, moveCompany, restoreCompany } = useBoard();
  const { openCompany } = useUI();

  const openTasksByCompany = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of Object.values(boardData.tasks ?? {})) {
      if (!t.isCompleted) map.set(t.companyId, (map.get(t.companyId) ?? 0) + 1);
    }
    return map;
  }, [boardData.tasks]);

  const columns = useMemo(
    () =>
      STAGES.map((stage) => ({
        stage,
        companies: (boardData.columns[stage.id]?.companyIds ?? [])
          .map((id) => boardData.companies[id])
          .filter((c): c is Company => Boolean(c) && !c.isRejected && matches(c)),
      })),
    [boardData, matches]
  );

  const rejected = useMemo(
    () =>
      Object.values(boardData.companies)
        .filter((c) => c.isRejected && matches(c))
        .sort((a, b) => (b.rejectedAt ?? "").localeCompare(a.rejectedAt ?? "")),
    [boardData.companies, matches]
  );

  const filtered = columns.some((col) => (boardData.columns[col.stage.id]?.companyIds.length ?? 0) !== col.companies.length);

  const onDragEnd = ({ destination, source, draggableId }: DropResult) => {
    if (!destination) return;
    if (destination.droppableId === source.droppableId && destination.index === source.index) return;

    // Indexy z DnD se vztahují k zobrazenému (vyfiltrovanému) seznamu, proto pracujeme s id souseda.
    const target = columns.find((c) => c.stage.id === destination.droppableId);
    if (!target) return;
    const visible = target.companies.filter((c) => c.id !== draggableId);
    const before = visible[destination.index]?.id ?? null;
    moveCompany(draggableId, destination.droppableId, before);
  };

  return (
    <div className="scrollbar-thin overflow-x-auto px-4 pb-8 sm:px-6 lg:px-8">
      <DragDropContext onDragEnd={onDragEnd}>
        <div className="flex min-h-[calc(100vh-180px)] gap-3">
          {columns.map(({ stage, companies }) => (
            <Column key={stage.id} stage={stage} companies={companies} openTasksByCompany={openTasksByCompany} filtered={filtered} />
          ))}

          {showRejected ? (
            <div className="flex w-[280px] shrink-0 flex-col xl:w-auto xl:min-w-[250px] xl:flex-1">
              <div className="flex items-center gap-2 px-1 pb-2.5">
                <StageDot stage="lead" rejected />
                <h2 className="text-sm font-medium">Odmítnuté</h2>
                <span className="tabular text-xs text-subtle">{rejected.length}</span>
              </div>
              <div className="flex flex-1 flex-col gap-1.5 rounded-xl border border-dashed border-border p-1.5">
                {rejected.length === 0 ? (
                  <p className="px-2 py-6 text-center text-xs text-subtle">Žádní odmítnutí klienti</p>
                ) : (
                  rejected.map((c) => (
                    <div
                      key={c.id}
                      onClick={() => openCompany(c.id)}
                      className="cursor-pointer rounded-lg border border-border bg-card p-3 opacity-80 transition hover:opacity-100"
                    >
                      <p className="truncate text-sm font-medium">{c.name}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        Z fáze {getStage(c.status).label.toLowerCase()}
                        {c.rejectedAt ? ` · ${formatRelative(c.rejectedAt)}` : ""}
                      </p>
                      <div className="mt-2 flex items-center justify-between">
                        <span className="tabular text-xs text-muted-foreground">{formatCurrency(c.revenue)}</span>
                        <Button
                          size="xs"
                          variant="ghost"
                          onClick={(e) => {
                            e.stopPropagation();
                            restoreCompany(c.id);
                          }}
                        >
                          <RotateCcw /> Obnovit
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : null}
        </div>
      </DragDropContext>
    </div>
  );
}
