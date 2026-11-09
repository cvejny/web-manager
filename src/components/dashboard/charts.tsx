"use client";

import React, { useState } from "react";
import { cn } from "@/lib/utils";
import { StageDot } from "@/components/ui/bits";
import { formatCurrency, formatCurrencyCompact } from "@/lib/format";
import { getStage } from "@/lib/meta";
import type { MonthStat, StageStat } from "@/lib/board";

/**
 * Jedna série = jeden odstín (--chart). Hodnoty jsou vypsané přímo u řádku,
 * takže graf nepotřebuje legendu ani osu.
 */
export function StageBars({ data }: { data: StageStat[] }) {
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <div className="space-y-3.5">
      {data.map((row) => {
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
              <div className="h-2 rounded-r-[4px] bg-chart transition-[width] duration-500" style={{ width: `${pct}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function MonthlyColumns({ data }: { data: MonthStat[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(...data.map((d) => d.value), 1);
  const PLOT = 140;

  return (
    <div>
      <div className="relative" style={{ height: PLOT + 24 }}>
        {/* vodorovná vodítka - jemná, plná */}
        {[0.5, 1].map((f) => (
          <div key={f} className="absolute inset-x-0 border-t border-border" style={{ bottom: 24 + PLOT * f }} />
        ))}
        <div className="absolute inset-x-0 border-t border-border-strong" style={{ bottom: 24 }} />

        <div className="absolute inset-x-0 top-0 flex items-end" style={{ height: PLOT, bottom: 24 }}>
          {data.map((d, i) => {
            const h = d.value > 0 ? Math.max((d.value / max) * PLOT, 3) : 0;
            const current = i === data.length - 1;
            return (
              <div
                key={d.key}
                className="relative flex h-full flex-1 items-end justify-center"
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                tabIndex={0}
                aria-label={`${d.label}: ${formatCurrency(d.value)}, ${d.count} zakázek`}
              >
                <div
                  className={cn(
                    "w-full max-w-6 rounded-t-[4px] transition-[height,opacity] duration-500",
                    current ? "bg-chart" : "bg-chart/70",
                    hover !== null && hover !== i && "opacity-50"
                  )}
                  style={{ height: h }}
                />
                {hover === i ? (
                  <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 -translate-x-1/2 rounded-md border border-border bg-popover px-2.5 py-1.5 text-xs whitespace-nowrap shadow-pop">
                    <p className="font-medium capitalize">{d.label}</p>
                    <p className="tabular text-muted-foreground">
                      {formatCurrency(d.value)} · {d.count} {d.count === 1 ? "zakázka" : d.count < 5 && d.count > 0 ? "zakázky" : "zakázek"}
                    </p>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>

        <div className="absolute inset-x-0 bottom-0 flex h-6 items-end">
          {data.map((d, i) => (
            <span
              key={d.key}
              className={cn("flex-1 text-center text-xs capitalize", i === data.length - 1 ? "font-medium text-foreground" : "text-muted-foreground")}
            >
              {d.label}
            </span>
          ))}
        </div>
      </div>

      {/* Tabulka pro čtečky obrazovky */}
      <table className="sr-only">
        <caption>Vyhrané zakázky po měsících</caption>
        <tbody>
          {data.map((d) => (
            <tr key={d.key}>
              <th>{d.label}</th>
              <td>{formatCurrency(d.value)}</td>
              <td>{d.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function RankedBars({
  data,
  format = "count",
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
  const metric = (r: { count: number; value: number }) => (format === "count" ? r.count : r.value);
  const max = Math.max(...rows.map(metric), 1);

  return (
    <div className="space-y-2.5">
      {rows.map((row) => (
        <div key={row.label} className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 text-sm" title={`${row.label}: ${row.count} · ${formatCurrency(row.value)}`}>
          <span className={cn("truncate", row.label === "Neuvedeno" && "text-muted-foreground")}>{row.label}</span>
          <div className="h-2 rounded-r-[4px] bg-chart-muted">
            <div className="h-2 rounded-r-[4px] bg-chart" style={{ width: `${Math.max((metric(row) / max) * 100, 2)}%` }} />
          </div>
          <span className="tabular w-16 text-right text-xs text-muted-foreground">
            {format === "count" ? row.count : formatCurrencyCompact(row.value)}
          </span>
        </div>
      ))}
    </div>
  );
}
