"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { cs } from "date-fns/locale";
import { ArrowRight, Inbox, PhoneCall, Plus, Upload } from "lucide-react";
import { cn } from "@/lib/utils";
import { useBoard } from "@/context/BoardContext";
import { useUI } from "@/context/UIContext";
import { useDataActions } from "@/hooks/useDataActions";
import { PageBody, PageHeader } from "@/components/shell/PageHeader";
import { Button } from "@/components/ui/button";
import { EmptyState, Panel, PanelHeader, StageDot } from "@/components/ui/bits";
import { TaskRow } from "@/components/tasks/TaskRow";
import { MonthlyColumns, RankedBars, StageBars } from "@/components/dashboard/charts";
import { computeStats } from "@/lib/board";
import { describeActivity } from "@/lib/activity";
import { formatCurrency, formatCurrencyCompact, formatPercent, formatRelative } from "@/lib/format";
import { FOLLOW_UP_DAYS } from "@/lib/meta";

function StatTile({
  label,
  value,
  detail,
  tone,
}: {
  label: string;
  value: React.ReactNode;
  detail?: React.ReactNode;
  tone?: "muted";
}) {
  return (
    <Panel className="px-5 py-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn("mt-1.5 text-2xl font-semibold tracking-tight", tone === "muted" && "text-subtle")}>{value}</p>
      {detail ? <p className="mt-1 text-xs text-muted-foreground">{detail}</p> : null}
    </Panel>
  );
}

function greeting(now: Date) {
  const h = now.getHours();
  if (h < 5) return "Dobrou noc";
  if (h < 10) return "Dobré ráno";
  if (h < 18) return "Dobrý den";
  return "Dobrý večer";
}

