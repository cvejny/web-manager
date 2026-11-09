"use client";

import React, { useEffect, useState } from "react";
import { LoginScreen } from "@/components/auth/LoginScreen";

type AuthState = "checking" | "authenticated" | "anonymous";

/**
 * Přihlášení se ověřuje na serveru (httpOnly cookie), ne v prohlížeči.
 * Obaluje celou aplikaci, takže platí i pro /tasks.
 */
export function AuthGate({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>("checking");

  useEffect(() => {
    let cancelled = false;

    // Pozůstatek po starém klientském přihlášení.
    try {
      localStorage.removeItem("websorter_auth");
    } catch {
      // localStorage nemusí být dostupné (soukromé okno)
    }

    fetch("/api/login", { cache: "no-store" })
      .then((response) => response.json())
      .then((body) => {
        if (!cancelled) setState(body?.authenticated ? "authenticated" : "anonymous");
      })
      .catch(() => {
        if (!cancelled) setState("anonymous");
      });

    return () => {
      cancelled = true;
    };
  }, []);

  if (state === "checking") return null;

  if (state === "anonymous") {
    return <LoginScreen onLogin={() => setState("authenticated")} />;
  }

  return <>{children}</>;
}
