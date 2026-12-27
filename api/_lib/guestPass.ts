// The pass a visitor without an account carries while OPEN_ACCESS is on. The page asks for one
// (POST /api/guest-pass); the learning-zone API refuses visitors who do not send it.
// It tells the site's own pages apart from bare requests; it does not say who the visitor is.
import { createHmac, randomBytes, timingSafeEqual } from "crypto";
import { header, HttpError } from "./auth.js";

const NAME = "guest_pass";
const HOURS = 12;

// Every copy of the function must sign alike, so the key comes from a secret already kept on the server.
const source = process.env.GUEST_PASS_SECRET || process.env.GEMINI_API_KEY || process.env.LLM_API_KEY
  || (process.env.VERCEL ? "" : randomBytes(32).toString("hex"));
const key = source ? createHmac("sha256", source).update("guest-pass").digest() : null;

function sign(text: string): string {
  if (!key) throw new HttpError(503, "訪客模式尚未設定完成，請通知管理員（GUEST_PASS_SECRET）。");
  return createHmac("sha256", key).update(text).digest("base64url");
}

/** The Set-Cookie line of a new pass. */
export function newPass(now = Date.now()): string {
  const body = `${now + HOURS * 3600_000}.${randomBytes(9).toString("base64url")}`;
  return `${NAME}=${body}.${sign(body)}; Path=/api; Max-Age=${HOURS * 3600}; HttpOnly; SameSite=Strict${process.env.VERCEL ? "; Secure" : ""}`;
}

/** The id of a genuine, unexpired pass, otherwise null. */
export function readPass(headers: any, now = Date.now()): string | null {
  const m = header(headers, "cookie").match(/(?:^|;\s*)guest_pass=(\d+)\.([\w-]+)\.([\w-]+)(?:;|$)/);
  if (!m) return null;
  const sent = Buffer.from(m[3]), right = Buffer.from(sign(`${m[1]}.${m[2]}`));
  if (sent.length !== right.length || !timingSafeEqual(sent, right)) return null;
  return Number(m[1]) > now ? m[2] : null;
}

/** Did one of the site's own pages send this request? */
export function fromOwnPage(headers: any): boolean {
  const site = header(headers, "sec-fetch-site");
  if (site) return site === "same-origin";
  try { return new URL(header(headers, "origin")).host === header(headers, "host"); } catch { return false; }
}
