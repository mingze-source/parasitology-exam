import fs from "fs";
import path from "path";
import { gzipSync } from "zlib";
import { learnUser, sendError } from "./_lib/learnAccess.js";
import { photoArchive } from "./_lib/photoArchive.js";
import { OPEN_ACCESS } from "./_lib/openAccess.js";

// Vercel serverless function: GET /api/learn?path=<file>
// Serves the learning-zone content (notes, questions, images) only to approved users.
// Header: Authorization: Bearer <Firebase ID token>
//   path=index.json | species/<id>.json | topics/<id>.json | questions.json | cards.json | compare.json | explain.json | img/<file>.webp
const ROOT = path.join(process.cwd(), "content", "learn");
const SAFE = /^(?:index|questions|cards|compare|search|bank|explain)\.json$|^(?:species|topics)\/[a-z0-9-]+\.json$|^img\/p[a-f0-9]{20}\.(?:png|jpg|gif|webp)$|^thumb\/p[a-f0-9]{20}\.webp$/;
const mime:Record<string,string>={'.jpg':'image/jpeg','.webp':'image/webp','.gif':'image/gif','.png':'image/png'};

const photo=photoArchive(path.join(ROOT,'media'))

// The question bank is the same for everyone and takes a while to compress, so one copy is kept
let bankGzip:Buffer|undefined

export default async function handler(req: any, res: any) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }
  try {
    await learnUser(req.headers);
    const rel = String(req.query?.path ?? new URL(req.url, "http://x").searchParams.get("path") ?? "");
    if (!SAFE.test(rel)) return res.status(400).json({ error: "Bad path." });
    const file = path.join(ROOT, rel);
    const isImg = !!mime[path.extname(rel)]
    const body = isImg ? photo(rel) : fs.existsSync(file) ? fs.readFileSync(file) : null
    // Newer photos are in the second archive, which has its own function
    if(!body&&isImg&&rel.endsWith('.webp'))return res.redirect(307,'/api/learn-photos?path='+encodeURIComponent(rel))
    if(!body)return res.status(404).json({error:'Not found.'})
    res.setHeader("Content-Type", isImg ? mime[path.extname(rel)] : "application/json; charset=utf-8");
    // Only the signed-in browser may keep a copy; content is versioned through index.json
    res.setHeader("Cache-Control", isImg ? "private, max-age=604800, immutable"
      // Everyone may read the bank while OPEN_ACCESS is on: show the last copy at once and refresh it behind the scenes
      : OPEN_ACCESS && rel === "bank.json" ? "private, max-age=300, stale-while-revalidate=604800" : "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    // Vercel refuses responses over 4.5 MB, and bank.json is close to that uncompressed
    if(!isImg&&/\bgzip\b/.test(String(req.headers['accept-encoding']||''))){
      res.setHeader("Content-Encoding", "gzip");
      res.setHeader("Vary", "Accept-Encoding");
      return res.status(200).send(rel==='bank.json'?bankGzip??=gzipSync(body):gzipSync(body));
    }
    return res.status(200).send(body);
  } catch (error: any) {
    return sendError(res, error);
  }
}
