"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Menu as MenuIcon, Search } from "lucide-react";
import { UIProvider, useUI } from "@/context/UIContext";
import { Sidebar } from "@/components/shell/Sidebar";
import { CommandPalette } from "@/components/shell/CommandPalette";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { CompanySheet } from "@/components/company/CompanySheet";
import { CompanyModal } from "@/components/modals/CompanyModal";
import { TaskModal } from "@/components/modals/TaskModal";
import { ToastProvider } from "@/components/ui/toast";
import { Celebrations } from "@/components/shell/Celebrations";

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) ||
    target.closest("[role=dialog]") !== null
  );
}

function Shortcuts() {
  const { setPaletteOpen, editCompany, editTask } = useUI();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen(true);
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      if (e.key === "/") {
        e.preventDefault();
        setPaletteOpen(true);
      } else if (e.key.toLowerCase() === "n") {
        e.preventDefault();
        editCompany(null);
      } else if (e.key.toLowerCase() === "u") {
        e.preventDefault();
        editTask(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setPaletteOpen, editCompany, editTask]);

  return null;
}

function Shell({ children }: { children: React.ReactNode }) {
  const [mobileNav, setMobileNav] = useState(false);
  const { setPaletteOpen } = useUI();
  const pathname = usePathname();

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 border-r border-border lg:block">
        <Sidebar />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="sticky top-0 z-30 flex h-12 items-center gap-2 border-b border-border bg-background/90 px-3 backdrop-blur lg:hidden">
          <button
            type="button"
            onClick={() => setMobileNav(true)}
            className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
            aria-label="Otevřít menu"
          >
            <MenuIcon className="size-4" />
          </button>
          <span className="flex size-6 items-center justify-center rounded-md bg-gradient-to-br from-brand via-hue-7 to-hue-5 text-[11px] font-bold text-white">W</span>
          <span className="text-sm font-semibold">Web Manager</span>
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="ml-auto inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
            aria-label="Hledat"
          >
            <Search className="size-4" />
          </button>
        </div>

        {/* klíč podle cesty = při přechodu mezi sekcemi se znovu přehraje vstupní animace */}
        <main key={pathname} className="animate-page min-w-0 flex-1">
          {children}
        </main>
      </div>

      <Sheet open={mobileNav} onOpenChange={setMobileNav}>
        <SheetContent side="left" showClose={false}>
          <Sidebar onNavigate={() => setMobileNav(false)} />
        </SheetContent>
      </Sheet>

      <CompanySheet />
      <CompanyModal />
      <TaskModal />
      <CommandPalette />
      <Shortcuts />
      <Celebrations />
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  // Souhlas s připojením Clauda se ukazuje samostatně, bez menu aplikace.
  if (pathname?.startsWith("/oauth")) return <>{children}</>;

  return (
    <ToastProvider>
      <UIProvider>
        <Shell>{children}</Shell>
      </UIProvider>
    </ToastProvider>
  );
}
