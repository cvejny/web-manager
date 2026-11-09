"use client";

import { Header } from "@/components/layout/Header";
import { KanbanBoard } from "@/components/board/KanbanBoard";

export default function Home() {
  return (
    <div className="min-h-screen flex flex-col bg-transparent">
      <Header />
      <main className="flex-1 overflow-hidden">
        <KanbanBoard />
      </main>
    </div>
  );
}
