import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, isValidSession } from "@/lib/auth";
import type { BoardData } from "@/types";
import { emptyBoard, looksLikeBoardData, normalizeBoardData } from "@/lib/board";
import { commitChange, getStore, loadBoard, type BoardStore } from "@/lib/store";
import { diffBoards, looksLikeChange, type BoardChange } from "@/lib/sync";

export const dynamic = "force-dynamic";

function unauthorized() {
  return NextResponse.json({ error: "Nepřihlášeno." }, { status: 401 });
}

function storeUnavailable() {
  return NextResponse.json({ error: "Úložiště není nastavené (chybí DATABASE_URL)." }, { status: 503 });
}

function failed(action: string, error: unknown) {
  console.error(`${action} selhalo`, error);
  return NextResponse.json({ error: `${action} selhalo.` }, { status: 502 });
}

/** Zahodí záznamy bez platného id (ochrana před poškozenými daty ze sítě). */
function sanitize(change: BoardChange): BoardChange {
  const withId = <T>(list: T[]) => list.filter((x) => x && typeof (x as { id?: unknown }).id === "string");
  const ids = (list: unknown[]) => list.filter((x): x is string => typeof x === "string");
  return {
    companies: { upsert: withId(change.companies.upsert), remove: ids(change.companies.remove) },
    tasks: { upsert: withId(change.tasks.upsert), remove: ids(change.tasks.remove) },
    activity: { add: withId(change.activity.add), remove: ids(change.activity.remove) },
    columns: change.columns && typeof change.columns === "object" ? change.columns : undefined,
    settings: change.settings && typeof change.settings === "object" ? change.settings : undefined,
  };
}

async function save(store: BoardStore, change: BoardChange, allowEmpty: boolean, current?: BoardData) {
  const result = await commitChange(store, change, { allowEmpty, current });
  if (!result.ok) {
    return NextResponse.json({ error: "Server odmítl smazat všechna data najednou." }, { status: 409 });
  }
  return NextResponse.json({ ok: true, savedAt: new Date().toISOString() });
}

export async function GET(request: NextRequest) {
  if (!isValidSession(request.cookies.get(SESSION_COOKIE)?.value)) return unauthorized();
  const store = getStore();
  if (!store) return storeUnavailable();

  try {
    return NextResponse.json({ data: await loadBoard(store) });
  } catch (error) {
    return failed("Čtení z úložiště", error);
  }
}

/** Uložení změn (nová verze aplikace posílá jen to, co se změnilo). */
export async function PATCH(request: NextRequest) {
  if (!isValidSession(request.cookies.get(SESSION_COOKIE)?.value)) return unauthorized();
  const store = getStore();
  if (!store) return storeUnavailable();

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Neplatný JSON." }, { status: 400 });
  }
  if (!looksLikeChange(payload)) {
    return NextResponse.json({ error: "Změna nemá očekávaný tvar." }, { status: 400 });
  }

  try {
    return await save(store, sanitize(payload), request.headers.get("x-allow-empty") === "1");
  } catch (error) {
    return failed("Zápis do úložiště", error);
  }
}

/**
 * Starší verze aplikace (otevřená karta z dřívějška) posílá celý stav.
 * Ten se jen přimíchá - nic, co v něm chybí, se nesmaže.
 */
export async function PUT(request: NextRequest) {
  if (!isValidSession(request.cookies.get(SESSION_COOKIE)?.value)) return unauthorized();
  const store = getStore();
  if (!store) return storeUnavailable();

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
    const current = (await loadBoard(store)) ?? emptyBoard();
    const change = diffBoards(current, normalizeBoardData(payload), { allowRemovals: false });
    return await save(store, sanitize(change), false, current);
  } catch (error) {
    return failed("Zápis do úložiště", error);
  }
}
