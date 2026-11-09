import { createHmac, timingSafeEqual } from "crypto";

export const SESSION_COOKIE = "wm_session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 90; // 90 dní

function constantTimeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

/** Heslo žije jen v env proměnné na serveru, nikdy v klientském bundlu. */
export function getAppPassword(): string | null {
  return process.env.APP_PASSWORD || null;
}

/**
 * Hodnota cookie je HMAC odvozený z hesla, takže změna hesla
 * automaticky zneplatní všechna dřívější přihlášení.
 */
export function createSessionToken(password: string): string {
  return createHmac("sha256", password).update("web-manager-session-v1").digest("hex");
}

export function isValidPassword(input: string): boolean {
  const expected = getAppPassword();
  if (!expected) return false;
  return constantTimeEquals(input, expected);
}

export function isValidSession(token: string | undefined): boolean {
  const password = getAppPassword();
  if (!password || !token) return false;
  return constantTimeEquals(token, createSessionToken(password));
}
