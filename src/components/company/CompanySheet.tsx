"use client";

import React, { useMemo, useState } from "react";
import {
  Mail,
  Phone,
  Globe,
  MapPin,
  User,
  Pencil,
  Plus,
  PhoneCall,
  Ellipsis,
  UserX,
  RotateCcw,
  Trash2,
  Copy,
  Check,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useBoard } from "@/context/BoardContext";
import { useUI } from "@/context/UIContext";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { Avatar, PriorityIcon, StageBadge } from "@/components/ui/bits";
import { TaskRow } from "@/components/tasks/TaskRow";
import { STAGES } from "@/lib/meta";
import {
  displayDomain,
  formatCurrency,
  formatDate,
  formatRelative,
  toHref,
} from "@/lib/format";
import { describeActivity } from "@/lib/activity";
import { isStale } from "@/lib/board";
import type { Company } from "@/types";

export function CompanySheet() {
  const { detailCompanyId, closeCompany } = useUI();
  const { boardData } = useBoard();
  const company = detailCompanyId ? boardData.companies[detailCompanyId] : undefined;

  // Drží poslední zobrazenou firmu, aby panel při zavírací animaci nezmizel naprázdno.
  const [last, setLast] = useState<Company | undefined>(company);
  if (company && company !== last) setLast(company);
  const shown = company ?? last;

  return (
    <Sheet open={Boolean(company)} onOpenChange={(open) => !open && closeCompany()}>
      <SheetContent>{shown ? <CompanyDetail key={shown.id} company={shown} /> : null}</SheetContent>
    </Sheet>
  );
}

function CopyButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard?.writeText(value).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1200);
        });
      }}
      className="inline-flex size-6 items-center justify-center rounded text-subtle opacity-0 transition group-hover:opacity-100 hover:bg-accent hover:text-foreground"
      aria-label="Zkopírovat"
    >
      {copied ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
    </button>
  );
}

function InfoRow({
  icon,
  label,
  children,
  copy,
}: {
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
  copy?: string;
}) {
  return (
    <div className="group flex min-h-8 items-center gap-3 text-sm">
      <span className="flex w-28 shrink-0 items-center gap-2 text-muted-foreground [&_svg]:size-3.5 [&_svg]:text-subtle">
        {icon}
        {label}
      </span>
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {copy ? <CopyButton value={copy} /> : null}
    </div>
  );
}

const empty = <span className="text-subtle">—</span>;

