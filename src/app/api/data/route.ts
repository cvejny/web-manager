import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, isValidSession } from "@/lib/auth";
import { BOARD_KEY, getRedis } from "@/lib/redis";
import type { BoardData } from "@/types";

export const dynamic = "force-dynamic";

function unauthorized() {
  return NextResponse.json({ error: "Nepřihlášeno." }, { status: 401 });
}

function storeUnavailable() {
  return NextResponse.json(
    { error: "Úložiště není nastavené (chybí KV_REST_API_URL / KV_REST_API_TOKEN)." },
    { status: 503 }
  );
}

/** Hrubá kontrola tvaru dat, ať se do úložiště nedostane nesmysl. */
function looksLikeBoardData(value: unknown): value is BoardData {
  if (!value || typeof value !== "object") return false;
  const data = value as Partial<BoardData>;
  return (
    typeof data.companies === "object" && data.companies !== null &&
    typeof data.columns === "object" && data.columns !== null &&
    typeof data.tasks === "object" && data.tasks !== null &&
    Array.isArray(data.columnOrder)
  );
}

export async function GET(request: NextRequest) {
  if (!isValidSession(request.cookies.get(SESSION_COOKIE)?.value)) return unauthorized();

  const redis = getRedis();
  if (!redis) return storeUnavailable();

  try {
    const data = await redis.get<BoardData>(BOARD_KEY);
    return NextResponse.json({ data: data ?? null });
  } catch (error) {
    console.error("Čtení z úložiště selhalo", error);
    return NextResponse.json({ error: "Čtení z úložiště selhalo." }, { status: 502 });
  }
}

export async function PUT(request: NextRequest) {
  if (!isValidSession(request.cookies.get(SESSION_COOKIE)?.value)) return unauthorized();

  const redis = getRedis();
  if (!redis) return storeUnavailable();

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Neplatný JSON." }, { status: 400 });
  }

  if (!looksLikeBoardData(payload)) {
    return NextResponse.json({ error: "Data nemají očekávaný tvar." }, { status: 400 });
  }

  try {
    await redis.set(BOARD_KEY, payload);
    return NextResponse.json({ ok: true, savedAt: new Date().toISOString() });
  } catch (error) {
    console.error("Zápis do úložiště selhal", error);
    return NextResponse.json({ error: "Zápis do úložiště selhal." }, { status: 502 });
  }
}
