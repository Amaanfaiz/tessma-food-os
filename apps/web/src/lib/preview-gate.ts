import { createHash, timingSafeEqual } from "node:crypto";

/** Shortest preview password accepted: the link is public, and nothing limits how often someone guesses. */
export const PREVIEW_PASSWORD_MIN = 16;

export type PreviewDecision = "open" | "allow" | "ask" | "misconfigured";

/**
 * Whether a request may see the site while it is shared on a public preview link.
 * - no PREVIEW_PASSWORD set (development, tests): "open"
 * - a password that is too short: "misconfigured", so nothing is shown rather than a weak lock
 * - HTTP Basic credentials with the right password (any user name): "allow", otherwise "ask"
 */
export function previewDecision(password: string | undefined, authorization: string | null): PreviewDecision {
  if (!password) return "open";
  if (password.length < PREVIEW_PASSWORD_MIN) return "misconfigured";
  const match = /^Basic\s+([A-Za-z0-9+/=]+)$/.exec(authorization ?? "");
  if (!match) return "ask";
  const decoded = Buffer.from(match[1], "base64").toString("utf8");
  const given = decoded.slice(decoded.indexOf(":") + 1);
  if (!decoded.includes(":")) return "ask";
  return sameSecret(given, password) ? "allow" : "ask";
}

/** Compares hashes, so neither the length nor the content of the password leaks through timing. */
function sameSecret(a: string, b: string): boolean {
  const hash = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(hash(a), hash(b));
}
