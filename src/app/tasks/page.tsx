"use client";

import React, { useMemo, useState } from "react";
import { CalendarDays, List, ListChecks, Plus, Search } from "lucide-react";
import { addDays, endOfDay, startOfDay } from "date-fns";
import { cn } from "@/lib/utils";
import { useBoard } from "@/context/BoardContext";
import { useUI } from "@/context/UIContext";
import { PageBody, PageHeader } from "@/components/shell/PageHeader";
import { Button } from "@/components/ui/button";
import { EmptyState, Panel, Segmented } from "@/components/ui/bits";
import { TaskRow } from "@/components/tasks/TaskRow";
import { TaskCalendar } from "@/components/tasks/TaskCalendar";
import { toDate } from "@/lib/format";
import type { Task } from "@/types";

type View = "open" | "done" | "all";

function fold(value: string) {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

const byDue = (a: Task, b: Task) =>
  (a.dueDate + (a.isAllDay ? "" : a.dueTime ?? "")).localeCompare(b.dueDate + (b.isAllDay ? "" : b.dueTime ?? ""));

export default function TasksPage() {
  const { boardData } = useBoard();
  const { editTask } = useUI();
  const [view, setView] = useState<View>("open");
  const [layout, setLayout] = useState<"list" | "calendar">("list");
  const [query, setQuery] = useState("");

  const tasks = useMemo(() => Object.values(boardData.tasks ?? {}), [boardData.tasks]);

  const filtered = useMemo(() => {
    const q = fold(query.trim());
    if (!q) return tasks;
    return tasks.filter((t) =>
      fold(`${t.title} ${t.description ?? ""} ${boardData.companies[t.companyId]?.name ?? ""}`).includes(q)
    );
  }, [tasks, query, boardData.companies]);

  const groups = useMemo(() => {
    const now = new Date();
    const today0 = startOfDay(now);
    const today1 = endOfDay(now);
    const tomorrow1 = endOfDay(addDays(now, 1));
    const week1 = endOfDay(addDays(now, 7));

    const buckets: { id: string; title: string; tone?: "danger"; tasks: Task[] }[] = [
      { id: "overdue", title: "Po termínu", tone: "danger", tasks: [] },
      { id: "today", title: "Dnes", tasks: [] },
      { id: "tomorrow", title: "Zítra", tasks: [] },
      { id: "week", title: "Příštích 7 dní", tasks: [] },
      { id: "later", title: "Později", tasks: [] },
    ];

    for (const t of filtered.filter((t) => !t.isCompleted)) {
      const d = toDate(t.dueDate);
      const bucket =
        !d ? "later" : d < today0 ? "overdue" : d <= today1 ? "today" : d <= tomorrow1 ? "tomorrow" : d <= week1 ? "week" : "later";
      buckets.find((b) => b.id === bucket)!.tasks.push(t);
    }
    buckets.forEach((b) => b.tasks.sort(byDue));

    const done = filtered
      .filter((t) => t.isCompleted)
      .sort((a, b) => (b.completedAt ?? b.dueDate).localeCompare(a.completedAt ?? a.dueDate));

    if (view === "done") return [{ id: "done", title: "Hotové", tasks: done }];
    const open = buckets.filter((b) => b.tasks.length > 0);
    if (view === "all" && done.length) open.push({ id: "done", title: "Hotové", tasks: done });
    return open;
  }, [filtered, view]);

  const openCount = tasks.filter((t) => !t.isCompleted).length;
  const doneCount = tasks.length - openCount;
  const overdueCount = groups.find((g) => g.id === "overdue")?.tasks.length ?? 0;

  return (
    <>
      <PageHeader
        title="Úkoly"
        icon={<ListChecks />}
        tone="orange"
        description={
          <>
            {openCount} otevřených
            {overdueCount > 0 ? <span className="text-danger"> · {overdueCount} po termínu</span> : null}
          </>
        }
        actions={
          <>
            <Segmented
              value={layout}
              onChange={setLayout}
              options={[
                { value: "list", label: <><List /> Seznam</> },
                { value: "calendar", label: <><CalendarDays /> Kalendář</> },
              ]}
            />
            <Button onClick={() => editTask(null)}>
              <Plus /> Nový úkol
            </Button>
          </>
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-subtle" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Hledat úkol nebo klienta…"
              className="h-8 w-full rounded-lg border border-input bg-background pr-2.5 pl-8 text-sm outline-none placeholder:text-muted-foreground focus:border-ring focus:ring-3 focus:ring-ring/30"
            />
          </div>
          {layout === "list" ? <Segmented
            value={view}
            onChange={setView}
            options={[
              { value: "open", label: "Otevřené", count: openCount },
              { value: "done", label: "Hotové", count: doneCount },
              { value: "all", label: "Vše" },
            ]}
          /> : null}
        </div>
      </PageHeader>

      {layout === "calendar" ? (
        <PageBody>
          <TaskCalendar tasks={filtered} />
          <p className="mt-2 text-xs text-muted-foreground">Klikni na den a přidáš úkol s tímto termínem.</p>
        </PageBody>
      ) : (
      <PageBody className="max-w-4xl space-y-4">
        {groups.length === 0 || groups.every((g) => g.tasks.length === 0) ? (
          <Panel>
            <EmptyState
              icon={<ListChecks />}
              title={view === "done" ? "Zatím nic hotového" : query ? "Nic neodpovídá hledání" : "Všechno hotovo"}
              description={view === "open" && !query ? "Žádné otevřené úkoly. Přidej další, až bude potřeba." : undefined}
              action={
                view === "open" && !query ? (
                  <Button variant="outline" onClick={() => editTask(null)}>
                    <Plus /> Nový úkol
                  </Button>
                ) : null
              }
            />
          </Panel>
        ) : (
          groups.map((group) => (
            <Panel key={group.id} className="overflow-hidden">
              <div className="flex items-center gap-2 border-b border-border bg-muted/30 px-4 py-2">
                <h2 className={cn("text-xs font-medium", group.tone === "danger" ? "text-danger" : "text-muted-foreground")}>
                  {group.title}
                </h2>
                <span className="tabular text-xs text-subtle">{group.tasks.length}</span>
              </div>
              <div className="divide-y divide-border">
                {group.tasks.map((t) => (
                  <TaskRow key={t.id} task={t} />
                ))}
              </div>
            </Panel>
          ))
        )}
      </PageBody>
      )}
    </>
  );
}
