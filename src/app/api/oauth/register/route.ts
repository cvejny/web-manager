import { NextRequest, NextResponse } from "next/server";
import {
  CORS_HEADERS,
  OAUTH_SCOPE,
  clientSecretFor,
  isAllowedRedirectUri,
  registerClient,
  type ClientAuthMethod,
} from "@/lib/oauth";
import { getAppPassword } from "@/lib/auth";

export const dynamic = "force-dynamic";

function fail(error: string, description: string, status = 400) {
  return NextResponse.json({ error, error_description: description }, { status, headers: CORS_HEADERS });
}

/** Dynamická registrace klienta (RFC 7591) - Claude se tu sám zaregistruje. */
export async function POST(request: NextRequest) {
  if (!getAppPassword()) return fail("server_error", "Na serveru není nastavená proměnná APP_PASSWORD.", 500);

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return fail("invalid_client_metadata", "Tělo požadavku musí být JSON.");
  }

  const redirectUris = Array.isArray(body.redirect_uris)
    ? body.redirect_uris.filter((u): u is string => typeof u === "string")
    : [];
  if (redirectUris.length === 0 || redirectUris.length > 10 || !redirectUris.every(isAllowedRedirectUri)) {
    return fail("invalid_redirect_uri", "redirect_uris musí obsahovat https adresy (nebo http na localhostu).");
  }

  const requested = body.token_endpoint_auth_method;
  const authMethod: ClientAuthMethod =
    requested === "client_secret_post" || requested === "client_secret_basic" ? requested : "none";
  const name = typeof body.client_name === "string" && body.client_name.trim() ? body.client_name.trim() : "Neznámá aplikace";

  const client = registerClient({ redirectUris, name, authMethod });
  return NextResponse.json(
    {
      client_id: client.clientId,
      client_id_issued_at: client.issuedAt,
      client_name: client.name,
      redirect_uris: client.redirectUris,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: authMethod,
      scope: OAUTH_SCOPE,
      ...(authMethod !== "none" ? { client_secret: clientSecretFor(client.clientId), client_secret_expires_at: 0 } : {}),
    },
    { status: 201, headers: { ...CORS_HEADERS, "Cache-Control": "no-store" } }
  );
}

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}
