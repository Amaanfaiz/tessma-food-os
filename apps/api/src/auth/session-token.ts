import { createHash, randomBytes } from 'node:crypto';

/** 256 random bits, URL-safe: 43 characters. Given to the client once, never stored. */
export function newSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

/** What the database stores: a leaked table holds no usable sessions. */
export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

const TOKEN_SHAPE = /^[A-Za-z0-9_-]{43}$/;

/** The token from "Authorization: Bearer <token>", or null if absent or malformed. */
export function bearerToken(header: string | undefined): string | null {
  if (!header) return null;
  const [scheme, token, ...rest] = header.trim().split(/\s+/);
  if (rest.length > 0 || scheme?.toLowerCase() !== 'bearer' || !token || !TOKEN_SHAPE.test(token)) return null;
  return token;
}
