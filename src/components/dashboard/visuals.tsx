"use client";

import React, { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

function reducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

/** Plynule "dopočítá" číslo k cílové hodnotě (při načtení i při změně). */
export function useCountUp(target: number, duration = 900): number {
  const [value, setValue] = useState(0);
  const current = useRef(0);

  useEffect(() => {
    const from = current.current;
    if (from === target) return;
    const length = reducedMotion() ? 0 : duration;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = length === 0 ? 1 : Math.min(1, (now - start) / length);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = t === 1 ? target : from + (target - from) * eased;
      current.current = next;
      setValue(next);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);

  return value;
}

export function AnimatedNumber({
  value,
  format = (n) => String(Math.round(n)),
  className,
}: {
  value: number;
  format?: (n: number) => string;
  className?: string;
}) {
  const shown = useCountUp(value);
  return <span className={cn("tabular", className)}>{format(shown)}</span>;
}

/** Kruhový ukazatel postupu (0–1), při načtení se "dotočí". */
export function ProgressRing({
  value,
  size = 44,
  stroke = 4,
  className,
  label,
}: {
  value: number;
  size?: number;
  stroke?: number;
  className?: string;
  label?: React.ReactNode;
}) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(value));
    return () => cancelAnimationFrame(id);
  }, [value]);

  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const complete = value >= 1;

  return (
    <div className={cn("relative shrink-0", className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-muted" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.min(1, Math.max(0, shown)))}
          className={cn(
            "transition-[stroke-dashoffset] duration-1000 ease-out",
            complete ? "stroke-stage-done" : "stroke-stage-progress"
          )}
        />
      </svg>
      <span className="tabular absolute inset-0 flex items-center justify-center text-[11px] font-semibold">
        {label ?? `${Math.round(value * 100)}%`}
      </span>
    </div>
  );
}

/** Drobná křivka trendu bez os - doplněk k číslu, ne samostatný graf. */
export function Sparkline({ data, className, title }: { data: number[]; className?: string; title?: string }) {
  if (data.length < 2) return null;
  const W = 100;
  const H = 32;
  const max = Math.max(...data, 1);
  const pts = data.map((v, i) => [(i / (data.length - 1)) * W, H - 3 - (v / max) * (H - 8)] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
  const area = `${line} L${W},${H} L0,${H} Z`;
  const last = pts[pts.length - 1];

  return (
    <div className={cn("relative h-8 text-chart", className)} title={title}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="animate-reveal absolute inset-0 size-full overflow-visible" aria-hidden>
        <defs>
          <linearGradient id="spark-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="currentColor" stopOpacity={0.22} />
            <stop offset="100%" stopColor="currentColor" stopOpacity={0} />
          </linearGradient>
        </defs>
        <path d={area} fill="url(#spark-fill)" />
        <path d={line} fill="none" stroke="currentColor" strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
      </svg>
      <span
        aria-hidden
        className="animate-fade absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-chart ring-2 ring-card [--i:60]"
        style={{ left: `${last[0]}%`, top: `${(last[1] / H) * 100}%` }}
      />
    </div>
  );
}
