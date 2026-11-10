"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo } from "react";
import { useTheme } from "next-themes";
import {
  LayoutDashboard,
  SquareKanban,
  Users,
  ListChecks,
  BarChart3,
  Search,
  Plus,
  Sun,
  Moon,
  Monitor,
  Download,
  Upload,
  LogOut,
  Cloud,
  CloudOff,
  LoaderCircle,
  Ellipsis,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useBoard } from "@/context/BoardContext";
import { useUI } from "@/context/UIContext";
import { useDataActions } from "@/hooks/useDataActions";
import { Kbd } from "@/components/ui/bits";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { toDate } from "@/lib/format";
import { endOfDay, startOfDay } from "date-fns";

/* Každá sekce má vlastní barvu - ikona je barevná vždy, aktivní položka dostane i podbarvení. */
const NAV = [
  { href: "/", label: "Přehled", icon: LayoutDashboard, tone: "text-brand", chip: "bg-brand/14" },
  { href: "/pipeline", label: "Pipeline", icon: SquareKanban, tone: "text-hue-7", chip: "bg-hue-7/14" },
  { href: "/clients", label: "Klienti", icon: Users, tone: "text-hue-3", chip: "bg-hue-3/14" },
  { href: "/tasks", label: "Úkoly", icon: ListChecks, tone: "text-hue-2", chip: "bg-hue-2/14" },
  { href: "/stats", label: "Statistiky", icon: BarChart3, tone: "text-hue-5", chip: "bg-hue-5/16" },
];

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { boardData, syncState, syncError } = useBoard();
  const { setPaletteOpen, editCompany, editTask } = useUI();
  const { exportData, pickImportFile, logout } = useDataActions();
  const { theme, setTheme } = useTheme();

  const counts = useMemo(() => {
    const now = new Date();
    const start = startOfDay(now);
    const end = endOfDay(now);
    let overdue = 0;
    let today = 0;
    for (const t of Object.values(boardData.tasks ?? {})) {
      if (t.isCompleted) continue;
      const d = toDate(t.dueDate);
      if (!d) continue;
      if (d < start) overdue++;
      else if (d <= end) today++;
    }
    const clients = Object.values(boardData.companies).filter((c) => !c.isRejected).length;
    return { overdue, today, clients };
  }, [boardData]);


  return (
    <div className="flex h-full flex-col bg-sidebar">
      <div className="flex h-14 items-center gap-2.5 px-4">
        <span className="flex size-7 items-center justify-center rounded-lg bg-gradient-to-br from-brand via-hue-7 to-hue-5 text-[13px] font-bold text-white shadow-card">
          W
        </span>
        <div className="leading-tight">
          <p className="text-sm font-semibold tracking-tight">Web Manager</p>
          <p className="text-[11px] text-muted-foreground">CRM pro weby</p>
        </div>
      </div>

      <div className="px-3">
        <button
          type="button"
          onClick={() => {
            setPaletteOpen(true);
            onNavigate?.();
          }}
          className="flex h-8 w-full items-center gap-2 rounded-md border border-border bg-background px-2.5 text-sm text-muted-foreground shadow-card transition-colors hover:border-border-strong hover:text-foreground"
        >
          <Search className="size-4" />
          <span className="flex-1 text-left">Hledat…</span>
          <Kbd>⌘K</Kbd>
        </button>
      </div>

      <nav className="mt-4 flex flex-col gap-0.5 px-3">
        {NAV.map((item) => {
          const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          const Icon = item.icon;
          let badge: React.ReactNode = null;
          if (item.href === "/tasks" && (counts.overdue > 0 || counts.today > 0)) {
            badge = (
              <span
                className={cn(
                  "tabular ml-auto rounded px-1.5 text-[11px] font-medium",
                  counts.overdue > 0 ? "bg-danger/12 text-danger" : "bg-muted text-muted-foreground"
                )}
                title={counts.overdue > 0 ? `${counts.overdue} po termínu` : `${counts.today} na dnes`}
              >
                {counts.overdue + counts.today}
              </span>
            );
          } else if (item.href === "/clients") {
            badge = <span className="tabular ml-auto text-[11px] text-subtle">{counts.clients}</span>;
          }
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className={cn(
                "group flex h-9 items-center gap-2.5 rounded-lg px-1.5 text-sm transition-all duration-200",
                active
                  ? "bg-card font-medium text-foreground shadow-card ring-1 ring-border"
                  : "text-muted-foreground hover:translate-x-0.5 hover:bg-accent/70 hover:text-foreground"
              )}
            >
              <span
                className={cn(
                  "flex size-6 items-center justify-center rounded-md transition-[background-color,transform] duration-300 group-hover:scale-110",
                  active ? item.chip : "bg-transparent",
                  item.tone
                )}
              >
                <Icon key={active ? "on" : "off"} className={cn("size-4", active && "animate-wiggle")} />
              </span>
              {item.label}
              {badge}
            </Link>
          );
        })}
      </nav>

      <div className="mt-6 px-3">
        <p className="px-2.5 pb-1.5 text-[11px] font-medium tracking-wide text-subtle uppercase">Vytvořit</p>
        <button
          type="button"
          onClick={() => {
            editCompany(null);
            onNavigate?.();
          }}
          className="flex h-8 w-full items-center gap-2.5 rounded-md px-2.5 text-sm text-muted-foreground transition-colors hover:bg-accent/70 hover:text-foreground"
        >
          <Plus className="size-4 text-subtle" />
          Nový klient
          <Kbd className="ml-auto">N</Kbd>
        </button>
        <button
          type="button"
          onClick={() => {
            editTask(null);
            onNavigate?.();
          }}
          className="flex h-8 w-full items-center gap-2.5 rounded-md px-2.5 text-sm text-muted-foreground transition-colors hover:bg-accent/70 hover:text-foreground"
        >
          <Plus className="size-4 text-subtle" />
          Nový úkol
          <Kbd className="ml-auto">U</Kbd>
        </button>
      </div>


      <div className="mt-auto space-y-3 border-t border-border p-3">
        <div className="flex items-center justify-between gap-2 px-1">
          <span
            title={syncError ?? undefined}
            className={cn(
              "inline-flex items-center gap-1.5 text-xs",
              syncState === "error" ? "text-danger" : "text-muted-foreground"
            )}
          >
            {syncState === "saving" || syncState === "loading" ? (
              <LoaderCircle className="size-3.5 animate-spin" />
            ) : syncState === "error" ? (
              <CloudOff className="size-3.5" />
            ) : (
              <Cloud className="size-3.5" />
            )}
            {syncState === "saving"
              ? "Ukládám…"
              : syncState === "loading"
              ? "Načítám…"
              : syncState === "error"
              ? "Neuloženo"
              : "Uloženo"}
          </span>

          <Menu>
            <MenuTrigger
              className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              aria-label="Další akce"
            >
              <Ellipsis className="size-4" />
            </MenuTrigger>
            <MenuContent align="end" side="top">
              <MenuItem onClick={exportData}>
                <Download /> Stáhnout zálohu
              </MenuItem>
              <MenuItem onClick={pickImportFile}>
                <Upload /> Načíst zálohu…
              </MenuItem>
              <MenuSeparator />
              <MenuItem onClick={logout}>
                <LogOut /> Odhlásit se
              </MenuItem>
            </MenuContent>
          </Menu>
        </div>

        <div className="grid grid-cols-3 gap-0.5 rounded-lg bg-muted p-0.5">
          {[
            { id: "light", label: "Světlý", icon: Sun },
            { id: "dark", label: "Tmavý", icon: Moon },
            { id: "system", label: "Systém", icon: Monitor },
          ].map((opt) => {
            const Icon = opt.icon;
            const active = theme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTheme(opt.id)}
                title={opt.label}
                aria-label={`Motiv: ${opt.label}`}
                aria-pressed={active}
                className={cn(
                  "flex h-7 items-center justify-center rounded-md transition-colors",
                  active
                    ? "bg-background text-foreground shadow-card ring-1 ring-border"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="size-3.5" />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
