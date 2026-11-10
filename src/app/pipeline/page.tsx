"use client";

import React, { useCallback, useMemo, useState } from "react";
import { Plus, Search, SquareKanban, UserX } from "lucide-react";
import { cn } from "@/lib/utils";
import { useBoard } from "@/context/BoardContext";
import { useUI } from "@/context/UIContext";
import { PageHeader } from "@/components/shell/PageHeader";
import { KanbanBoard } from "@/components/board/KanbanBoard";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/bits";
import { computeStats } from "@/lib/board";
import { formatCurrency } from "@/lib/format";
import type { Company } from "@/types";

function fold(value: string) {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

export default function PipelinePage() {
  const { boardData } = useBoard();
  const { editCompany } = useUI();
  const [query, setQuery] = useState("");
  const [priority, setPriority] = useState<"all" | "High" | "Medium" | "Low">("all");
  const [showRejected, setShowRejected] = useState(false);

  const stats = useMemo(() => computeStats(boardData), [boardData]);

  const matches = useCallback(
    (c: Company) => {
      if (priority !== "all" && c.priority !== priority) return false;
      const q = fold(query.trim());
      if (!q) return true;
      return fold([c.name, c.website, c.contactPerson, c.email, c.phone, c.notes].filter(Boolean).join(" ")).includes(q);
    },
    [query, priority]
  );

  return (
    <>
      <PageHeader
        title="Pipeline"
        icon={<SquareKanban />}
        tone="violet"
        description={
          <>
            {stats.openCount} otevřených zakázek v hodnotě <span className="tabular text-foreground">{formatCurrency(stats.openValue)}</span>
          </>
        }
        actions={
          <Button onClick={() => editCompany(null)}>
            <Plus /> Nový klient
          </Button>
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-subtle" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filtrovat klienty…"
              className="h-8 w-full rounded-lg border border-input bg-background pr-2.5 pl-8 text-sm outline-none placeholder:text-muted-foreground focus:border-ring focus:ring-3 focus:ring-ring/30"
            />
          </div>
          <Segmented
            value={priority}
            onChange={setPriority}
            options={[
              { value: "all", label: "Vše" },
              { value: "High", label: "Vysoká" },
              { value: "Medium", label: "Střední" },
              { value: "Low", label: "Nízká" },
            ]}
          />
          <button
            type="button"
            onClick={() => setShowRejected((v) => !v)}
            aria-pressed={showRejected}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-sm transition-colors",
              showRejected
                ? "border-border-strong bg-accent text-foreground"
                : "border-border text-muted-foreground hover:text-foreground"
            )}
          >
            <UserX className="size-4" />
            Odmítnuté
            <span className="tabular text-xs text-subtle">{stats.rejectedCount}</span>
          </button>
        </div>
      </PageHeader>

      <KanbanBoard matches={matches} showRejected={showRejected} />
    </>
  );
}
