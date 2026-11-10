import * as React from "react";
import { cn } from "@/lib/utils";
import { getPriority, getStage, REJECTED_META } from "@/lib/meta";
import { initials } from "@/lib/format";
import type { Company } from "@/types";

export function StageDot({ stage, rejected, className }: { stage: string; rejected?: boolean; className?: string }) {
  const dot = rejected ? REJECTED_META.dot : getStage(stage).dot;
  return <span aria-hidden className={cn("inline-block size-2 shrink-0 rounded-full", dot, className)} />;
}

/** Štítek fáze: tečka + jemné podbarvení v barvě fáze, text zůstává neutrální. */
export function StageBadge({ company, className }: { company: Pick<Company, "status" | "isRejected">; className?: string }) {
  const meta = company.isRejected ? REJECTED_META : getStage(company.status);
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium whitespace-nowrap text-foreground",
        meta.soft,
        className
      )}
    >
      <StageDot stage={company.status} rejected={company.isRejected} />
      {meta.label}
    </span>
  );
}

/** Priorita jako tři sloupečky (jako signál), ne jako křiklavý štítek. */
export function PriorityIcon({ priority, className, withLabel }: { priority: string; className?: string; withLabel?: boolean }) {
  const meta = getPriority(priority);
  const color = meta.level === 3 ? "bg-danger" : meta.level === 2 ? "bg-warning" : "bg-subtle";
  return (
    <span className={cn("inline-flex items-center gap-1.5", className)} title={`Priorita: ${meta.label}`}>
      <span aria-hidden className="inline-flex h-3 items-end gap-[2px]">
        {[1, 2, 3].map((bar) => (
          <span
            key={bar}
            className={cn(
              "w-[3px] rounded-[1px]",
              bar === 1 ? "h-[5px]" : bar === 2 ? "h-[8px]" : "h-[11px]",
              bar <= meta.level ? color : "bg-border-strong"
            )}
          />
        ))}
      </span>
      {withLabel ? <span className="text-xs text-muted-foreground">{meta.label}</span> : <span className="sr-only">{meta.label}</span>}
    </span>
  );
}

const AVATAR_TONES = [
  "bg-hue-1/14 text-hue-1",
  "bg-hue-2/14 text-hue-2",
  "bg-hue-3/14 text-hue-3",
  "bg-hue-4/16 text-hue-4",
  "bg-hue-5/16 text-hue-5",
  "bg-hue-6/14 text-hue-6",
  "bg-hue-7/14 text-hue-7",
  "bg-hue-8/14 text-hue-8",
];

function hashName(name: string): number {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return Math.abs(h);
}

/** Iniciály v barvě odvozené od jména - stejný klient má všude stejnou barvu. */
export function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex size-7 shrink-0 items-center justify-center rounded-lg text-[11px] font-semibold",
        AVATAR_TONES[hashName(name) % AVATAR_TONES.length],
        className
      )}
    >
      {initials(name)}
    </span>
  );
}

export function Kbd({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        "inline-flex h-5 min-w-5 items-center justify-center rounded border border-border bg-card px-1 font-sans text-[11px] font-medium text-muted-foreground shadow-card",
        className
      )}
    >
      {children}
    </kbd>
  );
}

export function Panel({ className, ...props }: React.ComponentProps<"section">) {
  return <section className={cn("rounded-xl border border-border bg-card shadow-card", className)} {...props} />;
}

export function PanelHeader({
  title,
  description,
  action,
  icon,
  tone = "neutral",
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  icon?: React.ReactNode;
  tone?: ChipTone;
  className?: string;
}) {
  return (
    <div className={cn("flex items-start justify-between gap-4 px-5 pt-4 pb-3", className)}>
      <div className="flex min-w-0 items-start gap-2.5">
        {icon ? <IconChip tone={tone}>{icon}</IconChip> : null}
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">{title}</h2>
          {description ? <p className="mt-0.5 text-xs text-muted-foreground">{description}</p> : null}
        </div>
      </div>
      {action}
    </div>
  );
}

const CHIP_TONES = {
  brand: "bg-brand/12 text-brand",
  green: "bg-hue-3/14 text-hue-3",
  amber: "bg-hue-4/16 text-hue-4",
  violet: "bg-hue-7/14 text-hue-7",
  red: "bg-hue-8/14 text-hue-8",
  orange: "bg-hue-2/14 text-hue-2",
  pink: "bg-hue-5/16 text-hue-5",
  neutral: "bg-muted text-muted-foreground",
} as const;

export type ChipTone = keyof typeof CHIP_TONES;

/** Malá barevná ikona v rámečku - dodává panelům a dlaždicím charakter. */
export function IconChip({ children, tone = "neutral", className }: { children: React.ReactNode; tone?: ChipTone; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex size-7 shrink-0 items-center justify-center rounded-lg [&_svg]:size-4",
        CHIP_TONES[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center px-6 py-12 text-center", className)}>
      {icon ? (
        <div className="mb-3 flex size-11 items-center justify-center rounded-xl bg-muted text-muted-foreground [&_svg]:size-5">{icon}</div>
      ) : null}
      <p className="text-sm font-medium">{title}</p>
      {description ? <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

/** Segmentový přepínač (filtry, režimy). */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className,
  size = "default",
}: {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: React.ReactNode; count?: number }[];
  className?: string;
  size?: "sm" | "default";
}) {
  return (
    <div role="tablist" className={cn("inline-flex items-center gap-0.5 rounded-lg bg-muted p-0.5", className)}>
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md font-medium whitespace-nowrap transition-colors [&_svg]:size-3.5",
              size === "sm" ? "h-6 px-2 text-xs" : "h-7 px-2.5 text-sm",
              active ? "bg-card text-foreground shadow-card" : "text-muted-foreground hover:text-foreground"
            )}
          >
            {opt.label}
            {opt.count !== undefined ? (
              <span className={cn("tabular text-xs", active ? "text-muted-foreground" : "text-subtle")}>{opt.count}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
