import { learnUser, sendError } from "./_lib/learnAccess.js";
import { HttpError, rateLimit } from "./_lib/auth.js";
import { OPEN_ACCESS } from "./_lib/openAccess.js";
import { firstAnswer, look, NoAllowance, usable } from "./_lib/secondOpinion.js";

// Vercel serverless function: /api/second-opinion
//   GET                    → { companies: string[] }: who would receive a photo; empty when no key is set
//   POST { image: string } → { candidates, seen, parasite, model, company } or { error }: what the model sees by itself
// `image` is the circled part of a photo as a JPEG data URL. It is passed on to the model and not stored or logged here.
// Runs only when a person presses the button under an unsure result of the site's own model.

// Counted in memory by each copy of the function, so approximate; the allowance of the key is the real ceiling. A free one is about 20 a day for everybody together.
const PER_MINUTE = 3;
const PER_DAY = 5;
const PER_ADDRESS_A_DAY = 15;
const DAY = 24 * 3600_000;
const MAX_CHARS = 1_800_000;

export default async function handler(req: any, res: any) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET" && req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "Method not allowed" });
  }
  try {
    const who = await learnUser(req.headers, "second-opinion", 60);
    const trusted = who.admin || who.canAI;
    const companies = trusted || OPEN_ACCESS ? [...new Set(usable().map(m => m.company))] : [];
    if (req.method === "GET") return res.status(200).json({ companies });

    let body = req.body;
    if (typeof body === "string") { try { body = JSON.parse(body); } catch { body = {}; } }
    const image = String(body?.image || "");
    const jpeg = image.length <= MAX_CHARS ? image.match(/^data:image\/jpeg;base64,(\/9j\/[A-Za-z0-9+/]+=*)$/)?.[1] : undefined;
    if (!jpeg) return res.status(400).json({ error: "圖片格式不對，請重新圈選一次。" });
    if (!companies.length) return res.status(503).json({ error: "第二意見目前沒有開放。" });
    if (!trusted) {
      try {
        const me = who.pass || who.uid;
        rateLimit(me, "second-minute", PER_MINUTE);
        rateLimit(me, "second-day", PER_DAY, DAY);
        if (who.guest) rateLimit(who.uid, "second-address", PER_ADDRESS_A_DAY, DAY);
      } catch (e) {
        if (!(e instanceof HttpError)) throw e;
        return res.status(429).json({ error: `問得太快，或今天問得太多了（每分鐘 ${PER_MINUTE} 次、每天 ${PER_DAY} 次）。` });
      }
    }
    try {
      const { by, ...opinion } = await firstAnswer((model, signal) => look(model, jpeg, signal));
      return res.status(200).json({ ...opinion, model: by.label, company: by.company });
    } catch (e: any) {
      if (e instanceof NoAllowance) return res.status(429).json({ error: "外部 AI 今天的免費次數可能用完了，或現在太多人用。過幾分鐘或明天再試。" });
      console.error("[second-opinion] failed:", String(e?.message || e).slice(0, 300));
      return res.status(502).json({ error: "外部 AI 這次沒有回答成功，請再試一次。" });
    }
  } catch (error: any) {
    return sendError(res, error);
  }
}
