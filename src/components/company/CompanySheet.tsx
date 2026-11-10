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
  Users,
  MessageSquare,
  Maximize2,
  Minimize2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useBoard } from "@/context/BoardContext";
import { useUI } from "@/context/UIContext";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { Avatar, PriorityIcon, Segmented, StageBadge } from "@/components/ui/bits";
import { useToast } from "@/components/ui/toast";
import { useUndoable } from "@/hooks/useUndoable";
import { TaskRow } from "@/components/tasks/TaskRow";
import { ProjectChecklist } from "@/components/company/ProjectChecklist";
import { CHANNELS, STAGES, type ContactChannel } from "@/lib/meta";
import { displayDomain, formatCurrency, formatDate, formatRelative, toHref } from "@/lib/format";
import { describeActivity } from "@/lib/activity";
import { checklistProgress, isStale } from "@/lib/board";
import type { Company } from "@/types";

export function CompanySheet() {
  const { detailCompanyId, closeCompany, detailExpanded } = useUI();
  const { boardData } = useBoard();
  const company = detailCompanyId ? boardData.companies[detailCompanyId] : undefined;

  // Drží poslední zobrazenou firmu, aby panel při zavírací animaci nezmizel naprázdno.
  const [last, setLast] = useState<Company | undefined>(company);
  if (company && company !== last) setLast(company);
  const shown = company ?? last;

  return (
    <Sheet open={Boolean(company)} onOpenChange={(open) => !open && closeCompany()}>
      <SheetContent expanded={detailExpanded}>
        {shown ? <CompanyDetail key={shown.id} company={shown} expanded={detailExpanded} /> : null}
      </SheetContent>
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

function SectionTitle({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="mb-2.5 flex items-center justify-between gap-2">
      <p className="text-[11px] font-medium tracking-wide text-subtle uppercase">{children}</p>
      {aside}
    </div>
  );
}

function ChannelIcon({ channel }: { channel?: string }) {
  const cls = "size-3.5 text-subtle";
  if (channel === "email") return <Mail className={cls} />;
  if (channel === "meeting") return <Users className={cls} />;
  if (channel === "message") return <MessageSquare className={cls} />;
  return <Phone className={cls} />;
}

const empty = <span className="text-subtle">—</span>;

function CompanyDetail({ company, expanded }: { company: Company; expanded: boolean }) {
  const { boardData, updateCompany, moveCompany, logContact, rejectCompany, restoreCompany, deleteCompany } = useBoard();
  const { editCompany, editTask, closeCompany, setDetailExpanded } = useUI();
  const { toast } = useToast();
  const undoable = useUndoable();
  const [notes, setNotes] = useState(company.notes ?? "");
  const [logging, setLogging] = useState(false);
  const [channel, setChannel] = useState<ContactChannel>("phone");
  const [contactNote, setContactNote] = useState("");

  const tasks = useMemo(
    () =>
      Object.values(boardData.tasks ?? {})
        .filter((t) => t.companyId === company.id)
        .sort((a, b) => Number(a.isCompleted) - Number(b.isCompleted) || a.dueDate.localeCompare(b.dueDate)),
    [boardData.tasks, company.id]
  );
  const openTasks = tasks.filter((t) => !t.isCompleted).length;

  const activity = useMemo(
    () => (boardData.activity ?? []).filter((a) => a.companyId === company.id).slice(0, expanded ? 40 : 12),
    [boardData.activity, company.id, expanded]
  );

  const stale = isStale(company);
  const stageIndex = STAGES.findIndex((s) => s.id === company.status);
  const stageVar = company.isRejected ? "--stage-rejected" : STAGES[stageIndex]?.cssVar ?? "--stage-lead";
  const progress = checklistProgress(company);
  const showChecklist = expanded || company.status === "in-progress" || progress.total > 0;

  const submitContact = (e: React.FormEvent) => {
    e.preventDefault();
    logContact(company.id, { channel, note: contactNote });
    setLogging(false);
    setContactNote("");
    toast({ title: "Kontakt zaznamenán", description: company.name, tone: "success" });
  };

  /* ---------- jednotlivé sekce ---------- */

  const stageSection = !company.isRejected ? (
    <section className="border-b border-border px-6 py-5">
      <SectionTitle>Fáze</SectionTitle>
      <div className="grid grid-cols-4 gap-1">
        {STAGES.map((stage, i) => {
          const reached = i <= stageIndex;
          const current = i === stageIndex;
          return (
            <button key={stage.id} type="button" onClick={() => moveCompany(company.id, stage.id)} className="group text-left">
              <span className={cn("block h-1.5 rounded-full transition-colors", reached ? stage.dot : "bg-muted group-hover:bg-border-strong")} />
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
  ) : null;

  const checklistSection = showChecklist ? (
    <section className="border-b border-border px-6 py-5">
      <SectionTitle>Postup projektu</SectionTitle>
      <ProjectChecklist company={company} />
    </section>
  ) : null;

  const contactSection = (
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
  );

  const dealSection = (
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
        <p className="mt-0.5">{company.status === "done" ? (company.wonAt ? formatDate(company.wonAt) : empty) : openTasks}</p>
      </div>
    </section>
  );

  const notesSection = (
    <section className="border-b border-border px-6 py-4">
      <SectionTitle>Poznámky</SectionTitle>
      <textarea
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        onBlur={() => {
          if (notes !== (company.notes ?? "")) updateCompany(company.id, { notes });
        }}
        placeholder="Přidat poznámku…"
        className={cn(
          "field-sizing-content w-full resize-none rounded-lg border border-transparent bg-muted/60 px-3 py-2 text-sm outline-none placeholder:text-subtle hover:border-border focus:border-ring focus:bg-background",
          expanded ? "min-h-36" : "min-h-20"
        )}
      />
    </section>
  );

  const tasksSection = (
    <section className="border-b border-border py-4">
      <div className="px-6">
        <SectionTitle
          aside={
            <button
              type="button"
              onClick={() => editTask(null, { companyId: company.id })}
              className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
            >
              <Plus className="size-3.5" /> Přidat
            </button>
          }
        >
          Úkoly
        </SectionTitle>
      </div>
      {tasks.length === 0 ? (
        <p className="px-6 text-sm text-subtle">Žádné úkoly.</p>
      ) : (
        <div>
          {tasks.map((t) => (
            <TaskRow key={t.id} task={t} showCompany={false} className="px-6" />
          ))}
        </div>
      )}
    </section>
  );

  const historySection = (
    <section className="px-6 py-4">
      <SectionTitle>Historie</SectionTitle>
      {activity.length === 0 ? (
        <p className="text-sm text-subtle">Zatím žádné záznamy.</p>
      ) : (
        <ol className="relative space-y-3 border-l border-border pl-4">
          {activity.map((a) => (
            <li key={a.id} className="relative text-sm">
              <span className="absolute top-1.5 -left-[20.5px] size-2 rounded-full border-2 border-background bg-border-strong" />
              <p className="flex items-center gap-1.5">
                {a.type === "contact_logged" ? <ChannelIcon channel={a.channel} /> : null}
                {describeActivity(a, false)}
              </p>
              {a.note ? (
                <p className="mt-1 rounded-lg bg-muted/70 px-2.5 py-1.5 text-[13px] whitespace-pre-wrap text-foreground/90">{a.note}</p>
              ) : null}
              <p className="mt-0.5 text-xs text-muted-foreground">{formatRelative(a.at)}</p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Hlavička */}
      <div className="relative border-b border-border px-6 pt-6 pb-5">
        <div
          aria-hidden
          className={cn("pointer-events-none absolute inset-0", expanded ? "sm:rounded-t-2xl" : "sm:rounded-t-xl")}
          style={{ background: `linear-gradient(180deg, color-mix(in oklab, var(${stageVar}) 10%, transparent), transparent 85%)` }}
        />

        <button
          type="button"
          onClick={() => setDetailExpanded(!expanded)}
          className="absolute top-3 right-12 z-10 hidden size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground sm:inline-flex"
          aria-label={expanded ? "Zmenšit na boční panel" : "Otevřít ve velkém okně"}
          title={expanded ? "Zmenšit na boční panel" : "Otevřít ve velkém okně"}
        >
          {expanded ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
        </button>

        <div className="relative">
          <div className="flex items-start gap-3 pr-16">
            <Avatar name={company.name} className={cn(expanded ? "size-12 text-base" : "size-10 text-sm")} />
            <div className="min-w-0 flex-1">
              <SheetTitle className={cn("truncate", expanded && "text-2xl")}>{company.name}</SheetTitle>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <StageBadge company={company} />
                <span className="inline-flex h-6 items-center gap-1.5 rounded-md border border-border px-2 text-xs text-muted-foreground">
                  <PriorityIcon priority={company.priority} withLabel />
                </span>
                <span className="tabular text-sm font-medium">{formatCurrency(company.revenue)}</span>
                {expanded && company.website ? (
                  <a
                    href={toHref(company.website)}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sm text-brand hover:underline"
                  >
                    {displayDomain(company.website)}
                  </a>
                ) : null}
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            <Button size="sm" onClick={() => setLogging((v) => !v)} disabled={company.isRejected}>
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
                  <MenuItem
                    onClick={() => {
                      restoreCompany(company.id);
                      toast({ title: "Klient obnoven", description: company.name, tone: "success" });
                    }}
                  >
                    <RotateCcw /> Obnovit
                  </MenuItem>
                ) : (
                  <MenuItem onClick={() => undoable("Označeno jako odmítnuté", () => rejectCompany(company.id), company.name)}>
                    <UserX /> Označit jako odmítnuté
                  </MenuItem>
                )}
                <MenuSeparator />
                <MenuItem
                  destructive
                  onClick={() => {
                    const extra = tasks.length ? `Včetně ${tasks.length} ${tasks.length === 1 ? "úkolu" : "úkolů"}` : company.name;
                    closeCompany();
                    undoable(`Smazáno: ${company.name}`, () => deleteCompany(company.id), extra);
                  }}
                >
                  <Trash2 /> Smazat klienta
                </MenuItem>
              </MenuContent>
            </Menu>
          </div>

          {logging ? (
            <form onSubmit={submitContact} className="mt-4 max-w-2xl space-y-2.5 rounded-xl border border-border bg-card p-3 shadow-card">
              <Segmented size="sm" value={channel} onChange={setChannel} options={CHANNELS.map((ch) => ({ value: ch.id, label: ch.label }))} />
              <textarea
                autoFocus
                value={contactNote}
                onChange={(e) => setContactNote(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submitContact(e);
                }}
                placeholder="Co jste probrali? (nepovinné)"
                className="field-sizing-content min-h-16 w-full resize-none rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none placeholder:text-subtle focus:border-ring focus:ring-3 focus:ring-ring/30"
              />
              <div className="flex justify-end gap-2">
                <Button type="button" size="sm" variant="ghost" onClick={() => setLogging(false)}>
                  Zrušit
                </Button>
                <Button type="submit" size="sm">
                  Uložit kontakt
                </Button>
              </div>
            </form>
          ) : null}
        </div>
      </div>

      {expanded ? (
        <div className="grid min-h-0 flex-1 lg:grid-cols-2">
          <div className="scrollbar-thin min-h-0 overflow-y-auto lg:border-r lg:border-border">
            {stageSection}
            {contactSection}
            {dealSection}
            {notesSection}
          </div>
          <div className="scrollbar-thin min-h-0 overflow-y-auto">
            {checklistSection}
            {tasksSection}
            {historySection}
          </div>
        </div>
      ) : (
        <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
          {stageSection}
          {checklistSection}
          {contactSection}
          {dealSection}
          {notesSection}
          {tasksSection}
          {historySection}
        </div>
      )}
    </div>
  );
}
