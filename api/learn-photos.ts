import path from "path";
import { learnUser, sendError } from "./_lib/learnAccess.js";
import { photoArchive } from "./_lib/photoArchive.js";

// Vercel serverless function: GET /api/learn-photos?path=img/<file>.webp | thumb/<id>.webp
// Second photo archive (content/photos). One function may hold at most 250 MB with its files,
// so photos that no longer fit next to api/learn.ts live here. Same access rule as api/learn.
const SAFE = /^(?:img|thumb)\/p[a-f0-9]{20}\.webp$/;
const photo = photoArchive(path.join(process.cwd(), "content", "photos"));

export default async function handler(req: any, res: any) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }
  try {
    await learnUser(req.headers);
    const rel = String(req.query?.path ?? new URL(req.url, "http://x").searchParams.get("path") ?? "");
    if (!SAFE.test(rel)) return res.status(400).json({ error: "Bad path." });
    const body = photo(rel);
    if (!body) return res.status(404).json({ error: "Not found." });
    res.setHeader("Content-Type", "image/webp");
    res.setHeader("Cache-Control", "private, max-age=604800, immutable");
    res.setHeader("X-Content-Type-Options", "nosniff");
    return res.status(200).send(body);
  } catch (error: any) {
    return sendError(res, error);
  }
}
