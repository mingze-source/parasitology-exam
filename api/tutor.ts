import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import { learnUser, sendError } from "./_lib/learnAccess.js";
import { search } from "./_lib/retrieval.js";
import { HttpError, rateLimit } from "./_lib/auth.js";
import { overQuota, firstAnswer } from "./_lib/gemini.js";
import { OPEN_ACCESS } from "./_lib/openAccess.js";

// Vercel serverless function: POST /api/tutor
// For approved accounts, and for guests with a pass while OPEN_ACCESS is on.
// Body: { question: string, mode?: "search" | "answer" }
// Returns: { passages: [...], answer?: string, aiAvailable: boolean }
//
// The answer is written only from the matching passages of the course notes.
// Language model (pick one, set in Vercel → Settings → Environment Variables):
//   • open-source model behind any OpenAI-compatible API (Ollama, Groq, OpenRouter, Together…):
//       LLM_BASE_URL (e.g. https://api.groq.com/openai/v1), LLM_MODEL (e.g. qwen/qwen3-32b), LLM_API_KEY
//   • Google Gemini: GEMINI_API_KEY (optional GEMINI_MODEL, tried before the ones in _lib/gemini.ts)
// With neither set, the endpoint still returns the matching passages (search only).

// AI answers use the site owner's allowance. Visitors and accounts without the canAI permission get
// this many; the counts are kept in memory by each copy of the function, so they are approximate.
const PER_MINUTE = 3;
const PER_DAY = 20;
const PER_ADDRESS_A_DAY = 60;
const DAY = 24 * 3600_000;

function aiConfigured() {
  return !!(process.env.LLM_BASE_URL && process.env.LLM_MODEL) || !!process.env.GEMINI_API_KEY;
}

async function generate(system: string, user: string): Promise<string> {
  const base = process.env.LLM_BASE_URL;
  const model = process.env.LLM_MODEL;
  if (base && model) {
    const r = await fetch(`${base.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(process.env.LLM_API_KEY ? { Authorization: `Bearer ${process.env.LLM_API_KEY}` } : {}) },
      body: JSON.stringify({ model, temperature: 0.2, max_tokens: 900, messages: [{ role: "system", content: system }, { role: "user", content: user }] }),
    });
    if (!r.ok) throw new Error(`語言模型回應錯誤（HTTP ${r.status}）。`);
    const data: any = await r.json();
    // Some open models (e.g. Qwen3) prepend their reasoning in <think> tags
    return String(data?.choices?.[0]?.message?.content || "").replace(/<think>[\s\S]*?<\/think>/g, "").trim();
  }
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
  return firstAnswer(async (model, abortSignal) => {
    const result = await ai.models.generateContent({
      model, contents: user,
      // The passages are given, so little thinking is needed; it also takes part of the token budget and most of the time
      config: { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW }, systemInstruction: system, temperature: 0.2, maxOutputTokens: 4096, abortSignal },
    });
    return result.text || "";
  });
}

const SYSTEM = `你是「寄生蟲學」課程的助教，對象是醫學系、醫技系學生。
規則：
1. 只能根據下面編號的「筆記段落」回答，不可加入段落沒有的知識。
2. 用繁體中文、臺灣用語。第一句直接回答問題，不要打招呼、不要自我介紹、不要重複題目。接著條列重點（最多 6 點，每點一兩句），只寫和問題有關的。
3. 每個重點後面標出真正寫到那件事的段落編號，例如 [1]、[2][3]。
4. 學名照段落原文寫。數字（大小、週期、劑量）照段落原文，不要換算。
5. 段落完全沒有寫到答案時，只說「筆記沒有提到這一點」，不標編號。問了兩件事而只找到一件時，寫清楚是哪一件沒有提到。已經回答的事，不要再說筆記沒有提到。
6. 問「哪些寄生蟲」時，把段落裡符合的蟲都列出來；只是用詞相近、其實不符合的不要列。
7. 比較兩種以上的蟲時，每一點寫一個差別，並同時寫出各自的特徵。不要用表格。
8. 若問題與寄生蟲學無關，簡短說明你只回答本課程內容。`;

export default async function handler(req: any, res: any) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }
  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch { body = {}; } }
  const question = String(body?.question || "").trim().slice(0, 500);
  const mode = body?.mode === "search" ? "search" : "answer";
  if (!question) return res.status(400).json({ error: "請輸入問題。" });

  try {
    const who = await learnUser(req.headers, mode === "search" ? "learn-search" : "tutor", mode === "search" ? 120 : 15);
    const hits = search(question);
    const passages = hits.map((h, i) => ({
      n: i + 1, kind: h.kind, id: h.id, title: h.title, ref: h.ref,
      text: h.text.length > 1400 ? h.text.slice(0, 1400) + "…" : h.text,
    }));
    const available = aiConfigured();
    // Unlimited for admins and accounts an admin allowed (users/{uid}.canAI); everyone else gets a few
    // answers while OPEN_ACCESS is on, and none after that.
    const trusted = who.admin || who.canAI;
    const allowed = trusted || OPEN_ACCESS;
    if (mode === "search" || !available || !allowed) {
      return res.status(200).json({ passages, aiAvailable: available && allowed, aiNotAllowed: available && !allowed });
    }
    if (!passages.length) {
      return res.status(200).json({ passages, aiAvailable: true, answer: "筆記裡找不到和這個問題相關的段落。換個說法，或加上蟲名再問一次。" });
    }
    const context = passages.map(p => `[${p.n}] ${p.title}\n${p.text}`).join("\n\n");
    if (!trusted) {
      try {
        const me = who.pass || who.uid;
        rateLimit(me, "ai-minute", PER_MINUTE);
        rateLimit(me, "ai-day", PER_DAY, DAY);
        if (who.guest) rateLimit(who.uid, "ai-day-address", PER_ADDRESS_A_DAY, DAY);
      } catch (e) {
        if (!(e instanceof HttpError)) throw e;
        return res.status(200).json({ passages, aiAvailable: true, aiError: `問得太快或今天問得太多了（每分鐘 ${PER_MINUTE} 題、每天 ${PER_DAY} 題）。下面先列出最相關的筆記段落。` });
      }
    }
    let answer = "";
    try {
      answer = await generate(SYSTEM, `筆記段落：\n${context}\n\n學生的問題：${question}`);
    } catch (e: any) {
      // Keep the passages useful even when the language model fails; log the raw error for the admin.
      console.error("[tutor] language model failed:", String(e?.message || e).slice(0, 500));
      const msg = String(e?.message || e);
      const why = overQuota(e) ? "AI 的使用額度暫時用完了，請過幾分鐘再試；如果是當天的額度用完，下午 3 到 4 點會恢復。"
        : /API key|PERMISSION_DENIED|401|403/i.test(msg) ? "AI 金鑰設定有問題，請通知管理員。"
        : "AI 暫時無法回答。";
      return res.status(200).json({ passages, aiAvailable: true, aiError: `${why}下面先列出最相關的筆記段落。` });
    }
    return res.status(200).json({ passages, aiAvailable: true, answer: answer || "（沒有產生回答）" });
  } catch (error: any) {
    return sendError(res, error);
  }
}
