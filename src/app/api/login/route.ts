import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  SESSION_MAX_AGE,
  createSessionToken,
  getAppPassword,
  isValidPassword,
  isValidSession,
} from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Zjištění, jestli je návštěvník přihlášený (volá se při startu appky). */
export async function GET(request: NextRequest) {
  return NextResponse.json({
    authenticated: isValidSession(request.cookies.get(SESSION_COOKIE)?.value),
    configured: getAppPassword() !== null,
  });
}

export async function POST(request: NextRequest) {
  if (!getAppPassword()) {
    return NextResponse.json(
      { error: "Na serveru není nastavená proměnná APP_PASSWORD." },
      { status: 500 }
    );
  }

  let password = "";
  try {
    const body = await request.json();
    password = typeof body?.password === "string" ? body.password : "";
  } catch {
    return NextResponse.json({ error: "Neplatný požadavek." }, { status: 400 });
  }

  if (!isValidPassword(password)) {
    return NextResponse.json({ error: "Nesprávné heslo." }, { status: 401 });
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set({
    name: SESSION_COOKIE,
    value: createSessionToken(password),
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
  return response;
}

/** Odhlášení. */
export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set({
    name: SESSION_COOKIE,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return response;
}
