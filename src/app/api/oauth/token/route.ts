import { NextRequest, NextResponse } from "next/server";
import {
  CORS_HEADERS,
  exchangeCode,
  isOwnResource,
  isValidClientSecret,
  originFrom,
  readClient,
  refreshTokens,
  type GrantResult,
} from "@/lib/oauth";

export const dynamic = "force-dynamic";

const NO_STORE = { ...CORS_HEADERS, "Cache-Control": "no-store", Pragma: "no-cache" };

function fail(error: string, description: string, status = 400) {
  return NextResponse.json({ error, error_description: description }, { status, headers: NO_STORE });
}

async function readParams(request: NextRequest): Promise<Record<string, string>> {
  const type = request.headers.get("content-type") ?? "";
  if (type.includes("application/json")) {
    const body = await request.json().catch(() => ({}));
    return Object.fromEntries(Object.entries(body ?? {}).filter(([, v]) => typeof v === "string")) as Record<string, string>;
  }
  return Object.fromEntries(new URLSearchParams(await request.text()));
}

/** Klient se může prokázat i hlavičkou Authorization: Basic (client_secret_basic). */
function basicCredentials(header: string | null): { id: string; secret: string } | null {
  const match = header?.match(/^Basic\s+(.+)$/i);
  if (!match) return null;
  try {
    const decoded = Buffer.from(match[1], "base64").toString("utf-8");
    const i = decoded.indexOf(":");
    if (i < 0) return null;
    return { id: decodeURIComponent(decoded.slice(0, i)), secret: decodeURIComponent(decoded.slice(i + 1)) };
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest) {
  const params = await readParams(request);
  const basic = basicCredentials(request.headers.get("authorization"));
  const clientId = basic?.id ?? params.client_id;
  const secret = basic?.secret ?? params.client_secret;

  const client = clientId ? readClient(clientId) : null;
  if (clientId && !client) return fail("invalid_client", "Neznámý klient.", 401);
  if (client && !isValidClientSecret(client, secret)) return fail("invalid_client", "Neplatné přihlašovací údaje klienta.", 401);

  if (!isOwnResource(params.resource, originFrom(request.headers))) {
    return fail("invalid_target", "Požadovaný zdroj nepatří téhle aplikaci.");
  }

  let result: GrantResult;
  switch (params.grant_type) {
    case "authorization_code":
      if (!client) return fail("invalid_client", "Chybí client_id.", 401);
      result = exchangeCode({
        client,
        code: params.code,
        redirectUri: params.redirect_uri,
        codeVerifier: params.code_verifier,
      });
      break;
    case "refresh_token":
      result = refreshTokens({ client, refreshToken: params.refresh_token });
      break;
    default:
      return fail("unsupported_grant_type", "Podporované jsou authorization_code a refresh_token.");
  }

  if (!result.ok) return fail(result.error, result.description);
  return NextResponse.json(result.body, { headers: NO_STORE });
}

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}
