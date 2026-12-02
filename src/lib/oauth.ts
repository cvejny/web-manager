import { createHash, createHmac, timingSafeEqual } from "crypto";
import { getAppPassword } from "@/lib/auth";

/**
 * Minimální OAuth 2.1 server pro připojení Clauda (MCP konektor).
 *
 * Nic se neukládá do databáze: registrace klienta, autorizační kód i tokeny
 * jsou podepsané HMAC klíčem odvozeným z APP_PASSWORD. Změna hesla tak
 * okamžitě odpojí všechna připojená zařízení i Clauda.
 */

export const OAUTH_SCOPE = "crm";
export const ACCESS_TOKEN_TTL = 60 * 60 * 24; // 1 den
export const REFRESH_TOKEN_TTL = 60 * 60 * 24 * 90; // 90 dní
const CODE_TTL = 60 * 5; // 5 minut

export type ClientAuthMethod = "none" | "client_secret_post" | "client_secret_basic";

interface ClientPayload {
  typ: "client";
  /** Povolené návratové adresy. */
  r: string[];
  /** Název klienta (jen pro zobrazení). */
  n: string;
  a: ClientAuthMethod;
  iat: number;
}

interface CodePayload {
  typ: "code";
  /** Otisk client_id. */
  c: string;
  r: string;
  ch: string;
  s: string;
  res?: string;
  exp: number;
}

interface TokenPayload {
  typ: "access" | "refresh";
  c: string;
  s: string;
  res?: string;
  exp: number;
}

/* ------------------------------------------------------------------ */
/* Podepisování                                                        */
/* ------------------------------------------------------------------ */

const b64url = (input: Buffer | string) => Buffer.from(input).toString("base64url");

function signingKey(): Buffer | null {
  const password = getAppPassword();
  return password ? createHmac("sha256", password).update("web-manager-oauth-v1").digest() : null;
}

function sign(payload: object): string {
  const key = signingKey();
  if (!key) throw new Error("Na serveru není nastavená proměnná APP_PASSWORD.");
  const body = b64url(JSON.stringify(payload));
  return `${body}.${b64url(createHmac("sha256", key).update(body).digest())}`;
}

function verify<T extends { typ: string; exp?: number }>(token: string | undefined | null, typ: T["typ"]): T | null {
  const key = signingKey();
  if (!key || !token) return null;
  const [body, sig, extra] = token.split(".");
  if (!body || !sig || extra !== undefined) return null;

  const expected = createHmac("sha256", key).update(body).digest();
  const given = Buffer.from(sig, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;

  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf-8")) as T;
    if (payload.typ !== typ) return null;
    if (typeof payload.exp === "number" && payload.exp < now()) return null;
    return payload;
  } catch {
    return null;
  }
}

const now = () => Math.floor(Date.now() / 1000);
const fingerprint = (clientId: string) => createHash("sha256").update(clientId).digest("base64url").slice(0, 22);

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}

/* ------------------------------------------------------------------ */
/* Adresy                                                              */
/* ------------------------------------------------------------------ */

/** Veřejná adresa aplikace podle požadavku (localhost při vývoji, doména na Vercelu). */
export function originFrom(headers: Headers): string {
  const host = (headers.get("x-forwarded-host") ?? headers.get("host") ?? "localhost:3000").split(",")[0].trim();
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
  const proto = (headers.get("x-forwarded-proto") ?? (local ? "http" : "https")).split(",")[0].trim();
  return `${proto}://${host}`;
}

export const mcpResource = (origin: string) => `${origin}/api/mcp`;

export function authorizationServerMetadata(origin: string) {
  return {
    issuer: origin,
    authorization_endpoint: `${origin}/oauth/authorize`,
    token_endpoint: `${origin}/api/oauth/token`,
    registration_endpoint: `${origin}/api/oauth/register`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none", "client_secret_post", "client_secret_basic"],
    scopes_supported: [OAUTH_SCOPE],
    service_documentation: origin,
  };
}

export function protectedResourceMetadata(origin: string) {
  return {
    resource: mcpResource(origin),
    authorization_servers: [origin],
    scopes_supported: [OAUTH_SCOPE],
    bearer_methods_supported: ["header"],
    resource_name: "Web Manager",
  };
}

