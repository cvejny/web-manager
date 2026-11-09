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
    <div className="flex min-h-screen items-center justify-center bg-sidebar px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <span className="flex size-10 items-center justify-center rounded-lg bg-foreground text-base font-bold text-background">
            W
          </span>
          <h1 className="mt-4 text-lg font-semibold tracking-tight">Web Manager</h1>
          <p className="mt-1 text-sm text-muted-foreground">Přihlas se a pokračuj tam, kde jsi skončil.</p>
        </div>

        <form onSubmit={handleSubmit} className="rounded-xl border border-border bg-background p-5 shadow-card">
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
