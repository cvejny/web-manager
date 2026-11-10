"use client";

import React, { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Download, Plus, Search, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { useBoard } from "@/context/BoardContext";
import { useUI } from "@/context/UIContext";
import { PageBody, PageHeader } from "@/components/shell/PageHeader";
import { Button } from "@/components/ui/button";
import { Avatar, EmptyState, Panel, PriorityIcon, Segmented, StageBadge } from "@/components/ui/bits";
import { PRIORITY_RANK, STAGES, getPriority, getStage } from "@/lib/meta";
import { isStale } from "@/lib/board";
import { daysSince, displayDomain, formatCurrency, formatRelative } from "@/lib/format";
import type { Company } from "@/types";

type Filter = "all" | "lead" | "contacted" | "in-progress" | "done" | "rejected";
type SortKey = "name" | "stage" | "value" | "priority" | "contact" | "created";

function fold(value: string) {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

/** CSV se středníkem a BOM - Excel ho v české lokalizaci otevře rovnou správně. */
function exportCsv(rows: Company[]) {
  const header = ["Název", "Web", "Fáze", "Hodnota (Kč)", "Priorita", "Kontaktní osoba", "E-mail", "Telefon", "Adresa", "Zdroj", "Poslední kontakt", "Poznámky"];
  const esc = (v: unknown) => {
    const text = v === undefined || v === null ? "" : String(v);
    return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const lines = rows.map((c) =>
    [
      c.name,
      c.website,
      c.isRejected ? "Odmítnuto" : getStage(c.status).label,
      Number(c.revenue) || 0,
      getPriority(c.priority).label,
      c.contactPerson,
      c.email,
      c.phone,
      c.address,
      c.source,
      c.isContacted ? c.lastContact : "",
      c.notes,
    ]
      .map(esc)
      .join(";")
  );
  const blob = new Blob(["\ufeff" + [header.join(";"), ...lines].join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `klienti-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

const stageOrder = (c: Company) => (c.isRejected ? 99 : STAGES.findIndex((s) => s.id === c.status));

export default function ClientsPage() {
  const { boardData } = useBoard();
  const { openCompany, editCompany } = useUI();
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "stage", dir: 1 });

  const all = useMemo(() => Object.values(boardData.companies), [boardData.companies]);

  const openTasks = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of Object.values(boardData.tasks ?? {})) {
      if (!t.isCompleted) map.set(t.companyId, (map.get(t.companyId) ?? 0) + 1);
    }
    return map;
  }, [boardData.tasks]);

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: 0, lead: 0, contacted: 0, "in-progress": 0, done: 0, rejected: 0 };
    for (const company of all) {
      if (company.isRejected) c.rejected++;
      else {
        c.all++;
        c[company.status as Filter] = (c[company.status as Filter] ?? 0) + 1;
      }
    }
    return c;
  }, [all]);

  const rows = useMemo(() => {
    const q = fold(query.trim());
    const list = all.filter((c) => {
      if (filter === "rejected") {
        if (!c.isRejected) return false;
      } else {
        if (c.isRejected) return false;
        if (filter !== "all" && c.status !== filter) return false;
      }
      if (!q) return true;
      return fold([c.name, c.website, c.contactPerson, c.email, c.phone, c.address, c.source, c.notes].filter(Boolean).join(" ")).includes(q);
    });

    const value = (c: Company): number | string => {
      switch (sort.key) {
        case "name":
          return fold(c.name);
        case "stage":
          return stageOrder(c);
        case "value":
          return Number(c.revenue) || 0;
        case "priority":
          return PRIORITY_RANK[c.priority] ?? 0;
        case "contact":
          return c.isContacted ? -(daysSince(c.lastContact) ?? 99999) : -100000;
        case "created":
          return c.createdAt ?? "";
      }
    };

    return list.sort((a, b) => {
      const va = value(a);
      const vb = value(b);
      const cmp = typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb), "cs");
      return cmp * sort.dir || a.name.localeCompare(b.name, "cs");
    });
  }, [all, filter, query, sort]);

  const total = rows.reduce((sum, c) => sum + (Number(c.revenue) || 0), 0);

  const header = (key: SortKey, label: string, className?: string) => {
    const active = sort.key === key;
    return (
      <th className={cn("h-9 px-3 text-left text-xs font-medium text-muted-foreground", className)}>
        <button
          type="button"
          onClick={() => setSort((s) => ({ key, dir: s.key === key ? (s.dir === 1 ? -1 : 1) : key === "value" || key === "priority" ? -1 : 1 }))}
          className={cn("inline-flex items-center gap-1 hover:text-foreground", active && "text-foreground")}
        >
          {label}
          {active ? sort.dir === 1 ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" /> : null}
        </button>
      </th>
    );
  };

  return (
    <>
      <PageHeader
        title="Klienti"
        icon={<Users />}
        tone="green"
        description={`${counts.all} aktivních · ${counts.rejected} odmítnutých`}
        actions={
          <>
            <Button variant="outline" onClick={() => exportCsv(rows)} disabled={rows.length === 0} title="Stáhnout zobrazené klienty jako CSV">
              <Download /> CSV
            </Button>
            <Button onClick={() => editCompany(null)}>
              <Plus /> Nový klient
            </Button>
          </>
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-subtle" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Hledat jméno, e-mail, telefon…"
              className="h-8 w-full rounded-lg border border-input bg-background pr-2.5 pl-8 text-sm outline-none placeholder:text-muted-foreground focus:border-ring focus:ring-3 focus:ring-ring/30"
            />
          </div>
          <div className="scrollbar-thin max-w-full overflow-x-auto">
            <Segmented
              value={filter}
              onChange={setFilter}
              options={[
                { value: "all", label: "Všichni", count: counts.all },
                ...STAGES.map((s) => ({ value: s.id as Filter, label: s.label, count: counts[s.id as Filter] })),
                { value: "rejected", label: "Odmítnutí", count: counts.rejected },
              ]}
            />
          </div>
        </div>
      </PageHeader>

      <PageBody>
        <Panel className="overflow-hidden">
          {rows.length === 0 ? (
            <EmptyState
              icon={<Users />}
              title={all.length === 0 ? "Zatím žádní klienti" : "Nic neodpovídá filtru"}
              description={all.length === 0 ? "Přidej prvního klienta a začni plnit pipeline." : "Zkus jiný výraz nebo jinou fázi."}
              action={
                all.length === 0 ? (
                  <Button onClick={() => editCompany(null)}>
                    <Plus /> Nový klient
                  </Button>
                ) : null
              }
            />
          ) : (
            <>
            {/* Úzké displeje: kompaktní seznam místo tabulky */}
            <ul className="divide-y divide-border md:hidden">
              {rows.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => openCompany(c.id)}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-accent"
                  >
                    <Avatar name={c.name} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{c.name}</p>
                      <p className={cn("truncate text-xs", isStale(c) ? "text-warning" : "text-muted-foreground")}>
                        {c.isContacted && c.lastContact ? formatRelative(c.lastContact) : "Nekontaktováno"}
                        {c.revenue ? <span className="text-muted-foreground"> · {formatCurrency(c.revenue)}</span> : null}
                      </p>
                    </div>
                    <StageBadge company={c} className="shrink-0" />
                  </button>
                </li>
              ))}
            </ul>
            <div className="scrollbar-thin hidden overflow-x-auto md:block">
              <table className="w-full min-w-[720px] text-sm">
                <thead className="border-b border-border bg-muted/40">
                  <tr>
                    {header("name", "Klient", "pl-4")}
                    {header("stage", "Fáze")}
                    {header("value", "Hodnota", "text-right [&>button]:ml-auto [&>button]:flex")}
                    {header("priority", "Priorita")}
                    <th className="hidden h-9 px-3 text-left text-xs font-medium text-muted-foreground lg:table-cell">Kontakt</th>
                    {header("contact", "Poslední kontakt")}
                    <th className="hidden h-9 px-3 text-left text-xs font-medium text-muted-foreground md:table-cell">Úkoly</th>
                    <th className="hidden h-9 px-3 pr-4 text-left text-xs font-medium text-muted-foreground xl:table-cell">Zdroj</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.map((c) => {
                    const stale = isStale(c);
                    const tasks = openTasks.get(c.id) ?? 0;
                    return (
                      <tr
                        key={c.id}
                        onClick={() => openCompany(c.id)}
                        className="cursor-pointer transition-colors hover:bg-accent/50"
                      >
                        <td className="py-2.5 pr-3 pl-4">
                          <div className="flex items-center gap-2.5">
                            <Avatar name={c.name} />
                            <div className="min-w-0">
                              <p className="truncate font-medium">{c.name}</p>
                              {c.website ? <p className="truncate text-xs text-muted-foreground">{displayDomain(c.website)}</p> : null}
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <StageBadge company={c} />
                        </td>
                        <td className="tabular px-3 py-2.5 text-right whitespace-nowrap">
                          {c.revenue ? formatCurrency(c.revenue) : <span className="text-subtle">—</span>}
                        </td>
                        <td className="px-3 py-2.5">
                          <PriorityIcon priority={c.priority} withLabel />
                        </td>
                        <td className="hidden max-w-48 px-3 py-2.5 lg:table-cell">
                          <p className="truncate">{c.contactPerson || c.email || c.phone || <span className="text-subtle">—</span>}</p>
                          {c.contactPerson && (c.phone || c.email) ? (
                            <p className="tabular truncate text-xs text-muted-foreground">{c.phone || c.email}</p>
                          ) : null}
                        </td>
                        <td className={cn("px-3 py-2.5 whitespace-nowrap", stale ? "text-warning" : "text-muted-foreground")}>
                          {c.isContacted && c.lastContact ? formatRelative(c.lastContact) : "Nekontaktováno"}
                        </td>
                        <td className="tabular hidden px-3 py-2.5 text-muted-foreground md:table-cell">{tasks || <span className="text-subtle">—</span>}</td>
                        <td className="hidden px-3 py-2.5 pr-4 text-muted-foreground xl:table-cell">{c.source || <span className="text-subtle">—</span>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            </>
          )}
          {rows.length > 0 ? (
            <div className="flex items-center justify-between border-t border-border bg-muted/30 px-4 py-2.5 text-xs text-muted-foreground">
              <span>
                {rows.length} {rows.length === 1 ? "klient" : rows.length < 5 ? "klienti" : "klientů"}
              </span>
              <span className="tabular">
                Celkem <span className="font-medium text-foreground">{formatCurrency(total)}</span>
              </span>
            </div>
          ) : null}
        </Panel>
      </PageBody>
    </>
  );
}
