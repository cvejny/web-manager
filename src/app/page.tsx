"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { cs } from "date-fns/locale";
import {
  Activity,
  ArrowRight,
  BarChart3,
  BellRing,
  CalendarClock,
  CalendarPlus,
  Hammer,
  Inbox,
  Mail,
  MessageSquare,
  Phone,
  PhoneCall,
  Plus,
  Sparkles,
  SquareKanban,
  Upload,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useBoard } from "@/context/BoardContext";
import { useUI } from "@/context/UIContext";
import { useToast } from "@/components/ui/toast";
import { useDataActions } from "@/hooks/useDataActions";
import { PageBody } from "@/components/shell/PageHeader";
import { Button } from "@/components/ui/button";
import { Avatar, EmptyState, Panel, PanelHeader, StageDot } from "@/components/ui/bits";
import { TaskRow } from "@/components/tasks/TaskRow";
import { StageStrip } from "@/components/dashboard/charts";
import { AnimatedNumber, ProgressRing, Sparkline } from "@/components/dashboard/visuals";
import { checklistProgress, computeStats } from "@/lib/board";
import { describeActivity } from "@/lib/activity";
import { capitalizeFirst, formatCurrency, formatCurrencyCompact, formatRelative, plural } from "@/lib/format";
import type { Company, Task } from "@/types";

function greeting(now: Date) {
  const h = now.getHours();
  if (h < 5) return "Dobrou noc";
  if (h < 10) return "Dobré ráno";
  if (h < 18) return "Dobrý den";
  return "Dobrý večer";
}

const CHANNEL_ICON: Record<string, React.ReactNode> = {
  phone: <Phone />,
  email: <Mail />,
  meeting: <Users />,
  message: <MessageSquare />,
};

function rise(i: number) {
  return { ["--i" as string]: i } as React.CSSProperties;
}

