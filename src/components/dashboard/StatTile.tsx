import * as React from "react";
import { cn } from "@/lib/utils";
import { IconChip, Panel, type ChipTone } from "@/components/ui/bits";
import { Sparkline } from "@/components/dashboard/visuals";

export function StatTile({
  label,
  value,
  detail,
  icon,
  tone = "neutral",
  muted,
  delta,
  spark,
  sparkTitle,
  index = 0,
  className,
}: {
  label: string;
  value: React.ReactNode;
  detail?: React.ReactNode;
  icon?: React.ReactNode;
  tone?: ChipTone;
  muted?: boolean;
  /** Kladné číslo = zlepšení. `text` je to, co se zobrazí (např. "+3"). */
  delta?: { value: number; text: string };
  /** Krátká řada pro křivku trendu. */
  spark?: number[];
  sparkTitle?: string;
  /** Pořadí pro postupnou vstupní animaci. */
  index?: number;
  className?: string;
}) {
  return (
    <Panel
      className={cn(
        "animate-rise group flex flex-col px-4 py-4 sm:px-5 transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-lift",
        className
      )}
      style={{ ["--i" as string]: index }}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        {icon ? (
          <IconChip tone={tone} className="transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6">
            {icon}
          </IconChip>
        ) : null}
      </div>
      <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <p className={cn("text-xl font-semibold tracking-tight whitespace-nowrap sm:text-2xl", muted && "text-subtle")}>{value}</p>
        {delta && delta.value !== 0 ? (
          <span
            className={cn(
              "rounded-full px-1.5 py-0.5 text-[11px] font-semibold",
              delta.value > 0 ? "bg-success/12 text-success" : "bg-danger/12 text-danger"
            )}
          >
            {delta.text}
          </span>
        ) : null}
      </div>
      {detail ? <p className="mt-1 text-xs text-muted-foreground">{detail}</p> : null}
      {spark && spark.some((v) => v > 0) ? <Sparkline data={spark} title={sparkTitle} className="mt-3" /> : null}
    </Panel>
  );
}
