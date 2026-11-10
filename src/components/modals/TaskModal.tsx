"use client";

import React, { useMemo, useState } from "react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Segmented, StageDot } from "@/components/ui/bits";
import { Checkbox, Field } from "@/components/modals/Field";
import { useBoard } from "@/context/BoardContext";
import { useUI } from "@/context/UIContext";
import { Priority, RepeatRule, Task } from "@/types";
import { PRIORITIES, REPEAT_OPTIONS, getRepeat } from "@/lib/meta";
import { todayISODate } from "@/lib/format";
import { useUndoable } from "@/hooks/useUndoable";

export function TaskModal() {
  const { taskEditor, closeTaskEditor } = useUI();

  return (
    <Dialog open={taskEditor.open} onOpenChange={(open) => !open && closeTaskEditor()}>
      <DialogContent className="max-h-[90vh] gap-0 overflow-y-auto p-0 sm:max-w-lg">
        <TaskForm
          key={taskEditor.nonce}
          task={taskEditor.task}
          presetCompanyId={taskEditor.companyId}
          presetDueDate={taskEditor.dueDate}
          onDone={closeTaskEditor}
        />
      </DialogContent>
    </Dialog>
  );
}

function TaskForm({
  task,
  presetCompanyId,
  presetDueDate,
  onDone,
}: {
  task: Task | null;
  presetCompanyId?: string;
  presetDueDate?: string;
  onDone: () => void;
}) {
  const { boardData, addTask, updateTask, deleteTask } = useBoard();
  const undoable = useUndoable();

  const companies = useMemo(
    () =>
      Object.values(boardData.companies)
        .filter((c) => !c.isRejected || c.id === task?.companyId || c.id === presetCompanyId)
        .sort((a, b) => a.name.localeCompare(b.name, "cs")),
    [boardData.companies, task?.companyId, presetCompanyId]
  );

  const [title, setTitle] = useState(task?.title ?? "");
  const [companyId, setCompanyId] = useState(task?.companyId ?? presetCompanyId ?? companies[0]?.id ?? "");
  const [description, setDescription] = useState(task?.description ?? "");
  const [priority, setPriority] = useState<Priority>(task?.priority ?? "Medium");
  const [dueDate, setDueDate] = useState(task?.dueDate ?? presetDueDate ?? todayISODate());
  const [dueTime, setDueTime] = useState(task?.dueTime ?? "09:00");
  const [isAllDay, setIsAllDay] = useState(task?.isAllDay ?? true);
  const [repeat, setRepeat] = useState<RepeatRule | "none">(task?.repeat ?? "none");

  const selected = boardData.companies[companyId];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !companyId) return;

    const data = {
      title: title.trim(),
      companyId,
      description,
      priority,
      dueDate,
      dueTime: isAllDay ? undefined : dueTime,
      isAllDay,
      repeat: repeat === "none" ? undefined : repeat,
    };

    if (task) updateTask(task.id, data);
    else addTask(data);
    onDone();
  };

  if (companies.length === 0) {
    return (
      <div>
        <DialogHeader className="px-5 pt-5 pb-2">
          <DialogTitle>Nový úkol</DialogTitle>
        </DialogHeader>
        <p className="px-5 pb-5 text-sm text-muted-foreground">
          Úkol se vždy váže ke klientovi. Nejdřív přidej prvního klienta.
        </p>
        <DialogFooter className="mx-0 mb-0">
          <Button type="button" variant="ghost" onClick={onDone}>
            Zavřít
          </Button>
        </DialogFooter>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit}>
      <DialogHeader className="px-5 pt-5 pb-4">
        <DialogTitle>{task ? "Upravit úkol" : "Nový úkol"}</DialogTitle>
      </DialogHeader>

      <div className="space-y-4 px-5 pb-5">
        <Field label="Co je potřeba udělat" htmlFor="title" required>
          <Input id="title" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} required placeholder="Poslat nabídku, zavolat…" />
        </Field>

        <Field label="Klient" required>
          <Select value={companyId} onValueChange={(v) => setCompanyId(v || "")}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Vyber klienta">
                {selected ? (
                  <>
                    <StageDot stage={selected.status} rejected={selected.isRejected} />
                    {selected.name}
                  </>
                ) : null}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {companies.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  <StageDot stage={c.status} rejected={c.isRejected} />
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Termín" htmlFor="dueDate">
            <Input id="dueDate" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} required />
          </Field>
          <Field
            label="Čas"
            htmlFor="dueTime"
            aside={<Checkbox id="allDay" checked={isAllDay} onChange={setIsAllDay} label="Celý den" />}
          >
            <Input id="dueTime" type="time" value={dueTime} onChange={(e) => setDueTime(e.target.value)} disabled={isAllDay} />
          </Field>
        </div>

        <Field label="Opakování" hint={repeat !== "none" ? "Po splnění se sám naplánuje další termín." : undefined}>
          <Select value={repeat} onValueChange={(v) => setRepeat((v as RepeatRule | "none") || "none")}>
            <SelectTrigger className="w-full">
              <SelectValue>{getRepeat(repeat)?.label}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {REPEAT_OPTIONS.map((r) => (
                <SelectItem key={r.id} value={r.id}>
                  {r.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field label="Priorita">
          <Segmented
            value={priority}
            onChange={setPriority}
            className="w-full [&>button]:flex-1 [&>button]:justify-center"
            options={PRIORITIES.map((p) => ({ value: p.id, label: p.label }))}
          />
        </Field>

        <Field label="Poznámka" htmlFor="description">
          <Textarea id="description" value={description} onChange={(e) => setDescription(e.target.value)} className="min-h-20" />
        </Field>
      </div>

      <DialogFooter className="mx-0 mb-0 sm:justify-between">
        {task ? (
          <Button
            type="button"
            variant="ghost"
            className="text-danger hover:bg-danger/10 hover:text-danger"
            onClick={() => {
              onDone();
              undoable("Úkol smazán", () => deleteTask(task.id), task.title);
            }}
          >
            Smazat
          </Button>
        ) : (
          <span />
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <Button type="button" variant="ghost" onClick={onDone}>
            Zrušit
          </Button>
          <Button type="submit" disabled={!title.trim() || !companyId}>
            {task ? "Uložit změny" : "Vytvořit úkol"}
          </Button>
        </div>
      </DialogFooter>
    </form>
  );
}
