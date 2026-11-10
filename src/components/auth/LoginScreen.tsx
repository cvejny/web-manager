"use client";

import React, { useState } from "react";
import { ArrowRight, LoaderCircle } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

interface LoginScreenProps {
  onLogin: () => void;
}

export function LoginScreen({ onLogin }: LoginScreenProps) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || !password) return;

    setIsSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });

      if (response.ok) {
        onLogin();
        return;
      }

      const body = await response.json().catch(() => null);
      setError(body?.error ?? "Nesprávné heslo. Zkuste to znovu.");
      setPassword("");
    } catch {
      setError("Server neodpovídá. Zkuste to prosím znovu.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="bg-glow relative flex min-h-screen items-center justify-center bg-background px-4">
      <div aria-hidden className="bg-dots pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_70%)]" />
      <div className="relative w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <span className="flex size-11 items-center justify-center rounded-xl bg-brand text-lg font-bold text-white shadow-lift">
            W
          </span>
          <h1 className="mt-4 text-lg font-semibold tracking-tight">Web Manager</h1>
          <p className="mt-1 text-sm text-muted-foreground">Klienti, zakázky a úkoly na jednom místě.</p>
        </div>

        <form onSubmit={handleSubmit} className="rounded-2xl border border-border bg-card p-5 shadow-pop">
          <label htmlFor="password" className="text-xs font-medium text-muted-foreground">
            Heslo
          </label>
          <Input
            id="password"
            type="password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setError(null);
            }}
            autoFocus
            autoComplete="current-password"
            disabled={isSubmitting}
            aria-invalid={error ? true : undefined}
            className="mt-1.5 h-9"
          />
          {error ? <p className="mt-2 text-xs text-danger">{error}</p> : null}

          <Button type="submit" size="lg" className="mt-4 w-full" disabled={isSubmitting || !password}>
            {isSubmitting ? <LoaderCircle className="animate-spin" /> : null}
            {isSubmitting ? "Ověřuji…" : "Přihlásit se"}
            {!isSubmitting ? <ArrowRight /> : null}
          </Button>
        </form>
      </div>
    </div>
  );
}
