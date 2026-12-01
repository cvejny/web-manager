"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { useTheme } from "next-themes";
import {
  Search,
  LayoutDashboard,
  SquareKanban,
  Users,
  ListChecks,
  BarChart3,
  Plus,
  Sun,
  Moon,
  Download,
  CornerDownLeft,
  CircleCheck,
  Circle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useBoard } from "@/context/BoardContext";
import { useUI } from "@/context/UIContext";
import { useDataActions } from "@/hooks/useDataActions";
import { Kbd, StageDot } from "@/components/ui/bits";
import { displayDomain, formatDate } from "@/lib/format";

interface PaletteItem {
  id: string;
  group: string;
  label: string;
  hint?: string;
  icon: React.ReactNode;
  keywords?: string;
  run: () => void;
}

/** Bez diakritiky a malými písmeny - "Řeznictví" najde i "reznictvi". */
function fold(value: string): string {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

export function CommandPalette() {
  const router = useRouter();
  const { boardData } = useBoard();
  const { paletteOpen, setPaletteOpen, openCompany, editCompany, editTask } = useUI();
  const { exportData } = useDataActions();
  const { resolvedTheme, setTheme } = useTheme();
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  const close = () => setPaletteOpen(false);

  const items = useMemo<PaletteItem[]>(() => {
    const nav: PaletteItem[] = [
      { id: "go-home", group: "Přejít", label: "Přehled", icon: <LayoutDashboard />, run: () => router.push("/") },
      { id: "go-pipeline", group: "Přejít", label: "Pipeline", icon: <SquareKanban />, run: () => router.push("/pipeline") },
      { id: "go-clients", group: "Přejít", label: "Klienti", icon: <Users />, run: () => router.push("/clients") },
      { id: "go-tasks", group: "Přejít", label: "Úkoly", icon: <ListChecks />, run: () => router.push("/tasks") },
      { id: "go-stats", group: "Přejít", label: "Statistiky", icon: <BarChart3 />, keywords: "grafy statistika cisla", run: () => router.push("/stats") },
    ];
    const actions: PaletteItem[] = [
      { id: "new-client", group: "Akce", label: "Nový klient", hint: "N", icon: <Plus />, run: () => editCompany(null) },
      { id: "new-task", group: "Akce", label: "Nový úkol", hint: "U", icon: <Plus />, run: () => editTask(null) },
      {
        id: "theme",
        group: "Akce",
        label: resolvedTheme === "dark" ? "Přepnout na světlý režim" : "Přepnout na tmavý režim",
        icon: resolvedTheme === "dark" ? <Sun /> : <Moon />,
        keywords: "motiv tema theme dark light",
        run: () => setTheme(resolvedTheme === "dark" ? "light" : "dark"),
      },
      { id: "export", group: "Akce", label: "Stáhnout zálohu", icon: <Download />, keywords: "export json", run: exportData },
    ];
    const clients: PaletteItem[] = Object.values(boardData.companies).map((c) => ({
      id: `c-${c.id}`,
      group: "Klienti",
      label: c.name,
      hint: displayDomain(c.website) || c.contactPerson || undefined,
      icon: <StageDot stage={c.status} rejected={c.isRejected} className="mx-[3px]" />,
      keywords: [c.website, c.email, c.phone, c.contactPerson, c.address, c.notes].filter(Boolean).join(" "),
      run: () => openCompany(c.id),
    }));
    const tasks: PaletteItem[] = Object.values(boardData.tasks ?? {}).map((t) => ({
      id: `t-${t.id}`,
      group: "Úkoly",
      label: t.title,
      hint: [boardData.companies[t.companyId]?.name, formatDate(t.dueDate, "d. M.")].filter(Boolean).join(" · "),
      icon: t.isCompleted ? <CircleCheck /> : <Circle />,
      keywords: `${t.description ?? ""} ${boardData.companies[t.companyId]?.name ?? ""}`,
      run: () => editTask(t),
    }));
    return [...nav, ...actions, ...clients, ...tasks];
  }, [boardData, router, editCompany, editTask, openCompany, exportData, resolvedTheme, setTheme]);

  const results = useMemo(() => {
    const q = fold(query.trim());
    if (!q) {
      // Bez dotazu: navigace, akce a pár naposledy upravených klientů.
      const recent = Object.values(boardData.companies)
        .filter((c) => !c.isRejected)
        .sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""))
        .slice(0, 5)
        .map((c) => `c-${c.id}`);
      return items.filter((i) => i.group === "Přejít" || i.group === "Akce" || recent.includes(i.id));
    }
    const terms = q.split(/\s+/);
    return items
      .filter((i) => {
        const hay = fold(`${i.label} ${i.hint ?? ""} ${i.keywords ?? ""}`);
        return terms.every((t) => hay.includes(t));
      })
      .slice(0, 40);
  }, [items, query, boardData.companies]);

  const grouped = useMemo(() => {
    const order = ["Klienti", "Úkoly", "Akce", "Přejít"];
    const groups = new Map<string, PaletteItem[]>();
    for (const item of results) {
      const list = groups.get(item.group) ?? [];
      list.push(item);
      groups.set(item.group, list);
    }
    const ordered = query.trim() ? order : ["Přejít", "Akce", "Klienti"];
    return ordered.filter((g) => groups.has(g)).map((g) => ({ group: g, items: groups.get(g)! }));
  }, [results, query]);

  const flat = useMemo(() => grouped.flatMap((g) => g.items), [grouped]);

  // Při otevření/zavření začínáme od nuly (úprava stavu při renderu místo efektu).
  const [wasOpen, setWasOpen] = useState(paletteOpen);
  if (wasOpen !== paletteOpen) {
    setWasOpen(paletteOpen);
    setCursor(0);
    if (!paletteOpen) setQuery("");
  }

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${cursor}"]`)?.scrollIntoView({ block: "nearest" });
  }, [cursor]);

  const runItem = (item: PaletteItem | undefined) => {
    if (!item) return;
    close();
    // Nechat dialog zavřít, než se otevře další (modal/sheet).
    setTimeout(item.run, 0);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setCursor((c) => Math.min(c + 1, flat.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setCursor((c) => Math.max(c - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      runItem(flat[cursor]);
    }
  };

  let index = -1;

  return (
    <DialogPrimitive.Root open={paletteOpen} onOpenChange={setPaletteOpen}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop className="fixed inset-0 z-50 bg-black/20 duration-100 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0 dark:bg-black/50" />
        <DialogPrimitive.Popup
          className="fixed top-[12vh] left-1/2 z-50 flex max-h-[70vh] w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 flex-col overflow-hidden rounded-xl border border-border bg-popover shadow-pop outline-none duration-100 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-98 data-closed:animate-out data-closed:fade-out-0"
          aria-label="Hledat"
        >
          <div className="flex items-center gap-2.5 border-b border-border px-4">
            <Search className="size-4 shrink-0 text-muted-foreground" />
            <input
              autoFocus
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setCursor(0);
              }}
              onKeyDown={onKeyDown}
              placeholder="Hledat klienty, úkoly, akce…"
              className="h-12 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
            <Kbd>Esc</Kbd>
          </div>

          <div ref={listRef} className="scrollbar-thin flex-1 overflow-y-auto p-1.5">
            {flat.length === 0 ? (
              <p className="px-3 py-10 text-center text-sm text-muted-foreground">Nic jsme nenašli.</p>
            ) : (
              grouped.map(({ group, items: groupItems }) => (
                <div key={group} className="pb-1">
                  <p className="px-2.5 pt-2 pb-1 text-[11px] font-medium text-subtle">
                    {group === "Klienti" && !query.trim() ? "Naposledy upravení" : group}
                  </p>
                  {groupItems.map((item) => {
                    index++;
                    const i = index;
                    const active = i === cursor;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        data-index={i}
                        onMouseMove={() => setCursor(i)}
                        onClick={() => runItem(item)}
                        className={cn(
                          "flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground",
                          active ? "bg-accent" : ""
                        )}
                      >
                        <span className="flex w-4 justify-center">{item.icon}</span>
                        <span className="min-w-0 flex-1 truncate">{item.label}</span>
                        {item.hint ? (
                          item.group === "Akce" && item.hint.length === 1 ? (
                            <Kbd>{item.hint}</Kbd>
                          ) : (
                            <span className="max-w-[45%] truncate text-xs text-muted-foreground">{item.hint}</span>
                          )
                        ) : null}
                        {active ? <CornerDownLeft className="size-3.5!" /> : null}
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>

          <div className="flex items-center gap-4 border-t border-border px-4 py-2 text-[11px] text-muted-foreground">
            <span className="flex items-center gap-1">
              <Kbd>↑</Kbd>
              <Kbd>↓</Kbd> pohyb
            </span>
            <span className="flex items-center gap-1">
              <Kbd>↵</Kbd> otevřít
            </span>
          </div>
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
