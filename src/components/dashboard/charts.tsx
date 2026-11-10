"use client";

import React, { useState } from "react";
import { format } from "date-fns";
import { cs } from "date-fns/locale";
import { ArrowDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { StageDot } from "@/components/ui/bits";
import { capitalizeFirst, formatCurrency, formatCurrencyCompact, formatPercent, plural } from "@/lib/format";
import { getStage, STAGES, type StageId } from "@/lib/meta";
import type { StageStat } from "@/lib/board";
import type { HeatCell, Insights, SeriesPoint } from "@/lib/insights";

/**
 * Barva fáze je identita (stejná jako tečky na tabuli), text zůstává neutrální.
 * Hodnoty jsou vypsané přímo u řádku, takže graf nepotřebuje osu ani legendu.
 */
export function StageBars({ data }: { data: StageStat[] }) {
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <div className="space-y-3.5">
      {data.map((row, i) => {
        const stage = getStage(row.id);
        const pct = row.value > 0 ? Math.max((row.value / max) * 100, 1.5) : 0;
        return (
          <div key={row.id} title={`${stage.label}: ${row.count} · ${formatCurrency(row.value)}`}>
            <div className="mb-1.5 flex items-baseline gap-2 text-sm">
              <StageDot stage={row.id} />
              <span>{stage.label}</span>
              <span className="tabular text-xs text-subtle">{row.count}</span>
              <span className="tabular ml-auto font-medium">{formatCurrency(row.value)}</span>
            </div>
            <div className="h-2 rounded-r-[4px] bg-chart-muted">
              <div
                className={cn("animate-grow-x h-2 rounded-r-[4px] transition-[width] duration-500", stage.bar)}
                style={{ width: `${pct}%`, ["--i" as string]: i }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Sloupcový graf jedné řady (měsíce, týdny). Poslední sloupec = aktuální období. */
export function ColumnChart({
  data,
  describe,
  height = 140,
  tone = "bg-chart",
  labelEvery = 1,
}: {
  data: SeriesPoint[];
  describe: (d: SeriesPoint) => string;
  height?: number;
  /** Tailwind třída barvy sloupců. */
  tone?: string;
  /** Zobrazit jen každý n-tý popisek osy (u hustých řad). */
  labelEvery?: number;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(...data.map((d) => d.value), 1);

  return (
    <div>
      <div className="relative" style={{ height: height + 24 }}>
        {[0.5, 1].map((f) => (
          <div key={f} className="absolute inset-x-0 border-t border-border" style={{ bottom: 24 + height * f }} />
        ))}
        <div className="absolute inset-x-0 border-t border-border-strong" style={{ bottom: 24 }} />

        <div className="absolute inset-x-0 top-0 flex items-end gap-0.5" style={{ height, bottom: 24 }}>
          {data.map((d, i) => {
            const h = d.value > 0 ? Math.max((d.value / max) * height, 3) : 0;
            const current = i === data.length - 1;
            return (
              <div
                key={d.key}
                className="relative flex h-full flex-1 items-end justify-center outline-none"
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                tabIndex={0}
                aria-label={`${d.title}: ${describe(d)}`}
              >
                <div
                  className={cn(
                    "animate-grow-y w-full max-w-7 rounded-t-[4px] transition-[height,opacity] duration-500",
                    tone,
                    !current && "opacity-75",
                    hover !== null && hover !== i && "opacity-40"
                  )}
                  style={{ height: h, ["--i" as string]: i }}
                />
                {hover === i ? (
                  <div
                    className={cn(
                      "pointer-events-none absolute z-10 rounded-lg border border-border bg-popover px-2.5 py-1.5 text-xs whitespace-nowrap shadow-pop",
                      i < 2 ? "left-0" : i > data.length - 3 ? "right-0" : "left-1/2 -translate-x-1/2"
                    )}
                    style={{ bottom: h + 6 }}
                  >
                    <p className="font-medium">{d.title}</p>
                    <p className="tabular text-muted-foreground">{describe(d)}</p>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>

        <div className="absolute inset-x-0 bottom-0 flex h-6 items-end gap-0.5">
          {data.map((d, i) => (
            <span
              key={d.key}
              className={cn(
                "flex-1 text-center text-[11px] whitespace-nowrap",
                i === data.length - 1 ? "font-medium text-foreground" : "text-muted-foreground"
              )}
            >
              {(data.length - 1 - i) % labelEvery === 0 ? d.label : ""}
            </span>
          ))}
        </div>
      </div>

      <table className="sr-only">
        <tbody>
          {data.map((d) => (
            <tr key={d.key}>
              <th>{d.title}</th>
              <td>{describe(d)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function RankedBars({
  data,
  format: fmt = "count",
  limit = 6,
}: {
  data: { label: string; count: number; value: number }[];
  format?: "count" | "value";
  limit?: number;
}) {
  const shown = data.slice(0, limit);
  const rest = data.slice(limit);
  const rows =
    rest.length > 0
      ? [
          ...shown,
          {
            label: "Ostatní",
            count: rest.reduce((s, r) => s + r.count, 0),
            value: rest.reduce((s, r) => s + r.value, 0),
          },
        ]
      : shown;
  const metric = (r: { count: number; value: number }) => (fmt === "count" ? r.count : r.value);
  const max = Math.max(...rows.map(metric), 1);

  return (
    <div className="space-y-2.5">
      {rows.map((row, i) => (
        <div
          key={row.label}
          className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 text-sm"
          title={`${row.label}: ${row.count} · ${formatCurrency(row.value)}`}
        >
          <span className={cn("truncate", row.label === "Neuvedeno" && "text-muted-foreground")}>{row.label}</span>
          <div className="h-2 rounded-r-[4px] bg-chart-muted">
            <div
              className="animate-grow-x h-2 rounded-r-[4px] bg-chart"
              style={{ width: `${Math.max((metric(row) / max) * 100, 2)}%`, ["--i" as string]: i }}
            />
          </div>
          <span className="tabular w-16 text-right text-xs text-muted-foreground">
            {fmt === "count" ? row.count : formatCurrencyCompact(row.value)}
          </span>
        </div>
      ))}
    </div>
  );
}

/** Kolik klientů se dostalo aspoň do dané fáze a kolik jich pokračovalo dál. */
export function Funnel({ data }: { data: Insights["funnel"] }) {
  const top = Math.max(data[0]?.reached ?? 0, 1);
  return (
    <div>
      {data.map((row, i) => {
        const stage = getStage(row.id);
        const prev = i > 0 ? data[i - 1].reached : null;
        const rate = prev ? row.reached / prev : null;
        return (
          <React.Fragment key={row.id}>
            {i > 0 ? (
              <div className="flex items-center gap-1.5 py-1 pl-[7.5rem] text-[11px] text-muted-foreground">
                <ArrowDown className="size-3" />
                {rate === null ? "—" : `${formatPercent(rate)} pokračuje`}
              </div>
            ) : null}
            <div className="grid grid-cols-[7rem_1fr_2.5rem] items-center gap-2 text-sm" title={`${stage.label}: ${row.reached}`}>
              <span className="flex items-center gap-2 truncate">
                <StageDot stage={row.id} />
                {stage.label}
              </span>
              <div className="h-6 rounded-r-[6px] bg-chart-muted">
                <div
                  className={cn("animate-grow-x h-6 rounded-r-[6px]", stage.bar)}
                  style={{ width: `${row.reached > 0 ? Math.max((row.reached / top) * 100, 3) : 0}%`, ["--i" as string]: i }}
                />
              </div>
              <span className="tabular text-right font-medium">{row.reached}</span>
            </div>
          </React.Fragment>
        );
      })}
    </div>
  );
}

const HEAT_LEVELS = ["bg-chart-muted", "bg-chart/25", "bg-chart/45", "bg-chart/70", "bg-chart"];

function heatLevel(count: number, max: number): number {
  if (count <= 0) return 0;
  const r = count / Math.max(max, 1);
  if (r <= 0.25) return 1;
  if (r <= 0.5) return 2;
  if (r <= 0.75) return 3;
  return 4;
}

const WEEKDAYS = ["Po", "", "St", "", "Pá", "", ""];

/** Kalendářní heatmapa: sloupec = týden, řádek = den v týdnu. Jeden odstín, světlý -> tmavý. */
export function Heatmap({ cells, weeks }: { cells: HeatCell[]; weeks: number }) {
  const [hover, setHover] = useState<HeatCell | null>(null);
  const max = Math.max(...cells.map((c) => c.count), 1);

  // popisky měsíců nad prvním týdnem, ve kterém měsíc začíná
  const monthLabels: { col: number; label: string }[] = [];
  for (let w = 0; w < weeks; w++) {
    const first = cells[w * 7]?.date;
    if (!first) continue;
    const prev = w > 0 ? cells[(w - 1) * 7]?.date : null;
    if (!prev || prev.getMonth() !== first.getMonth()) {
      monthLabels.push({ col: w, label: format(first, "LLL", { locale: cs }).replace(".", "") });
    }
  }

  // popisky dnů i buňky sdílí jednu mřížku, takže buňky zůstanou čtvercové a zarovnané
  const columns = `1.25rem repeat(${weeks}, minmax(0, 1fr))`;

  return (
    <div>
      <div className="grid gap-x-[3px] pb-1 text-[11px] text-muted-foreground" style={{ gridTemplateColumns: columns }}>
        {monthLabels.map((m) => (
          <span key={m.col} className="row-start-1 whitespace-nowrap" style={{ gridColumnStart: m.col + 2 }}>
            {m.label}
          </span>
        ))}
      </div>

      <div>
        <div
          className="grid grid-flow-col gap-[3px]"
          style={{ gridTemplateColumns: columns, gridTemplateRows: "repeat(7, auto)" }}
          onMouseLeave={() => setHover(null)}
        >
          {WEEKDAYS.map((d, i) => (
            <span key={`d${i}`} className="flex items-center text-[10px] leading-none text-subtle">
              {d}
            </span>
          ))}
          {cells.map((cell, i) => (
            <span
              key={cell.key}
              onMouseEnter={() => setHover(cell)}
              className={cn(
                "animate-fade aspect-square rounded-[3px] transition-transform hover:scale-125",
                cell.future ? "bg-transparent" : HEAT_LEVELS[heatLevel(cell.count, max)],
                hover?.key === cell.key && "ring-2 ring-foreground/40"
              )}
              style={{ ["--i" as string]: Math.floor(i / 7) }}
              aria-hidden
            />
          ))}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="tabular min-h-4">
          {hover
            ? `${capitalizeFirst(format(hover.date, "EEEE d. M.", { locale: cs }))}: ${hover.count} ${plural(hover.count, "záznam", "záznamy", "záznamů")}`
            : "Najeď na den pro detail"}
        </span>
        <span className="inline-flex items-center gap-1">
          Méně
          {HEAT_LEVELS.map((c) => (
            <span key={c} className={cn("size-2.5 rounded-[3px]", c)} />
          ))}
          Více
        </span>
      </div>
    </div>
  );
}

/* Kanály kontaktu mají pevné pořadí odstínů (identita, ne pořadí podle velikosti). */
const CHANNEL_TONES: Record<string, string> = {
  phone: "bg-hue-1",
  email: "bg-hue-2",
  meeting: "bg-hue-3",
  message: "bg-hue-4",
  other: "bg-stage-lead",
};

export function ChannelSplit({ data, total }: { data: Insights["channels"]; total: number }) {
  if (total === 0) {
    return <p className="text-sm text-muted-foreground">Za toto období zatím žádný zaznamenaný kontakt.</p>;
  }
  const rows = data.filter((d) => d.count > 0 || d.id !== "other");
  return (
    <div>
      <div className="flex h-3 gap-0.5 overflow-hidden rounded-[4px]">
        {data
          .filter((d) => d.count > 0)
          .map((d, i) => (
            <div
              key={d.id}
              className={cn("animate-grow-x h-full", CHANNEL_TONES[d.id])}
              style={{ flexGrow: d.count, ["--i" as string]: i }}
              title={`${d.label}: ${d.count}`}
            />
          ))}
      </div>
      <ul className="mt-4 space-y-2">
        {rows.map((d) => (
          <li key={d.id} className="flex items-center gap-2.5 text-sm">
            <span className={cn("size-2.5 rounded-[3px]", CHANNEL_TONES[d.id])} aria-hidden />
            <span className={cn(d.count === 0 && "text-muted-foreground")}>{d.label}</span>
            <span className="tabular ml-auto font-medium">{d.count}</span>
            <span className="tabular w-10 text-right text-xs text-muted-foreground">{formatPercent(d.count / total)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Zdroje klientů: kolik jich přišlo a jak často se z nich stala zakázka. */
export function SourceTable({ data }: { data: Insights["sources"] }) {
  const max = Math.max(...data.map((d) => d.count), 1);
  return (
    <div className="text-sm">
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_2.5rem_3.5rem] gap-3 pb-2 text-[11px] font-medium text-subtle uppercase">
        <span>Zdroj</span>
        <span>Klienti</span>
        <span className="text-right">Počet</span>
        <span className="text-right">Úspěch</span>
      </div>
      <div className="space-y-2.5">
        {data.slice(0, 7).map((row, i) => (
          <div
            key={row.label}
            className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_2.5rem_3.5rem] items-center gap-3"
            title={`${row.label}: ${row.count} klientů, ${row.won} vyhraných (${formatCurrency(row.wonValue)}), ${row.rejected} odmítnutých`}
          >
            <span className={cn("truncate", row.label === "Neuvedeno" && "text-muted-foreground")}>{row.label}</span>
            <div className="h-2 rounded-r-[4px] bg-chart-muted">
              <div
                className="animate-grow-x h-2 rounded-r-[4px] bg-chart"
                style={{ width: `${Math.max((row.count / max) * 100, 3)}%`, ["--i" as string]: i }}
              />
            </div>
            <span className="tabular text-right">{row.count}</span>
            <span className={cn("tabular text-right text-xs", row.winRate === null ? "text-subtle" : "font-medium")}>
              {row.winRate === null ? "—" : formatPercent(row.winRate)}
            </span>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-subtle">Úspěch = vyhrané ze všech uzavřených (vyhrané + odmítnuté).</p>
    </div>
  );
}

/** Rozložení aktivních klientů do fází - jeden barevný pruh + popisky. */
export function StageStrip({ data }: { data: StageStat[] }) {
  const total = data.reduce((s, d) => s + d.count, 0);
  return (
    <div>
      <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-chart-muted">
        {total > 0
          ? data
              .filter((d) => d.count > 0)
              .map((d, i) => (
                <div
                  key={d.id}
                  className={cn("animate-grow-x h-full", getStage(d.id).bar)}
                  style={{ flexGrow: d.count, ["--i" as string]: i }}
                  title={`${getStage(d.id).label}: ${d.count}`}
                />
              ))
          : null}
      </div>
      <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
        {STAGES.map((s) => {
          const row = data.find((d) => d.id === (s.id as StageId));
          return (
            <span key={s.id} className="inline-flex items-center gap-1.5 text-muted-foreground">
              <StageDot stage={s.id} />
              {s.label}
              <span className="tabular font-semibold text-foreground">{row?.count ?? 0}</span>
            </span>
          );
        })}
      </div>
    </div>
  );
}
