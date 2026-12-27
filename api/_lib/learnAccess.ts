// Who may read the learning zone: approved (status == "active") users and admins,
// the same rule Firestore uses for the question bank.
//
// The check reads the user's own documents through the Firestore REST API with
// the user's ID token, so Firestore's security rules decide (no service account).
import fs from "fs";
import path from "path";
import { readPass } from "./guestPass.js";
import { GUEST_LIMIT_FACTOR, guestUser, HttpError, rateLimit, signedInUser, type SignedInUser } from "./auth.js";

const CONFIG_PATH = path.join(process.cwd(), "firebase-applet-config.json");
let config: { projectId: string; firestoreDatabaseId?: string } | null = null;
function firebaseConfig() {
  if (!config) config = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));
  return config!;
}

const STATUS_CACHE_MS = 5 * 60 * 1000;
const statusCache = new Map<string, { ok: boolean; admin: boolean; canAI: boolean; until: number }>();

// AI crawlers, AI agents that announce themselves, and scripted clients.
// (Agents that drive a normal browser can't be told apart here.)
const BLOCKED_AGENTS = /GPTBot|ChatGPT-User|OAI-SearchBot|ChatGPT Agent|ClaudeBot|Claude-User|Claude-SearchBot|anthropic-ai|PerplexityBot|Perplexity-User|Google-Extended|Gemini|CCBot|Bytespider|Amazonbot|Applebot-Extended|meta-externalagent|FacebookBot|cohere-ai|Diffbot|ImagesiftBot|YouBot|HeadlessChrome|PhantomJS|Puppeteer|Playwright|Selenium|python-requests|python-urllib|aiohttp|httpx|curl\/|Wget|node-fetch|undici|axios|Go-http-client|Scrapy/i;

async function readDoc(user: SignedInUser, docPath: string): Promise<any | null> {
  const { projectId, firestoreDatabaseId } = firebaseConfig();
  const db = firestoreDatabaseId || "(default)";
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${db}/documents/${docPath}`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${user.token}` } });
  if (res.status === 404 || res.status === 403) return null;
  if (!res.ok) throw new HttpError(502, `Could not read account status (HTTP ${res.status}).`);
  return res.json();
}

export interface LearnUser extends SignedInUser { admin: boolean; canAI: boolean; guest?: boolean; pass?: string }

// Local design preview only: `LEARN_DEV_NOAUTH=1 npm run dev`. Ignored in production.
const devPreview = () => process.env.LEARN_DEV_NOAUTH === "1" && process.env.NODE_ENV !== "production" && !process.env.VERCEL;

export function refuseRobots(headers: any): void {
  const ua = String(headers?.["user-agent"] || "");
  if (!ua || BLOCKED_AGENTS.test(ua)) throw new HttpError(403, "Automated clients are not allowed.");
}

/** Signed-in, approved user (or admin); while OPEN_ACCESS is on also a guest who carries a pass. Throws 401 / 403 / 429 otherwise. */
export async function learnUser(headers: any, bucket = "learn", limit = 1500): Promise<LearnUser> {
  if (devPreview()) {
    return { uid: "preview", email: "preview@localhost", emailVerified: true, token: "", admin: true, canAI: true };
  }
  refuseRobots(headers);
  const guest = guestUser(headers);
  if (guest) {
    const pass = readPass(headers);
    if (!pass) throw new HttpError(401, "Guest pass required.");
    rateLimit(`pass:${pass}`, bucket, limit);
    rateLimit(guest.uid, bucket, limit * GUEST_LIMIT_FACTOR);
    return { ...guest, admin: false, canAI: false, guest: true, pass };
  }
  const user = await signedInUser(headers);
  rateLimit(user.uid, bucket, limit);
  const now = Date.now();
  const hit = statusCache.get(user.uid);
  if (hit && hit.until > now) {
    if (!hit.ok) throw new HttpError(403, "Account not approved.");
    return { ...user, admin: hit.admin, canAI: hit.canAI };
  }
  const admin = !!(await readDoc(user, `admins/${user.uid}`));
  let ok = admin;
  let canAI = admin;
  if (!ok) {
    const doc = await readDoc(user, `users/${user.uid}`);
    ok = doc?.fields?.status?.stringValue === "active";
    canAI = doc?.fields?.canAI?.booleanValue === true;
  }
  if (statusCache.size > 5000) statusCache.clear();
  statusCache.set(user.uid, { ok, admin, canAI, until: now + STATUS_CACHE_MS });
  if (!ok) throw new HttpError(403, "Account not approved.");
  return { ...user, admin, canAI };
}

export function sendError(res: any, error: any) {
  if (error instanceof HttpError) return res.status(error.status).json({ error: error.message });
  console.error(error);
  return res.status(500).json({ error: error?.message || "Server error." });
}
