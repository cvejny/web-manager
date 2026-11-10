"use client";

import React, { useMemo, useState } from "react";
import {
  Activity,
  BarChart3,
  CalendarCheck,
  CircleSlash,
  Compass,
  Filter,
  Gem,
  Hourglass,
  PhoneCall,
  Target,
  Trophy,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { useBoard } from "@/context/BoardContext";
import { useUI } from "@/context/UIContext";
import { PageBody, PageHeader } from "@/components/shell/PageHeader";
import { Avatar, Panel, PanelHeader, Segmented, StageBadge } from "@/components/ui/bits";
import { StatTile } from "@/components/dashboard/StatTile";
import { AnimatedNumber } from "@/components/dashboard/visuals";
import { ChannelSplit, ColumnChart, Funnel, Heatmap, SourceTable, StageBars } from "@/components/dashboard/charts";
import { computeStats } from "@/lib/board";
import { computeInsights, HEAT_WEEKS } from "@/lib/insights";
import { formatCurrency, formatCurrencyCompact, formatPercent, plural } from "@/lib/format";

type Range = "6" | "12";

export default function StatsPage() {
  const { boardData } = useBoard();
  const { openCompany } = useUI();
  const [range, setRange] = useState<Range>("6");
  const months = Number(range);

  const stats = useMemo(() => computeStats(boardData), [boardData]);
  const ins = useMemo(() => computeInsights(boardData, months), [boardData, months]);

  const wonDelta = stats.wonThisMonthValue - stats.lastMonthWonValue;
  const newDelta = stats.newThisMonth - stats.newLastMonth;
  const lastWeekContacts = ins.contactsByWeek.at(-2)?.count ?? 0;
  const contactsDelta = (ins.contactsByWeek.at(-1)?.count ?? 0) - lastWeekContacts;

  return (
    <>
      <PageHeader
        title="Statistiky"
        icon={<BarChart3 />}
        tone="pink"
        description="Jak se daří zakázkám, klientům a tvojí práci"
        actions={
          <Segmented<Range>
            value={range}
            onChange={setRange}
            options={[
              { value: "6", label: "6 měsíců" },
              { value: "12", label: "12 měsíců" },
            ]}
          />
        }
      />

      <PageBody className="space-y-4">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatTile
            index={0}
            label="Otevřená pipeline"
            icon={<Wallet />}
            tone="brand"
            value={<AnimatedNumber value={stats.openValue} format={formatCurrencyCompact} />}
            detail={`${stats.openCount} ${plural(stats.openCount, "zakázka", "zakázky", "zakázek")} v jednání`}
          />
          <StatTile
            index={1}
            label="Vyhráno tento měsíc"
            icon={<Trophy />}
            tone="green"
            value={<AnimatedNumber value={stats.wonThisMonthValue} format={formatCurrencyCompact} />}
            delta={
              wonDelta !== 0
                ? { value: wonDelta, text: `${wonDelta > 0 ? "+" : "−"}${formatCurrencyCompact(Math.abs(wonDelta))}` }
                : undefined
            }
            detail={`Minulý měsíc ${formatCurrencyCompact(stats.lastMonthWonValue)}`}
            spark={ins.wonByMonth.map((m) => m.value)}
            sparkTitle={`Vyhráno po měsících za ${months} měsíců`}
          />
          <StatTile
            index={2}
            label="Úspěšnost"
            icon={<Target />}
            tone="amber"
            value={stats.winRate === null ? "—" : <AnimatedNumber value={stats.winRate} format={formatPercent} />}
            muted={stats.winRate === null}
            detail={stats.winRate === null ? "Zatím nic uzavřeno" : `${stats.wonCount} vyhráno · ${stats.rejectedCount} odmítnuto`}
          />
          <StatTile
            index={3}
            label="Průměrná zakázka"
            icon={<Gem />}
            tone="violet"
            value={stats.avgDealValue === null ? "—" : <AnimatedNumber value={stats.avgDealValue} format={formatCurrencyCompact} />}
            muted={stats.avgDealValue === null}
            detail={`Celkem vyhráno ${formatCurrencyCompact(stats.wonValue)}`}
          />
          <StatTile
            index={4}
            label="Noví klienti"
            icon={<UserPlus />}
            tone="orange"
            value={<AnimatedNumber value={stats.newThisMonth} />}
            delta={newDelta !== 0 ? { value: newDelta, text: `${newDelta > 0 ? "+" : "−"}${Math.abs(newDelta)}` } : undefined}
            detail={`Tento měsíc · minule ${stats.newLastMonth}`}
            spark={ins.newByMonth.map((m) => m.count)}
            sparkTitle={`Noví klienti po měsících za ${months} měsíců`}
          />
          <StatTile
            index={5}
            label="Kontakty za týden"
            icon={<PhoneCall />}
            tone="pink"
            value={<AnimatedNumber value={stats.contactsThisWeek} />}
            delta={
              contactsDelta !== 0
                ? { value: contactsDelta, text: `${contactsDelta > 0 ? "+" : "−"}${Math.abs(contactsDelta)}` }
                : undefined
            }
            detail="Hovory, e-maily a schůzky"
            spark={ins.contactsByWeek.map((w) => w.count)}
            sparkTitle="Kontakty po týdnech za 12 týdnů"
          />
          <StatTile
            index={6}
            label="Doba do výhry"
            icon={<Hourglass />}
            tone="brand"
            value={
              ins.avgDaysToWin === null ? (
                "—"
              ) : (
                <AnimatedNumber value={ins.avgDaysToWin} format={(n) => `${Math.round(n)} ${plural(Math.round(n), "den", "dny", "dní")}`} />
              )
            }
            muted={ins.avgDaysToWin === null}
            detail="Průměr od založení po Hotovo"
          />
          <StatTile
            index={7}
            label="Ztraceno"
            icon={<CircleSlash />}
            tone="red"
            value={<AnimatedNumber value={ins.lostValue} format={formatCurrencyCompact} />}
            detail={`${stats.rejectedCount} ${plural(stats.rejectedCount, "odmítnutá zakázka", "odmítnuté zakázky", "odmítnutých zakázek")}`}
          />
        </div>

        <div className="grid gap-4 lg:grid-cols-5">
          <Panel className="animate-rise lg:col-span-3" style={{ ["--i" as string]: 8 }}>
            <PanelHeader
              icon={<Trophy />}
              tone="green"
              title="Vyhráno po měsících"
              description={
                <>
                  Za {months} měsíců <span className="tabular text-foreground">{formatCurrency(ins.periodWonValue)}</span> ·{" "}
                  {ins.periodWonCount} {plural(ins.periodWonCount, "zakázka", "zakázky", "zakázek")}
                </>
              }
            />
            <div className="px-5 pb-4">
              <ColumnChart
                data={ins.wonByMonth}
                height={160}
                tone="bg-stage-done"
                describe={(d) => `${formatCurrency(d.value)} · ${d.count} ${plural(d.count, "zakázka", "zakázky", "zakázek")}`}
              />
              {stats.wonWithoutDate > 0 ? (
                <p className="mt-3 text-xs text-subtle">
                  {stats.wonWithoutDate} starších zakázek nemá datum dokončení, v grafu nejsou.
                </p>
              ) : null}
            </div>
          </Panel>

          <Panel className="animate-rise lg:col-span-2" style={{ ["--i" as string]: 9 }}>
            <PanelHeader icon={<Compass />} tone="brand" title="Pipeline podle fáze" description="Hodnota zakázek v jednotlivých fázích" />
            <div className="px-5 pb-5">
              <StageBars data={stats.byStage} />
            </div>
          </Panel>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <Panel className="animate-rise" style={{ ["--i" as string]: 10 }}>
            <PanelHeader
              icon={<Filter />}
              tone="violet"
              title="Konverze mezi fázemi"
              description="Kolik klientů se dostalo aspoň do dané fáze (včetně odmítnutých)"
            />
            <div className="px-5 pb-5">
              <Funnel data={ins.funnel} />
            </div>
          </Panel>

          <Panel className="animate-rise" style={{ ["--i" as string]: 11 }}>
            <PanelHeader icon={<Users />} tone="orange" title="Odkud chodí klienti" description="Počet klientů a úspěšnost podle zdroje" />
            <div className="px-5 pb-5">
              {ins.sources.length === 0 ? (
                <p className="text-sm text-muted-foreground">Zatím žádná data.</p>
              ) : (
                <SourceTable data={ins.sources} />
              )}
            </div>
          </Panel>
        </div>

        <div className="grid gap-4 lg:grid-cols-5">
          <Panel className="animate-rise lg:col-span-3" style={{ ["--i" as string]: 12 }}>
            <PanelHeader
              icon={<Activity />}
              tone="brand"
              title="Aktivita"
              description={`Kontakty, úkoly a změny fází za posledních ${HEAT_WEEKS} týdnů · aktivní ${ins.activeDays} ${plural(ins.activeDays, "den", "dny", "dní")}`}
            />
            <div className="px-5 pb-5">
              <Heatmap cells={ins.heat} weeks={HEAT_WEEKS} />
            </div>
          </Panel>

          <Panel className="animate-rise lg:col-span-2" style={{ ["--i" as string]: 13 }}>
            <PanelHeader
              icon={<PhoneCall />}
              tone="pink"
              title="Kontakty podle kanálu"
              description={`${ins.periodContacts} ${plural(ins.periodContacts, "kontakt", "kontakty", "kontaktů")} za ${months} měsíců`}
            />
            <div className="px-5 pb-5">
              <ChannelSplit data={ins.channels} total={ins.periodContacts} />
            </div>
          </Panel>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          <Panel className="animate-rise" style={{ ["--i" as string]: 14 }}>
            <PanelHeader
              icon={<UserPlus />}
              tone="orange"
              title="Noví klienti"
              description={`${ins.periodNew} za ${months} měsíců`}
            />
            <div className="px-5 pb-4">
              <ColumnChart
                data={ins.newByMonth}
                tone="bg-hue-2"
                labelEvery={months > 6 ? 2 : 1}
                describe={(d) => `${d.count} ${plural(d.count, "nový klient", "noví klienti", "nových klientů")}`}
              />
            </div>
          </Panel>

          <Panel className="animate-rise" style={{ ["--i" as string]: 15 }}>
            <PanelHeader
              icon={<CalendarCheck />}
              tone="green"
              title="Splněné úkoly"
              description={
                ins.onTimeRate === null
                  ? `Po týdnech · celkem ${ins.completedTotal}`
                  : `Po týdnech · ${formatPercent(ins.onTimeRate)} včas`
              }
            />
            <div className="px-5 pb-4">
              <ColumnChart
                data={ins.tasksByWeek}
                tone="bg-hue-3"
                labelEvery={3}
                describe={(d) => `${d.count} ${plural(d.count, "splněný úkol", "splněné úkoly", "splněných úkolů")}`}
              />
            </div>
          </Panel>

          <Panel className="animate-rise flex flex-col" style={{ ["--i" as string]: 16 }}>
            <PanelHeader icon={<BarChart3 />} tone="violet" title="Největší zakázky" description="Aktivní klienti podle ceny" />
            {ins.topDeals.length === 0 ? (
              <p className="px-5 pb-5 text-sm text-muted-foreground">Zatím žádné zakázky s cenou.</p>
            ) : (
              <ol className="divide-y divide-border border-t border-border">
                {ins.topDeals.map((c, i) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => openCompany(c.id)}
                      className="flex w-full items-center gap-3 px-5 py-2.5 text-left transition-colors hover:bg-accent/60"
                    >
                      <span className="tabular w-3 text-xs text-subtle">{i + 1}</span>
                      <Avatar name={c.name} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm">{c.name}</span>
                        <StageBadge company={c} className="mt-0.5 h-5 px-2 text-[11px]" />
                      </span>
                      <span className="tabular text-sm font-semibold">{formatCurrencyCompact(c.revenue)}</span>
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </div>
      </PageBody>
    </>
  );
}
