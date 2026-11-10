"use client";

import React, { useMemo, useState } from "react";
import {
  addDays,
  addMonths,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  isToday,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { cs } from "date-fns/locale";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { useBoard } from "@/context/BoardContext";
import { useUI } from "@/context/UIContext";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/bits";
import { getStage } from "@/lib/meta";
import { capitalizeFirst, toDate } from "@/lib/format";
import type { Task } from "@/types";

const WEEKDAYS = ["Po", "Út", "St", "Čt", "Pá", "So", "Ne"];
const MAX_VISIBLE = 3;

export function TaskCalendar({ tasks }: { tasks: Task[] }) {
  const { boardData } = useBoard();
  const { editTask } = useUI();
  const [month, setMonth] = useState(() => startOfMonth(new Date()));

  const days = useMemo(() => {
    const start = startOfWeek(startOfMonth(month), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(month), { weekStartsOn: 1 });
    const list: Date[] = [];
    for (let d = start; d <= end; d = addDays(d, 1)) list.push(d);
    return list;
  }, [month]);

  const byDay = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const t of tasks) {
      const d = toDate(t.dueDate);
      if (!d) continue;
      const key = format(d, "yyyy-MM-dd");
      const list = map.get(key) ?? [];
      list.push(t);
      map.set(key, list);
    }
    for (const list of map.values()) {
      list.sort(
        (a, b) =>
          Number(a.isCompleted) - Number(b.isCompleted) ||
          (a.isAllDay ? "" : a.dueTime ?? "").localeCompare(b.isAllDay ? "" : b.dueTime ?? "")
      );
    }
    return map;
  }, [tasks]);

  const today0 = startOfDay(new Date());
  const monthTasks = tasks.filter((t) => {
    const d = toDate(t.dueDate);
    return d ? isSameMonth(d, month) : false;
  });

  return (
    <Panel className="overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
        <h2 className="text-base font-semibold">{capitalizeFirst(format(month, "LLLL yyyy", { locale: cs }))}</h2>
        <span className="text-xs text-muted-foreground">
          {monthTasks.length} {monthTasks.length === 1 ? "úkol" : monthTasks.length > 1 && monthTasks.length < 5 ? "úkoly" : "úkolů"}
        </span>
        <div className="ml-auto flex items-center gap-1">
          <Button variant="outline" size="sm" onClick={() => setMonth(startOfMonth(new Date()))}>
            Dnes
          </Button>
          <Button variant="ghost" size="icon-sm" onClick={() => setMonth((m) => addMonths(m, -1))} aria-label="Předchozí měsíc">
            <ChevronLeft />
          </Button>
          <Button variant="ghost" size="icon-sm" onClick={() => setMonth((m) => addMonths(m, 1))} aria-label="Další měsíc">
            <ChevronRight />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-7 border-b border-border bg-muted/40">
        {WEEKDAYS.map((d, i) => (
          <div key={d} className={cn("px-2 py-1.5 text-center text-[11px] font-medium text-muted-foreground sm:text-left", i >= 5 && "text-subtle")}>
            {d}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7">
        {days.map((day, i) => {
          const key = format(day, "yyyy-MM-dd");
          const list = byDay.get(key) ?? [];
          const inMonth = isSameMonth(day, month);
          const weekend = i % 7 >= 5;
          const extra = list.length - MAX_VISIBLE;
          return (
            <div
              key={key}
              role="button"
              tabIndex={0}
              onClick={() => editTask(null, { dueDate: key })}
              onKeyDown={(e) => e.key === "Enter" && editTask(null, { dueDate: key })}
              className={cn(
                "group relative min-h-[64px] cursor-pointer border-r border-b border-border p-1 text-left transition-colors outline-none hover:bg-accent/50 focus-visible:bg-accent sm:min-h-[112px] sm:p-1.5",
                i % 7 === 6 && "border-r-0",
                !inMonth && "bg-muted/30",
                weekend && inMonth && "bg-muted/20"
              )}
            >
              <div className="flex items-center justify-between">
                <span
                  className={cn(
                    "tabular inline-flex size-6 items-center justify-center rounded-full text-xs",
                    isToday(day) ? "bg-brand font-semibold text-brand-foreground" : inMonth ? "text-foreground" : "text-subtle"
                  )}
                >
                  {format(day, "d")}
                </span>
                <Plus className="mr-0.5 hidden size-3.5 text-subtle opacity-0 transition group-hover:opacity-100 sm:block" />
              </div>

              {/* mobil: jen tečky */}
              {list.length > 0 ? (
                <div className="mt-1 flex flex-wrap gap-0.5 sm:hidden">
                  {list.slice(0, 4).map((t) => (
                    <span
                      key={t.id}
                      className={cn("size-1.5 rounded-full", t.isCompleted ? "bg-border-strong" : getStage(boardData.companies[t.companyId]?.status ?? "lead").dot)}
                    />
                  ))}
                </div>
              ) : null}

              <div className="mt-1 hidden space-y-0.5 sm:block">
                {list.slice(0, MAX_VISIBLE).map((t) => {
                  const company = boardData.companies[t.companyId];
                  const overdue = !t.isCompleted && day < today0;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        editTask(t);
                      }}
                      title={`${t.title}${company ? ` · ${company.name}` : ""}`}
                      className={cn(
                        "flex w-full items-center gap-1 truncate rounded-md px-1.5 py-0.5 text-left text-[11px] leading-4 transition-colors",
                        t.isCompleted
                          ? "text-subtle line-through hover:bg-muted"
                          : overdue
                          ? "bg-danger/10 text-danger hover:bg-danger/15"
                          : "bg-card text-foreground shadow-card ring-1 ring-border hover:ring-border-strong"
                      )}
                    >
                      <span className={cn("size-1.5 shrink-0 rounded-full", getStage(company?.status ?? "lead").dot)} />
                      {!t.isAllDay && t.dueTime ? <span className="tabular shrink-0 text-muted-foreground">{t.dueTime}</span> : null}
                      <span className="truncate">{t.title}</span>
                    </button>
                  );
                })}
                {extra > 0 ? <p className="px-1.5 text-[11px] text-muted-foreground">+{extra} další</p> : null}
              </div>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}
