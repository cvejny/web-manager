"use client";

import React, { useState } from "react";
import { ArrowRight, CircleAlert, LoaderCircle, Plug } from "lucide-react";
import { Button } from "@/components/ui/button";

interface ConsentScreenProps {
  clientName?: string;
  /** Kam se po povolení vrátí prohlížeč (pro kontrolu, že jde o Clauda). */
  returnHost?: string;
  fields?: Record<string, string>;
  error?: string;
  /** Kam vrátit chybu (návratová adresa klienta), pokud ji známe. */
  backUrl?: string;
}

const ABILITIES = [
  "číst klienty, úkoly a přehled",
  "přidávat a upravovat klienty",
  "zapisovat kontakty a přesouvat zakázky mezi fázemi",
  "přidávat, upravovat a plnit úkoly",
];

export function ConsentScreen({ clientName, returnHost, fields, error, backUrl }: ConsentScreenProps) {
  const [sending, setSending] = useState<string | null>(null);

  return (
    <div className="bg-glow relative flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div aria-hidden className="bg-dots pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_70%)]" />
      <div className="animate-rise relative w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <span className="flex size-11 items-center justify-center rounded-xl bg-brand text-white shadow-lift">
            <Plug className="size-5" />
          </span>
          <h1 className="mt-4 text-lg font-semibold tracking-tight">Připojit k Web Manageru</h1>
          {!error ? (
            <p className="mt-1 text-sm text-muted-foreground">
              <span className="font-medium text-foreground">{clientName}</span> žádá o přístup k tvým datům.
            </p>
          ) : null}
        </div>

        {error ? (
          <div className="rounded-2xl border border-border bg-card p-5 shadow-pop">
            <p className="flex items-start gap-2 text-sm">
              <CircleAlert className="mt-0.5 size-4 shrink-0 text-danger" />
              {error}
            </p>
            {backUrl ? (
              <a href={backUrl} className="mt-4 inline-flex text-sm font-medium text-brand hover:underline">
                Vrátit se zpět
              </a>
            ) : null}
          </div>
        ) : (
          <form
            method="post"
            action="/api/oauth/authorize"
            onSubmit={(e) => {
              // Tlačítka se nesmí zakázat: zakázané tlačítko by do formuláře neposlalo svou volbu.
              const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
              setSending(submitter?.value ?? "allow");
            }}
            aria-busy={sending !== null}
            className={`rounded-2xl border border-border bg-card p-5 shadow-pop ${sending ? "pointer-events-none" : ""}`}
          >
            {Object.entries(fields ?? {}).map(([name, value]) => (
              <input key={name} type="hidden" name={name} value={value} />
            ))}

            <p className="text-xs font-medium text-muted-foreground">Po povolení bude moct</p>
            <ul className="mt-2 space-y-1.5 text-sm">
              {ABILITIES.map((item) => (
                <li key={item} className="flex gap-2">
                  <span className="mt-2 size-1.5 shrink-0 rounded-full bg-brand" />
                  {item}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">
              Mazat nemůže. Přístup zrušíš změnou hesla aplikace.
            </p>
            {returnHost ? (
              <p className="mt-3 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
                Potom se vrátíš na <span className="font-medium text-foreground">{returnHost}</span>
              </p>
            ) : null}

            <div className="mt-5 flex gap-2">
              <Button type="submit" name="decision" value="deny" variant="ghost" size="lg" className="flex-1">
                Zamítnout
              </Button>
              <Button type="submit" name="decision" value="allow" size="lg" className="flex-1">
                {sending === "allow" ? <LoaderCircle className="animate-spin" /> : null}
                Povolit
                {sending !== "allow" ? <ArrowRight /> : null}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