export default function DashboardPage() {
  const { boardData, logContact } = useBoard();
  const { editCompany, editTask, openCompany } = useUI();
  const { toast } = useToast();
  const { pickImportFile } = useDataActions();

  const stats = useMemo(() => computeStats(boardData), [boardData]);
  const now = new Date();
  const hasClients = Object.keys(boardData.companies).length > 0;

  const projects = useMemo(
    () =>
      Object.values(boardData.companies)
        .filter((c) => !c.isRejected && c.status === "in-progress")
        .map((c) => ({ company: c, progress: checklistProgress(c) }))
        .sort((a, b) => b.progress.ratio - a.progress.ratio),
    [boardData.companies]
  );

  const activity = (boardData.activity ?? []).slice(0, 5);
  const followUps = stats.needsAttention.length;

  // Jedna věta o tom, co dnes čeká.
  const summary: React.ReactNode[] = [];
  if (stats.overdueTasks.length > 0)
    summary.push(
      <span key="o" className="font-medium text-danger">
        {stats.overdueTasks.length} {plural(stats.overdueTasks.length, "úkol", "úkoly", "úkolů")} po termínu
      </span>
    );
  if (stats.todayTasks.length > 0)
    summary.push(
      <span key="t" className="font-medium text-foreground">
        {stats.todayTasks.length} {plural(stats.todayTasks.length, "úkol", "úkoly", "úkolů")} na dnes
      </span>
    );
  if (followUps > 0)
    summary.push(
      <span key="f" className="font-medium text-foreground">
        {followUps} {plural(followUps, "klienta, který čeká", "klienty, kteří čekají", "klientů, kteří čekají")} na tvoji zprávu
      </span>
    );

  return (
    <PageBody className="space-y-4 pt-4 sm:pt-6 lg:pt-8">
      {/* ---------- Úvod ---------- */}
      <section className="animate-rise relative overflow-hidden rounded-2xl border border-border bg-card shadow-card" style={rise(0)}>
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="animate-drift absolute -top-28 -right-20 size-80 rounded-full bg-brand/28 blur-3xl dark:bg-brand/30" />
          <div className="animate-drift absolute -bottom-36 right-1/4 size-72 rounded-full bg-hue-7/24 blur-3xl [animation-delay:-7s] dark:bg-hue-7/26" />
          <div className="animate-drift absolute -top-24 left-1/3 size-60 rounded-full bg-hue-5/20 blur-3xl [animation-delay:-13s] dark:bg-hue-5/18" />
        </div>

        <div className="relative grid gap-6 p-5 sm:p-7 lg:grid-cols-[1fr_auto] lg:items-end">
          <div className="min-w-0">
            <p className="text-sm text-muted-foreground">{capitalizeFirst(format(now, "EEEE d. MMMM", { locale: cs }))}</p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">{greeting(now)} 👋</h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              {!hasClients ? (
                "Tady uvidíš, co tě dnes čeká. Začni prvním klientem."
              ) : summary.length > 0 ? (
                <>
                  Dnes máš{" "}
                  {summary.map((part, i) => (
                    <React.Fragment key={i}>
                      {i > 0 ? (i === summary.length - 1 ? " a " : ", ") : null}
                      {part}
                    </React.Fragment>
                  ))}
                  .
                </>
              ) : (
                "Dnes nic nehoří. Ideální chvíle oslovit někoho nového nebo posunout rozpracovaný web."
              )}
            </p>

            <div className="mt-5 flex flex-wrap gap-2">
              <Button onClick={() => editCompany(null)} className="bg-brand text-brand-foreground hover:bg-brand-strong dark:hover:bg-brand/85">
                <Plus /> Nový klient
              </Button>
              <Button variant="outline" onClick={() => editTask(null)}>
                <CalendarPlus /> Nový úkol
              </Button>
              <Button variant="ghost" render={<Link href="/pipeline" />} nativeButton={false}>
                <SquareKanban /> Pipeline
              </Button>
            </div>
          </div>

          {hasClients ? (
            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              <HeroFigure
                label="V jednání"
                value={<AnimatedNumber value={stats.openValue} format={formatCurrencyCompact} />}
                detail={`${stats.openCount} ${plural(stats.openCount, "zakázka", "zakázky", "zakázek")}`}
                dot="bg-brand"
                index={1}
              />
              <HeroFigure
                label="Vyhráno v měsíci"
                value={<AnimatedNumber value={stats.wonThisMonthValue} format={formatCurrencyCompact} />}
                detail={`${stats.wonThisMonthCount} ${plural(stats.wonThisMonthCount, "zakázka", "zakázky", "zakázek")}`}
                dot="bg-stage-done"
                index={2}
              />
              <HeroFigure
                label="Rozpracováno"
                value={<AnimatedNumber value={stats.projectsCount} />}
                detail={plural(stats.projectsCount, "web", "weby", "webů")}
                dot="bg-stage-progress"
                index={3}
              />
            </div>
          ) : null}
        </div>

        {hasClients ? (
          <Link
            href="/pipeline"
            className="group relative block border-t border-border/70 bg-background/40 px-5 py-4 backdrop-blur-sm transition-colors hover:bg-background/70 sm:px-7"
          >
            <div className="mb-2.5 flex items-center justify-between text-xs">
              <span className="font-medium text-muted-foreground">Klienti podle fáze</span>
              <span className="inline-flex items-center gap-1 text-muted-foreground transition-colors group-hover:text-foreground">
                Otevřít pipeline <ArrowRight className="size-3 transition-transform group-hover:translate-x-0.5" />
              </span>
            </div>
            <StageStrip data={stats.byStage} />
          </Link>
        ) : null}
      </section>

      {!hasClients ? (
        <Panel className="animate-rise" style={rise(1)}>
          <EmptyState
            icon={<Inbox />}
            title="Zatím tu nikdo není"
            description="Přidej firmu, se kterou jednáš o webu. Úkoly, projekty i statistiky se začnou skládat samy."
            action={
              <div className="flex gap-2">
                <Button onClick={() => editCompany(null)}>
                  <Plus /> Nový klient
                </Button>
                <Button variant="outline" onClick={pickImportFile}>
                  <Upload /> Načíst zálohu
                </Button>
              </div>
            }
          />
        </Panel>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="min-w-0 space-y-4 lg:col-span-2">
            <AgendaPanel
              overdue={stats.overdueTasks}
              today={stats.todayTasks}
              upcoming={stats.upcomingTasks}
              completedThisWeek={stats.completedThisWeek}
              onAdd={() => editTask(null)}
            />
            <ProjectsPanel projects={projects} onOpen={openCompany} />
          </div>

          <div className="min-w-0 space-y-4">
            <Panel className="animate-rise flex flex-col" style={rise(3)}>
              <PanelHeader
                icon={<BellRing />}
                tone="amber"
                title="Ozvat se"
                description="Dlouho bez kontaktu a bez úkolu"
                action={
                  followUps > 0 ? (
                    <span className="tabular rounded-full bg-warning/14 px-2 py-0.5 text-xs font-semibold text-warning">{followUps}</span>
                  ) : null
                }
              />
              {followUps === 0 ? (
                <div className="flex items-center gap-3 px-5 pb-5 text-sm text-muted-foreground">
                  <span className="flex size-8 items-center justify-center rounded-full bg-success/12 text-base">👌</span>
                  Všichni mají čerstvý kontakt nebo naplánovaný úkol.
                </div>
              ) : (
                <div className="divide-y divide-border border-t border-border">
                  {stats.needsAttention.slice(0, 5).map(({ company, days }) => (
                    <FollowUpRow
                      key={company.id}
                      company={company}
                      days={days}
                      onOpen={() => openCompany(company.id)}
                      onLog={() => {
                        logContact(company.id);
                        toast({ title: "Kontakt zaznamenán", description: company.name, tone: "success" });
                      }}
                    />
                  ))}
                  {followUps > 5 ? (
                    <Link href="/clients" className="block px-5 py-2.5 text-xs text-muted-foreground hover:text-foreground">
                      a dalších {followUps - 5}…
                    </Link>
                  ) : null}
                </div>
              )}
            </Panel>

            <Panel className="animate-rise" style={rise(4)}>
              <PanelHeader icon={<Activity />} tone="violet" title="Poslední aktivita" />
              {activity.length === 0 ? (
                <p className="px-5 pb-5 text-sm text-muted-foreground">Historie se začne plnit, jak budeš s klienty pracovat.</p>
              ) : (
                <ol className="relative px-5 pb-4">
                  <span aria-hidden className="absolute top-2 bottom-6 left-[23px] w-px bg-border" />
                  {activity.map((a, i) => {
                    const company = a.companyId ? boardData.companies[a.companyId] : undefined;
                    return (
                      <li key={a.id} className="animate-rise relative" style={rise(5 + i)}>
                        <button
                          type="button"
                          disabled={!company}
                          onClick={() => company && openCompany(company.id)}
                          className="-mx-2 flex w-[calc(100%+1rem)] items-start gap-3 rounded-lg px-2 py-2 text-left text-sm enabled:hover:bg-accent/60"
                        >
                          <span className="relative z-10 mt-1 flex size-3.5 items-center justify-center rounded-full bg-card">
                            {company ? (
                              <StageDot stage={company.status} rejected={company.isRejected} className="size-2.5" />
                            ) : (
                              <span className="block size-2.5 rounded-full bg-border-strong" />
                            )}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="line-clamp-2 leading-snug">{describeActivity(a)}</span>
                            {a.note ? (
                              <span className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted-foreground [&_svg]:size-3 [&_svg]:shrink-0">
                                {a.channel ? CHANNEL_ICON[a.channel] : null}
                                <span className="truncate">{a.note}</span>
                              </span>
                            ) : null}
                            <span className="mt-0.5 block text-xs text-subtle">{formatRelative(a.at)}</span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              )}
            </Panel>

            <Link
              href="/stats"
              className="animate-rise group block overflow-hidden rounded-xl border border-border bg-card bg-glow shadow-card transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-lift"
              style={rise(6)}
            >
              <div className="flex items-start justify-between gap-3 px-5 pt-4">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">Vyhráno za půl roku</p>
                  <p className="tabular mt-1 text-xl font-semibold tracking-tight">
                    {formatCurrency(stats.monthly.reduce((s, m) => s + m.value, 0))}
                  </p>
                </div>
                <span className="inline-flex size-7 items-center justify-center rounded-lg bg-brand/12 text-brand transition-transform duration-300 group-hover:scale-110 group-hover:rotate-6">
                  <BarChart3 className="size-4" />
                </span>
              </div>
              <Sparkline data={stats.monthly.map((m) => m.value)} className="mx-5 mt-3 h-10" />
              <p className="flex items-center gap-1 px-5 pt-3 pb-4 text-xs font-medium text-brand">
                Všechny statistiky <ArrowRight className="size-3 transition-transform group-hover:translate-x-0.5" />
              </p>
            </Link>
          </div>
        </div>
      )}
    </PageBody>
  );
}

function HeroFigure({
  label,
  value,
  detail,
  dot,
  index,
}: {
  label: string;
  value: React.ReactNode;
  detail: string;
  dot: string;
  index: number;
}) {
  return (
    <div
      className="animate-rise min-w-0 rounded-xl border border-border/70 bg-card/70 px-3 py-3 shadow-card backdrop-blur-md sm:min-w-36 sm:px-4"
      style={rise(index)}
    >
      <p className="flex items-center gap-1.5 truncate text-[11px] font-medium text-muted-foreground sm:text-xs">
        <span className={cn("size-1.5 shrink-0 rounded-full", dot)} />
        {label}
      </p>
      <p className="mt-1 truncate text-lg font-semibold tracking-tight sm:text-xl">{value}</p>
      <p className="truncate text-[11px] text-muted-foreground">{detail}</p>
    </div>
  );
}

function AgendaPanel({
  overdue,
  today,
  upcoming,
  completedThisWeek,
  onAdd,
}: {
  overdue: Task[];
  today: Task[];
  upcoming: Task[];
  completedThisWeek: number;
  onAdd: () => void;
}) {
  const LIMIT = 8;
  const overdueShown = overdue.slice(0, LIMIT);
  const todayShown = today.slice(0, LIMIT - overdueShown.length);
  const upcomingShown = upcoming.slice(0, LIMIT - overdueShown.length - todayShown.length);
  const groups = [
    { id: "overdue", label: "Po termínu", tone: "text-danger", dot: "bg-danger", tasks: overdueShown, count: overdue.length },
    { id: "today", label: "Dnes", tone: "text-brand", dot: "bg-brand", tasks: todayShown, count: today.length },
    { id: "upcoming", label: "Příštích 7 dní", tone: "text-muted-foreground", dot: "bg-border-strong", tasks: upcomingShown, count: upcoming.length },
  ].filter((g) => g.tasks.length > 0);
  const total = overdue.length + today.length + upcoming.length;
  const hidden = total - overdueShown.length - todayShown.length - upcomingShown.length;

  return (
    <Panel className="animate-rise flex flex-col" style={rise(1)}>
      <PanelHeader
        icon={<CalendarClock />}
        tone="brand"
        title="Co tě čeká"
        description={`${completedThisWeek} ${plural(completedThisWeek, "úkol", "úkoly", "úkolů")} hotovo za posledních 7 dní`}
        action={
          <div className="flex items-center gap-1">
            <Button size="xs" variant="ghost" onClick={onAdd}>
              <Plus /> Úkol
            </Button>
            <Button size="xs" variant="ghost" render={<Link href="/tasks" />} nativeButton={false}>
              Vše <ArrowRight />
            </Button>
          </div>
        }
      />
      {groups.length === 0 ? (
        <div className="flex flex-col items-center gap-2 border-t border-border px-5 py-10 text-center">
          <span className="animate-pop flex size-11 items-center justify-center rounded-full bg-success/12 text-success">
            <Sparkles className="size-5" />
          </span>
          <p className="text-sm font-medium">Na příští týden je čisto</p>
          <p className="text-xs text-muted-foreground">Naplánuj si další krok u některého klienta.</p>
        </div>
      ) : (
        <div className="border-t border-border">
          {groups.map((g) => (
            <div key={g.id}>
              <p className={cn("flex items-center gap-2 px-5 pt-3 pb-1 text-[11px] font-semibold tracking-wide uppercase", g.tone)}>
                <span className={cn("size-1.5 rounded-full", g.dot)} />
                {g.label}
                <span className="tabular font-medium text-subtle">{g.count}</span>
              </p>
              <div className="divide-y divide-border">
                {g.tasks.map((t) => (
                  <TaskRow key={t.id} task={t} className="px-5" />
                ))}
              </div>
            </div>
          ))}
          {hidden > 0 ? (
            <Link href="/tasks" className="block border-t border-border px-5 py-2.5 text-xs text-muted-foreground hover:text-foreground">
              a dalších {hidden}…
            </Link>
          ) : null}
        </div>
      )}
    </Panel>
  );
}

function ProjectsPanel({
  projects,
  onOpen,
}: {
  projects: { company: Company; progress: ReturnType<typeof checklistProgress> }[];
  onOpen: (id: string) => void;
}) {
  return (
    <Panel className="animate-rise" style={rise(2)}>
      <PanelHeader
        icon={<Hammer />}
        tone="amber"
        title="Rozpracované weby"
        description={
          projects.length === 0
            ? "Nic není ve fázi V realizaci"
            : `${projects.length} ${plural(projects.length, "projekt", "projekty", "projektů")} ve fázi V realizaci`
        }
      />
      {projects.length === 0 ? (
        <p className="px-5 pb-5 text-sm text-muted-foreground">
          Až klienta přesuneš do „V realizaci“, objeví se tady i s postupem prací.
        </p>
      ) : (
        <div className="grid gap-3 px-5 pb-5 sm:grid-cols-2">
          {projects.map(({ company, progress }, i) => {
            const next = company.checklist?.find((item) => !item.done);
            return (
              <button
                key={company.id}
                type="button"
                onClick={() => onOpen(company.id)}
                className="animate-rise group flex items-center gap-3 rounded-xl border border-border bg-background/60 p-3 text-left transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:border-stage-progress/40 hover:shadow-lift"
                style={rise(3 + i)}
              >
                <ProgressRing value={progress.total > 0 ? progress.ratio : 0} label={progress.total > 0 ? undefined : "—"} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <Avatar name={company.name} className="size-5 rounded-md text-[9px]" />
                    <span className="truncate text-sm font-medium">{company.name}</span>
                  </span>
                  <span className="mt-1 block truncate text-xs text-muted-foreground">
                    {progress.total === 0
                      ? "Bez checklistu"
                      : next
                      ? <>Další krok: <span className="text-foreground">{next.label}</span></>
                      : "Vše hotovo, můžeš předat"}
                  </span>
                  {company.revenue ? (
                    <span className="tabular mt-0.5 block text-xs text-subtle">{formatCurrency(company.revenue)}</span>
                  ) : null}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </Panel>
  );
}

function FollowUpRow({
  company,
  days,
  onOpen,
  onLog,
}: {
  company: Company;
  days: number | null;
  onOpen: () => void;
  onLog: () => void;
}) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => e.key === "Enter" && onOpen()}
      className="group flex cursor-pointer items-center gap-3 px-5 py-2.5 outline-none hover:bg-accent/60 focus-visible:bg-accent"
    >
      <Avatar name={company.name} />
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 truncate text-sm">
          <span className="truncate">{company.name}</span>
          <StageDot stage={company.status} />
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {days === null ? "Zatím nekontaktováno" : `Naposledy ${formatRelative(company.lastContact)}`}
        </p>
      </div>
      <Button
        size="icon-sm"
        variant="outline"
        onClick={(e) => {
          e.stopPropagation();
          onLog();
        }}
        title="Zaznamenat dnešní kontakt"
        aria-label={`Zaznamenat kontakt: ${company.name}`}
        className="shrink-0 transition-colors hover:border-success/50 hover:text-success"
      >
        <PhoneCall />
      </Button>
    </div>
  );
}
