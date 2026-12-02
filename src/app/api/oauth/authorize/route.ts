import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, isValidSession } from "@/lib/auth";
import { checkAuthorizeRequest, errorRedirect, issueCode, originFrom } from "@/lib/oauth";

export const dynamic = "force-dynamic";

/** Odeslání formuláře "Povolit / Zamítnout" ze stránky /oauth/authorize. */
export async function POST(request: NextRequest) {
  const form = await request.formData();
  const params: Record<string, string> = {};
  for (const [key, value] of form.entries()) {
    if (typeof value === "string") params[key] = value;
  }

  const origin = originFrom(request.headers);
  const check = checkAuthorizeRequest(params, origin);
  if (!check.ok) {
    if (check.redirectTo) return NextResponse.redirect(check.redirectTo, 303);
    return new NextResponse(check.message, { status: 400, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }

  // Přihlášení mezitím vypršelo - zpátky na stránku souhlasu, kde se ukáže přihlášení.
  if (!isValidSession(request.cookies.get(SESSION_COOKIE)?.value)) {
    const back = new URL("/oauth/authorize", origin);
    for (const [key, value] of Object.entries(params)) {
      if (key !== "decision") back.searchParams.set(key, value);
    }
    return NextResponse.redirect(back, 303);
  }

  const { request: req } = check;
  if (params.decision !== "allow") {
    return NextResponse.redirect(errorRedirect(req.redirectUri, "access_denied", "Přístup nebyl povolen.", req.state), 303);
  }

  const target = new URL(req.redirectUri);
  target.searchParams.set("code", issueCode(req));
  if (req.state) target.searchParams.set("state", req.state);
  return NextResponse.redirect(target, 303);
}
