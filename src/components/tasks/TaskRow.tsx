"use client";

import React from "react";
import { Check, Repeat } from "lucide-react";
import { endOfDay, isToday, isTomorrow, isYesterday, startOfDay } from "date-fns";
import { cn } from "@/lib/utils";
import { useBoard } from "@/context/BoardContext";
import { useUI } from "@/context/UIContext";
import { PriorityIcon, StageDot } from "@/components/ui/bits";
import { formatDate, toDate } from "@/lib/format";
import { getRepeat } from "@/lib/meta";
import type { Task } from "@/types";

export function dueInfo(task: Task) {
  const d = toDate(task.dueDate);
  if (!d) return { label: task.dueDate, overdue: false, today: false };
  const now = new Date();
  const overdue = !task.isCompleted && d < startOfDay(now);
  const today = d >= startOfDay(now) && d <= endOfDay(now);
  let label = isToday(d)
    ? "Dnes"
    : isTomorrow(d)
    ? "Zítra"
    : isYesterday(d)
    ? "Včera"
    : formatDate(task.dueDate, d.getFullYear() === now.getFullYear() ? "d. M." : "d. M. yyyy");
  if (!task.isAllDay && task.dueTime) label += ` ${task.dueTime}`;
  return { label, overdue, today };
}

export function TaskCheck({ task, className }: { task: Task; className?: string }) {
  const { toggleTaskStatus } = useBoard();
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        toggleTaskStatus(task.id);
      }}
      aria-label={task.isCompleted ? "Označit jako nehotové" : "Označit jako hotové"}
      className={cn(
        "flex size-[18px] shrink-0 items-center justify-center rounded-full border transition-[color,background-color,border-color,transform] duration-200 active:scale-90",
        task.isCompleted
          ? "border-success bg-success text-white"
          : "border-border-strong text-transparent hover:border-success hover:text-success/60",
        className
      )}
    >
      <Check key={task.isCompleted ? "done" : "open"} className={cn("size-3", task.isCompleted && "animate-pop")} strokeWidth={3} />
    </button>
  );
}

export function TaskRow({
  task,
  showCompany = true,
  className,
}: {
  task: Task;
  showCompany?: boolean;
  className?: string;
}) {
  const { boardData } = useBoard();
  const { editTask, openCompany } = useUI();
  const company = boardData.companies[task.companyId];
  const due = dueInfo(task);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => editTask(task)}
      onKeyDown={(e) => {
        if (e.key === "Enter") editTask(task);
      }}
      className={cn(
        "group flex cursor-pointer items-center gap-3 px-4 py-2.5 transition-colors outline-none hover:bg-accent/60 focus-visible:bg-accent",
        className
      )}
    >
      <TaskCheck task={task} />
      <div className="min-w-0 flex-1">
        <p className={cn("truncate text-sm transition-colors duration-300", task.isCompleted && "text-muted-foreground line-through")}>{task.title}</p>
        {task.description ? (
          <p className="truncate text-xs text-muted-foreground">{task.description}</p>
        ) : null}
      </div>
      {showCompany && company ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            openCompany(company.id);
          }}
          className="hidden max-w-40 items-center gap-1.5 truncate rounded-md px-1.5 py-0.5 text-xs text-muted-foreground hover:bg-background hover:text-foreground sm:inline-flex"
        >
          <StageDot stage={company.status} rejected={company.isRejected} />
          <span className="truncate">{company.name}</span>
        </button>
      ) : null}
      {task.repeat && !task.isCompleted ? (
        <span className="hidden items-center gap-1 text-xs text-muted-foreground sm:inline-flex" title={getRepeat(task.repeat)?.label}>
          <Repeat className="size-3" />
          {getRepeat(task.repeat)?.short}
        </span>
      ) : null}
      <PriorityIcon priority={task.priority} />
      <span
        className={cn(
          "tabular w-20 shrink-0 text-right text-xs",
          task.isCompleted ? "text-subtle" : due.overdue ? "font-medium text-danger" : due.today ? "font-medium text-foreground" : "text-muted-foreground"
        )}
      >
        {due.label}
      </span>
    </div>
  );
}
