// Access control for the site's API routes: only signed-in users of this site
// may use them, and each user only a limited number of times per minute.
//
// The Firebase ID token sent by the browser is checked with Google's Identity
// Toolkit (accounts:lookup), which needs no service account or extra package.

// Firebase web API key. It is public by design (it is also in
// firebase-applet-config.json); set FIREBASE_WEB_API_KEY to override it.
const WEB_API_KEY = process.env.FIREBASE_WEB_API_KEY || "AIzaSyB2yILilP2sFZy_0cMKQPGUkFmI_8Vov04";

const TOKEN_CACHE_MS = 5 * 60 * 1000;
const RATE_WINDOW_MS = 60 * 1000;

import { OPEN_ACCESS } from "./openAccess.js";

export interface SignedInUser { uid: string; email: string; emailVerified: boolean; token: string }

const verified = new Map<string, { user: Omit<SignedInUser, "token">; until: number }>();
const usage = new Map<string, { count: number; resetAt: number }>();

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function header(headers: any, name: string): string {
  const v = headers?.[name] ?? headers?.[name.toLowerCase()];
  return Array.isArray(v) ? String(v[0] || "") : String(v || "");
}

export function originOf(headers: any): string {
  return header(headers, "origin") || (header(headers, "host") ? `https://${header(headers, "host")}` : "");
}

async function lookupUser(token: string, origin: string): Promise<Omit<SignedInUser, "token">> {
  const now = Date.now();
  const hit = verified.get(token);
  if (hit && hit.until > now) return hit.user;

  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${WEB_API_KEY}`, {
    method: "POST",
    // The Referer lets the request through when the API key is limited to this site's address
    headers: { "Content-Type": "application/json", ...(origin ? { Referer: `${origin}/` } : {}) },
    body: JSON.stringify({ idToken: token }),
  });
  if (res.status === 400 || res.status === 401) throw new HttpError(401, "Sign-in expired. Please sign in again.");
  if (!res.ok) throw new HttpError(502, `Could not verify sign-in (HTTP ${res.status}).`);
  const data: any = await res.json();
  const u = data?.users?.[0];
  if (!u?.localId || u.disabled) throw new HttpError(401, "Sign-in expired. Please sign in again.");

  const user = { uid: u.localId as string, email: String(u.email || ""), emailVerified: !!u.emailVerified };
  if (verified.size > 5000) verified.clear();
  verified.set(token, { user, until: now + TOKEN_CACHE_MS });
  return user;
}

/** Counts one request against the user's budget for `bucket` (per minute unless `window` says otherwise). */
export function rateLimit(uid: string, bucket: string, limit: number, window = RATE_WINDOW_MS): void {
  const key = `${bucket}:${uid}`;
  const now = Date.now();
  const u = usage.get(key);
  if (!u || u.resetAt <= now) {
    if (usage.size > 20000) usage.clear();
    usage.set(key, { count: 1, resetAt: now + window });
  } else if (++u.count > limit) {
    throw new HttpError(429, "Too many requests. Please wait a minute.");
  }
}

/** Verifies the bearer token. Throws HttpError(401) when it is missing or invalid. */
export async function signedInUser(headers: any): Promise<SignedInUser> {
  const match = header(headers, "authorization").match(/^Bearer\s+(.+)$/i);
  if (!match) throw new HttpError(401, "Sign-in required.");
  const token = match[1].trim();
  const user = await lookupUser(token, originOf(headers));
  return { ...user, token };
}

/** While OPEN_ACCESS is on, a request without a sign-in comes from a guest, told apart by address. Otherwise null. */
export function guestUser(headers: any): SignedInUser | null {
  if (!OPEN_ACCESS || header(headers, "authorization")) return null;
  const ip = header(headers, "x-real-ip") || header(headers, "x-forwarded-for").split(",")[0].trim() || "unknown";
  return { uid: `guest:${ip}`, email: "", emailVerified: false, token: "" };
}
/** A whole classroom can share one address, so guests get a larger budget per address. */
export const GUEST_LIMIT_FACTOR = 5;
