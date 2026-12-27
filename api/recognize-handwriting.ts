import { recognizeInk } from "./_lib/inputTools.js";
import { HttpError } from "./_lib/auth.js";
import { learnUser } from "./_lib/learnAccess.js";

// Vercel serverless function: POST /api/recognize-handwriting
// Header: Authorization: Bearer <Firebase ID token of an approved user>, or a guest pass while OPEN_ACCESS is on
// Body: { ink: { width, height, strokes: [[xs], [ys], [ts]][] }, language: "en" | "zh_TW" }
// Returns: { candidates: string[] }
export default async function handler(req: any, res: any) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  let body = req.body;
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch { body = {}; }
  }

  try {
    await learnUser(req.headers, "handwriting", 300); // one 50-question exam needs about 100 requests
    const candidates = await recognizeInk(body);
    return res.status(200).json({ candidates });
  } catch (error: any) {
    if (error instanceof HttpError) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error("Error in /api/recognize-handwriting:", error);
    return res.status(502).json({ error: error?.message || "Recognition failed." });
  }
}