export const resourceMetadataUrl = (origin: string) => `${origin}/.well-known/oauth-protected-resource/api/mcp`;

function isLoopback(url: URL): boolean {
  return url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
}

/** Návratová adresa smí být jen https, nebo http na vlastním počítači (Claude Code). */
export function isAllowedRedirectUri(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.hash) return false;
    return url.protocol === "https:" || isLoopback(url);
  } catch {
    return false;
  }
}

function redirectMatches(registered: string, given: string): boolean {
  if (registered === given) return true;
  // RFC 8252: u adres na vlastním počítači se port může lišit.
  try {
    const a = new URL(registered);
    const b = new URL(given);
    return isLoopback(a) && isLoopback(b) && a.hostname === b.hostname && a.pathname === b.pathname && a.search === b.search;
  } catch {
    return false;
  }
}

/** Patří `resource` (RFC 8707) k téhle aplikaci? */
export function isOwnResource(resource: string | undefined, origin: string): boolean {
  if (!resource) return true;
  try {
    return new URL(resource).origin === new URL(origin).origin;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* Registrace klienta (RFC 7591)                                       */
/* ------------------------------------------------------------------ */

export interface RegisteredClient {
  clientId: string;
  redirectUris: string[];
  name: string;
  authMethod: ClientAuthMethod;
  issuedAt: number;
}

export function registerClient(input: { redirectUris: string[]; name: string; authMethod: ClientAuthMethod }): RegisteredClient {
  const payload: ClientPayload = {
    typ: "client",
    r: input.redirectUris,
    n: input.name.slice(0, 80),
    a: input.authMethod,
    iat: now(),
  };
  return {
    clientId: sign(payload),
    redirectUris: payload.r,
    name: payload.n,
    authMethod: payload.a,
    issuedAt: payload.iat,
  };
}

export function readClient(clientId: string | undefined | null): RegisteredClient | null {
  const payload = verify<ClientPayload>(clientId, "client");
  if (!payload || !clientId) return null;
  return { clientId, redirectUris: payload.r, name: payload.n, authMethod: payload.a, issuedAt: payload.iat };
}

export function clientSecretFor(clientId: string): string {
  const key = signingKey();
  if (!key) throw new Error("Na serveru není nastavená proměnná APP_PASSWORD.");
  return b64url(createHmac("sha256", key).update(`client-secret:${clientId}`).digest());
}

export function isValidClientSecret(client: RegisteredClient, secret: string | undefined | null): boolean {
  if (client.authMethod === "none") return true;
  return !!secret && safeEqual(secret, clientSecretFor(client.clientId));
}

/* ------------------------------------------------------------------ */
/* Autorizační požadavek                                               */
/* ------------------------------------------------------------------ */

export interface AuthorizeRequest {
  client: RegisteredClient;
  redirectUri: string;
  state?: string;
  codeChallenge: string;
  scope: string;
  resource?: string;
}

export type AuthorizeCheck =
  | { ok: true; request: AuthorizeRequest }
  /** Chyba, kterou nejde bezpečně vrátit klientovi - zobrazí se jen uživateli. */
  | { ok: false; message: string; redirectTo?: undefined }
  /** Chyba, kterou dostane klient na svou návratovou adresu. */
  | { ok: false; message: string; redirectTo: string };

type Params = Record<string, string | string[] | undefined>;
const param = (params: Params, key: string) => {
  const value = params[key];
  return (Array.isArray(value) ? value[0] : value)?.trim() || undefined;
};

export function errorRedirect(redirectUri: string, error: string, description: string, state?: string): string {
  const url = new URL(redirectUri);
  url.searchParams.set("error", error);
  url.searchParams.set("error_description", description);
  if (state) url.searchParams.set("state", state);
  return url.toString();
}

export function checkAuthorizeRequest(params: Params, origin: string): AuthorizeCheck {
  const client = readClient(param(params, "client_id"));
  if (!client) return { ok: false, message: "Neznámá aplikace. Přidej konektor v Claudovi znovu." };

  const redirectUri = param(params, "redirect_uri") ?? (client.redirectUris.length === 1 ? client.redirectUris[0] : undefined);
  if (!redirectUri || !client.redirectUris.some((r) => redirectMatches(r, redirectUri))) {
    return { ok: false, message: "Návratová adresa nesedí s registrací aplikace." };
  }

  const state = param(params, "state");
  const fail = (error: string, description: string): AuthorizeCheck => ({
    ok: false,
    message: description,
    redirectTo: errorRedirect(redirectUri, error, description, state),
  });

  if (param(params, "response_type") !== "code") return fail("unsupported_response_type", "Podporované je jen response_type=code.");
  const codeChallenge = param(params, "code_challenge");
  if (!codeChallenge || (param(params, "code_challenge_method") ?? "plain") !== "S256") {
    return fail("invalid_request", "Chybí PKCE (code_challenge s metodou S256).");
  }
  const resource = param(params, "resource");
  if (!isOwnResource(resource, origin)) return fail("invalid_target", "Požadovaný zdroj nepatří téhle aplikaci.");

  return { ok: true, request: { client, redirectUri, state, codeChallenge, scope: OAUTH_SCOPE, resource } };
}

/* ------------------------------------------------------------------ */
/* Kódy a tokeny                                                       */
/* ------------------------------------------------------------------ */

export function issueCode(request: AuthorizeRequest): string {
  const payload: CodePayload = {
    typ: "code",
    c: fingerprint(request.client.clientId),
    r: request.redirectUri,
    ch: request.codeChallenge,
    s: request.scope,
    res: request.resource,
    exp: now() + CODE_TTL,
  };
  return sign(payload);
}

export type GrantResult =
  | { ok: true; body: Record<string, unknown> }
  | { ok: false; error: string; description: string };

function tokenResponse(clientFingerprint: string, scope: string, resource?: string): Record<string, unknown> {
  const base = { c: clientFingerprint, s: scope, res: resource };
  return {
    access_token: sign({ typ: "access", ...base, exp: now() + ACCESS_TOKEN_TTL } satisfies TokenPayload),
    token_type: "Bearer",
    expires_in: ACCESS_TOKEN_TTL,
    refresh_token: sign({ typ: "refresh", ...base, exp: now() + REFRESH_TOKEN_TTL } satisfies TokenPayload),
    scope,
  };
}

export function exchangeCode(input: {
  client: RegisteredClient;
  code?: string;
  redirectUri?: string;
  codeVerifier?: string;
}): GrantResult {
  const code = verify<CodePayload>(input.code, "code");
  if (!code || code.c !== fingerprint(input.client.clientId)) {
    return { ok: false, error: "invalid_grant", description: "Kód je neplatný nebo vypršel." };
  }
  if (input.redirectUri && input.redirectUri !== code.r) {
    return { ok: false, error: "invalid_grant", description: "redirect_uri nesedí." };
  }
  if (!input.codeVerifier) return { ok: false, error: "invalid_request", description: "Chybí code_verifier." };
  const challenge = createHash("sha256").update(input.codeVerifier).digest("base64url");
  if (!safeEqual(challenge, code.ch)) return { ok: false, error: "invalid_grant", description: "PKCE ověření selhalo." };

  return { ok: true, body: tokenResponse(code.c, code.s, code.res) };
}

export function refreshTokens(input: { client: RegisteredClient | null; refreshToken?: string }): GrantResult {
  const token = verify<TokenPayload>(input.refreshToken, "refresh");
  if (!token) return { ok: false, error: "invalid_grant", description: "Obnovovací token je neplatný nebo vypršel." };
  if (input.client && token.c !== fingerprint(input.client.clientId)) {
    return { ok: false, error: "invalid_grant", description: "Token patří jiné aplikaci." };
  }
  return { ok: true, body: tokenResponse(token.c, token.s, token.res) };
}

/** Ověří přístupový token z hlavičky Authorization. */
export function verifyAccessToken(header: string | null): boolean {
  const match = header?.match(/^Bearer\s+(.+)$/i);
  return verify<TokenPayload>(match?.[1]?.trim(), "access") !== null;
}

/** OAuth a MCP endpointy volá i prohlížeč (např. MCP Inspector) - cookies se nepoužívají, takže "*" je bezpečné. */
export const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID",
  "Access-Control-Expose-Headers": "WWW-Authenticate, Mcp-Session-Id",
  "Access-Control-Max-Age": "86400",
};