function CompanyDetail({ company }: { company: Company }) {
  const { boardData, updateCompany, moveCompany, logContact, rejectCompany, restoreCompany, deleteCompany } = useBoard();
  const { editCompany, editTask, closeCompany } = useUI();
  const [notes, setNotes] = useState(company.notes ?? "");

  const tasks = useMemo(
    () =>
      Object.values(boardData.tasks ?? {})
        .filter((t) => t.companyId === company.id)
        .sort((a, b) => Number(a.isCompleted) - Number(b.isCompleted) || a.dueDate.localeCompare(b.dueDate)),
    [boardData.tasks, company.id]
  );
  const openTasks = tasks.filter((t) => !t.isCompleted).length;

  const activity = useMemo(
    () => (boardData.activity ?? []).filter((a) => a.companyId === company.id).slice(0, 12),
    [boardData.activity, company.id]
  );

  const stale = isStale(company);
  const stageIndex = STAGES.findIndex((s) => s.id === company.status);

  return (
    <div className="flex h-full flex-col">
      {/* Hlavička */}
      <div className="border-b border-border px-6 pt-6 pb-5">
        <div className="flex items-start gap-3 pr-8">
          <Avatar name={company.name} className="size-10 text-sm" />
          <div className="min-w-0 flex-1">
            <SheetTitle className="truncate">{company.name}</SheetTitle>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <StageBadge company={company} />
              <span className="inline-flex h-6 items-center gap-1.5 rounded-md border border-border px-2 text-xs text-muted-foreground">
                <PriorityIcon priority={company.priority} withLabel />
              </span>
              <span className="tabular text-sm font-medium">{formatCurrency(company.revenue)}</span>
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => logContact(company.id)} disabled={company.isRejected}>
            <PhoneCall /> Zaznamenat kontakt
          </Button>
          <Button size="sm" variant="outline" onClick={() => editTask(null, { companyId: company.id })}>
            <Plus /> Úkol
          </Button>
          <Button size="sm" variant="outline" onClick={() => editCompany(company)}>
            <Pencil /> Upravit
          </Button>
          <Menu>
            <MenuTrigger
              className="inline-flex size-7 items-center justify-center rounded-md border border-border text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              aria-label="Další akce"
            >
              <Ellipsis className="size-4" />
            </MenuTrigger>
            <MenuContent align="end">
              {company.isRejected ? (
                <MenuItem onClick={() => restoreCompany(company.id)}>
                  <RotateCcw /> Obnovit
                </MenuItem>
              ) : (
                <MenuItem onClick={() => rejectCompany(company.id)}>
                  <UserX /> Označit jako odmítnuté
                </MenuItem>
              )}
              <MenuSeparator />
              <MenuItem
                destructive
                onClick={() => {
                  const extra = tasks.length ? ` Smaže se i ${tasks.length} ${tasks.length === 1 ? "úkol" : tasks.length < 5 ? "úkoly" : "úkolů"}.` : "";
                  if (window.confirm(`Opravdu smazat klienta ${company.name}?${extra}`)) {
                    closeCompany();
                    deleteCompany(company.id);
                  }
                }}
              >
                <Trash2 /> Smazat klienta
              </MenuItem>
            </MenuContent>
          </Menu>
        </div>
      </div>

      <div className="scrollbar-thin flex-1 overflow-y-auto">
        {/* Fáze */}
        {!company.isRejected ? (
          <section className="border-b border-border px-6 py-5">
            <p className="mb-2.5 text-[11px] font-medium tracking-wide text-subtle uppercase">Fáze</p>
            <div className="grid grid-cols-4 gap-1">
              {STAGES.map((stage, i) => {
                const reached = i <= stageIndex;
                const current = i === stageIndex;
                return (
                  <button
                    key={stage.id}
                    type="button"
                    onClick={() => moveCompany(company.id, stage.id)}
                    className="group text-left"
                  >
                    <span
                      className={cn(
                        "block h-1.5 rounded-full transition-colors",
                        reached ? stage.dot : "bg-muted group-hover:bg-border-strong"
                      )}
                    />
                    <span
                      className={cn(
                        "mt-1.5 block truncate text-xs",
                        current ? "font-medium text-foreground" : "text-muted-foreground group-hover:text-foreground"
                      )}
                    >
                      {stage.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        ) : null}

        {/* Kontakt */}
        <section className="border-b border-border px-6 py-4">
          <InfoRow icon={<User />} label="Osoba">
            {company.contactPerson || empty}
          </InfoRow>
          <InfoRow icon={<Mail />} label="E-mail" copy={company.email || undefined}>
            {company.email ? (
              <a href={`mailto:${company.email}`} className="hover:underline">
                {company.email}
              </a>
            ) : (
              empty
            )}
          </InfoRow>
          <InfoRow icon={<Phone />} label="Telefon" copy={company.phone || undefined}>
            {company.phone ? (
              <a href={`tel:${company.phone.replace(/\s/g, "")}`} className="tabular hover:underline">
                {company.phone}
              </a>
            ) : (
              empty
            )}
          </InfoRow>
          <InfoRow icon={<Globe />} label="Web">
            {company.website ? (
              <a href={toHref(company.website)} target="_blank" rel="noreferrer" className="text-brand hover:underline">
                {displayDomain(company.website)}
              </a>
            ) : (
              empty
            )}
          </InfoRow>
          <InfoRow icon={<MapPin />} label="Adresa" copy={company.address || undefined}>
            {company.address || empty}
          </InfoRow>
        </section>

        {/* Obchod */}
        <section className="grid grid-cols-2 gap-x-6 gap-y-3 border-b border-border px-6 py-4 text-sm">
          <div>
            <p className="text-xs text-muted-foreground">Poslední kontakt</p>
            <p className={cn("mt-0.5", stale && "text-warning")}>
              {company.isContacted && company.lastContact
                ? `${formatRelative(company.lastContact)} · ${formatDate(company.lastContact)}`
                : "Zatím nekontaktováno"}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Zdroj</p>
            <p className="mt-0.5">{company.source || empty}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Přidáno</p>
            <p className="mt-0.5">{company.createdAt ? formatDate(company.createdAt) : empty}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">{company.status === "done" ? "Dokončeno" : "Otevřené úkoly"}</p>
            <p className="mt-0.5">
              {company.status === "done" ? (company.wonAt ? formatDate(company.wonAt) : empty) : openTasks}
            </p>
          </div>
        </section>

        {/* Poznámky */}
        <section className="border-b border-border px-6 py-4">
          <p className="mb-2 text-[11px] font-medium tracking-wide text-subtle uppercase">Poznámky</p>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            onBlur={() => {
              if (notes !== (company.notes ?? "")) updateCompany(company.id, { notes });
            }}
            placeholder="Přidat poznámku…"
            className="field-sizing-content min-h-20 w-full resize-none rounded-md border border-transparent bg-muted/50 px-3 py-2 text-sm outline-none placeholder:text-subtle hover:border-border focus:border-ring focus:bg-background"
          />
        </section>

        {/* Úkoly */}
        <section className="border-b border-border py-4">
          <div className="mb-1 flex items-center justify-between px-6">
            <p className="text-[11px] font-medium tracking-wide text-subtle uppercase">Úkoly</p>
            <button
              type="button"
              onClick={() => editTask(null, { companyId: company.id })}
              className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
            >
              <Plus className="size-3.5" /> Přidat
            </button>
          </div>
          {tasks.length === 0 ? (
            <p className="px-6 py-2 text-sm text-subtle">Žádné úkoly.</p>
          ) : (
            <div className="-mx-0">
              {tasks.map((t) => (
                <TaskRow key={t.id} task={t} showCompany={false} className="px-6" />
              ))}
            </div>
          )}
        </section>

        {/* Historie */}
        <section className="px-6 py-4">
          <p className="mb-3 text-[11px] font-medium tracking-wide text-subtle uppercase">Historie</p>
          {activity.length === 0 ? (
            <p className="text-sm text-subtle">Zatím žádné záznamy.</p>
          ) : (
            <ol className="relative space-y-3 border-l border-border pl-4">
              {activity.map((a) => (
                <li key={a.id} className="relative text-sm">
                  <span className="absolute top-1.5 -left-[20.5px] size-2 rounded-full border-2 border-background bg-border-strong" />
                  <p>{describeActivity(a, false)}</p>
                  <p className="text-xs text-muted-foreground">{formatRelative(a.at)}</p>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}
