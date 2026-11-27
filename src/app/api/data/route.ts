import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, isValidSession } from "@/lib/auth";
import { BOARD_KEY, getRedis } from "@/lib/redis";
import type { BoardData } from "@/types";
import { boardHasContent, looksLikeBoardData } from "@/lib/board";
import { devRead, devStoreEnabled, devWrite } from "@/lib/devStore";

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

export async function GET(request: NextRequest) {
  if (!isValidSession(request.cookies.get(SESSION_COOKIE)?.value)) return unauthorized();

  const redis = getRedis();
  if (!redis) {
    if (devStoreEnabled()) return NextResponse.json({ data: await devRead<BoardData>() });
    return storeUnavailable();
  }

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
  if (!redis && !devStoreEnabled()) return storeUnavailable();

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
    const existing = redis ? await redis.get<BoardData>(BOARD_KEY) : await devRead<BoardData>();

    // Prázdný stav nikdy nepřepíše uložená data, pokud to klient výslovně nepotvrdí
    // (uživatel smazal posledního klienta). Chrání před chybou při načítání v prohlížeči.
    const allowEmpty = request.headers.get("x-allow-empty") === "1";
    if (!allowEmpty && boardHasContent(existing) && !boardHasContent(payload)) {
      return NextResponse.json(
        { error: "Server odmítl přepsat uložená data prázdným stavem." },
        { status: 409 }
      );
    }

    if (redis) {
      // Denní snímek předchozí verze (první zápis dne), drží se 45 dní.
      if (boardHasContent(existing)) {
        const day = new Date().toISOString().slice(0, 10);
        await redis.set(`${BOARD_KEY}:daily:${day}`, existing, { nx: true, ex: 60 * 60 * 24 * 45 });
      }
      await redis.set(BOARD_KEY, payload);
    } else {
      await devWrite(payload);
    }
    return NextResponse.json({ ok: true, savedAt: new Date().toISOString() });
  } catch (error) {
    console.error("Zápis do úložiště selhal", error);
    return NextResponse.json({ error: "Zápis do úložiště selhal." }, { status: 502 });
  }
}
