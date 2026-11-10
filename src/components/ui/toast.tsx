"use client";

import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import { CircleCheck, Info, PartyPopper, X } from "lucide-react";
import { cn } from "@/lib/utils";

type Tone = "default" | "success" | "celebrate";

export interface ToastInput {
  title: string;
  description?: string;
  tone?: Tone;
  action?: { label: string; onClick: () => void };
  /** ms; výchozí 4 s, s akcí 7 s */
  duration?: number;
}

interface ToastItem extends ToastInput {
  id: number;
}

interface Particle {
  id: number;
  left: number;
  size: number;
  color: string;
  dx: number;
  dy: number;
  rot: number;
  duration: number;
  delay: number;
  round: boolean;
}

interface ToastContextType {
  toast: (input: ToastInput) => void;
  celebrate: () => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

const CONFETTI_COLORS = ["var(--hue-1)", "var(--hue-2)", "var(--hue-3)", "var(--hue-4)", "var(--hue-5)", "var(--hue-7)"];

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [particles, setParticles] = useState<Particle[]>([]);
  const nextId = useRef(1);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: number) => {
    setToasts((list) => list.filter((t) => t.id !== id));
    const timer = timers.current.get(id);
    if (timer) clearTimeout(timer);
    timers.current.delete(id);
  }, []);

  const toast = useCallback(
    (input: ToastInput) => {
      const id = nextId.current++;
      setToasts((list) => [...list.slice(-3), { ...input, id }]);
      const duration = input.duration ?? (input.action ? 7000 : 4000);
      timers.current.set(id, setTimeout(() => dismiss(id), duration));
    },
    [dismiss]
  );

  const celebrate = useCallback(() => {
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const base = nextId.current * 100;
    const burst: Particle[] = Array.from({ length: 70 }, (_, i) => ({
      id: base + i,
      left: 25 + Math.random() * 50,
      size: 5 + Math.random() * 5,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      dx: (Math.random() - 0.5) * 520,
      dy: 280 + Math.random() * 420,
      rot: (Math.random() - 0.5) * 1080,
      duration: 1100 + Math.random() * 900,
      delay: Math.random() * 160,
      round: Math.random() > 0.6,
    }));
    nextId.current++;
    setParticles(burst);
    setTimeout(() => setParticles((current) => (current[0]?.id === base ? [] : current)), 2400);
  }, []);

  const value = useMemo(() => ({ toast, celebrate }), [toast, celebrate]);

  return (
    <ToastContext.Provider value={value}>
      {children}

      {particles.length > 0 ? (
        <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-[70] h-0">
          {particles.map((p) => (
            <span
              key={p.id}
              className={cn("animate-confetti absolute top-[-12px] block", p.round ? "rounded-full" : "rounded-[2px]")}
              style={
                {
                  left: `${p.left}%`,
                  width: p.size,
                  height: p.round ? p.size : p.size * 0.45,
                  background: p.color,
                  animationDelay: `${p.delay}ms`,
                  "--confetti-x": `${p.dx}px`,
                  "--confetti-y": `${p.dy}px`,
                  "--confetti-r": `${p.rot}deg`,
                  "--confetti-duration": `${p.duration}ms`,
                } as React.CSSProperties
              }
            />
          ))}
        </div>
      ) : null}

      <div
        role="region"
        aria-label="Oznámení"
        className="pointer-events-none fixed inset-x-3 bottom-3 z-[60] flex flex-col items-center gap-2 sm:inset-x-auto sm:right-4 sm:bottom-4 sm:items-end"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border border-border bg-popover px-3.5 py-3 text-sm shadow-pop duration-200 animate-in fade-in-0 slide-in-from-bottom-3"
          >
            <span
              className={cn(
                "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full [&_svg]:size-3.5",
                t.tone === "celebrate"
                  ? "bg-hue-4/18 text-hue-4"
                  : t.tone === "success"
                  ? "bg-success/15 text-success"
                  : "bg-brand/12 text-brand"
              )}
            >
              {t.tone === "celebrate" ? <PartyPopper /> : t.tone === "success" ? <CircleCheck /> : <Info />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-medium">{t.title}</p>
              {t.description ? <p className="mt-0.5 text-xs text-muted-foreground">{t.description}</p> : null}
            </div>
            {t.action ? (
              <button
                type="button"
                onClick={() => {
                  t.action?.onClick();
                  dismiss(t.id);
                }}
                className="shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold text-brand hover:bg-brand/10"
              >
                {t.action.label}
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              aria-label="Zavřít"
              className="-mr-1 shrink-0 rounded p-0.5 text-subtle hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within ToastProvider");
  return ctx;
}