export default function DashboardPage() {
  const { boardData, logContact } = useBoard();
  const { editCompany, openCompany } = useUI();
  const { pickImportFile } = useDataActions();

  const stats = useMemo(() => computeStats(boardData), [boardData]);
  const now = new Date();
  const hasClients = Object.keys(boardData.companies).length > 0;

  const agenda = [...stats.overdueTasks, ...stats.todayTasks, ...stats.upcomingTasks].slice(0, 7);
  const agendaRest = stats.overdueTasks.length + stats.todayTasks.length + stats.upcomingTasks.length - agenda.length;
  const activity = (boardData.activity ?? []).slice(0, 8);
  const sixMonthTotal = stats.monthly.reduce((s, m) => s + m.value, 0);

  return (
    <>
      <PageHeader
        title={greeting(now)}
        description={<span className="first-letter:uppercase">{format(now, "EEEE d. MMMM", { locale: cs })}</span>}
        actions={
          <Button onClick={() => editCompany(null)}>
            <Plus /> Nový klient
          </Button>
        }
      />

      <PageBody className="space-y-4">
        {!hasClients ? (
          <Panel>
            <EmptyState
              icon={<Inbox />}
              title="Začni prvním klientem"
              description="Přidej firmu, se kterou jednáš o webu. Statistiky se tu začnou skládat samy."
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
        ) : null}

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile
            label="Otevřená pipeline"
            value={formatCurrencyCompact(stats.openValue)}
            detail={`${stats.openCount} ${stats.openCount === 1 ? "zakázka" : stats.openCount > 1 && stats.openCount < 5 ? "zakázky" : "zakázek"} v jednání`}
          />
          <StatTile
            label="Vyhráno tento měsíc"
            value={formatCurrencyCompact(stats.wonThisMonthValue)}
            detail={`Celkem ${formatCurrencyCompact(stats.wonValue)} z ${stats.wonCount} dokončených`}
          />
          <StatTile
            label="Úspěšnost"
            value={stats.winRate === null ? "—" : formatPercent(stats.winRate)}
            tone={stats.winRate === null ? "muted" : undefined}
            detail={
              stats.winRate === null
                ? "Zatím nic uzavřeno"
                : `${stats.wonCount} vyhráno · ${stats.rejectedCount} odmítnuto`
            }
          />
          <StatTile
            label="Průměrná zakázka"
            value={stats.avgDealValue === null ? "—" : formatCurrencyCompact(stats.avgDealValue)}
            tone={stats.avgDealValue === null ? "muted" : undefined}
            detail="Z dokončených zakázek"
          />
        </div>

        <div className="grid gap-4 lg:grid-cols-5">
          <Panel className="lg:col-span-3">
            <PanelHeader
              title="Pipeline podle fáze"
              description="Hodnota zakázek v jednotlivých fázích"
              action={
                <Link href="/pipeline" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
                  Otevřít <ArrowRight className="size-3" />
                </Link>
              }
            />
            <div className="px-5 pb-5">
              <StageBars data={stats.byStage} />
            </div>
          </Panel>

          <Panel className="lg:col-span-2">
            <PanelHeader
              title="Vyhráno po měsících"
              description={
                <>
                  Za půl roku <span className="tabular text-foreground">{formatCurrency(sixMonthTotal)}</span>
                </>
              }
            />
            <div className="px-5 pb-4">
              <MonthlyColumns data={stats.monthly} />
              {stats.wonWithoutDate > 0 ? (
                <p className="mt-3 text-xs text-subtle">
                  {stats.wonWithoutDate} starších zakázek nemá datum dokončení, v grafu nejsou.
                </p>
              ) : null}
            </div>
          </Panel>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <Panel className="flex flex-col">
            <PanelHeader
              title="Ozvat se"
              description={`Bez kontaktu ${FOLLOW_UP_DAYS}+ dní (nebo vůbec) a bez naplánovaného úkolu`}
              action={
                stats.needsAttention.length > 0 ? (
                  <span className="tabular rounded bg-warning/12 px-1.5 text-xs font-medium text-warning">{stats.needsAttention.length}</span>
                ) : null
              }
            />
            {stats.needsAttention.length === 0 ? (
              <p className="px-5 pb-5 text-sm text-muted-foreground">Na všechny klienty máš čerstvý kontakt nebo naplánovaný úkol.</p>
            ) : (
              <div className="divide-y divide-border border-t border-border">
                {stats.needsAttention.slice(0, 6).map(({ company, days }) => (
                  <div
                    key={company.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => openCompany(company.id)}
                    onKeyDown={(e) => e.key === "Enter" && openCompany(company.id)}
                    className="group flex cursor-pointer items-center gap-3 px-5 py-2.5 outline-none hover:bg-accent/60 focus-visible:bg-accent"
                  >
                    <StageDot stage={company.status} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm">{company.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {days === null ? "Zatím nekontaktováno" : `Naposledy ${formatRelative(company.lastContact)}`}
                        {company.revenue ? ` · ${formatCurrency(company.revenue)}` : ""}
                      </p>
                    </div>
                    <Button
                      size="xs"
                      variant="outline"
                      onClick={(e) => {
                        e.stopPropagation();
                        logContact(company.id);
                      }}
                      title="Zaznamenat dnešní kontakt"
                    >
                      <PhoneCall /> Kontaktováno
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Panel>

          <Panel className="flex flex-col">
            <PanelHeader
              title="Úkoly na nejbližší dny"
              description={`${stats.completedThisWeek} dokončeno za posledních 7 dní`}
              action={
                <Link href="/tasks" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
                  Všechny <ArrowRight className="size-3" />
                </Link>
              }
            />
            {agenda.length === 0 ? (
              <p className="px-5 pb-5 text-sm text-muted-foreground">Na příští týden nic naplánovaného.</p>
            ) : (
              <div className="divide-y divide-border border-t border-border">
                {agenda.map((t) => (
                  <TaskRow key={t.id} task={t} className="px-5" />
                ))}
                {agendaRest > 0 ? (
                  <Link href="/tasks" className="block px-5 py-2.5 text-xs text-muted-foreground hover:text-foreground">
                    a dalších {agendaRest}…
                  </Link>
                ) : null}
              </div>
            )}
          </Panel>
        </div>

        <div className="grid gap-4 lg:grid-cols-5">
          <Panel className="lg:col-span-2">
            <PanelHeader title="Odkud chodí klienti" description="Počet aktivních klientů podle zdroje" />
            <div className="px-5 pb-5">
              {stats.sources.length === 0 ? (
                <p className="text-sm text-muted-foreground">Zatím žádná data.</p>
              ) : (
                <>
                  <RankedBars data={stats.sources} />
                  {stats.sources.length === 1 && stats.sources[0].label === "Neuvedeno" ? (
                    <p className="mt-3 text-xs text-subtle">U klientů vyplň pole Zdroj a uvidíš, který kanál nosí nejvíc.</p>
                  ) : null}
                </>
              )}
            </div>
          </Panel>

          <Panel className="lg:col-span-3">
            <PanelHeader title="Poslední aktivita" />
            {activity.length === 0 ? (
              <p className="px-5 pb-5 text-sm text-muted-foreground">Historie se začne plnit, jak budeš s klienty pracovat.</p>
            ) : (
              <ul className="divide-y divide-border border-t border-border">
                {activity.map((a) => {
                  const company = a.companyId ? boardData.companies[a.companyId] : undefined;
                  return (
                    <li key={a.id}>
                      <button
                        type="button"
                        disabled={!company}
                        onClick={() => company && openCompany(company.id)}
                        className="flex w-full items-center gap-3 px-5 py-2.5 text-left text-sm enabled:hover:bg-accent/60"
                      >
                        {company ? <StageDot stage={company.status} rejected={company.isRejected} /> : <span className="size-2 rounded-full bg-border-strong" />}
                        <span className="min-w-0 flex-1 truncate">{describeActivity(a)}</span>
                        <span className="shrink-0 text-xs text-muted-foreground">{formatRelative(a.at)}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
        </div>
      </PageBody>
    </>
  );
}
