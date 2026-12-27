// Server-side proxy to Google's handwriting input engine.
// The browser normally calls the engine directly; this is the fallback path.

const INPUT_TOOLS_URL =
  "https://inputtools.google.com/request?ime=handwriting&app=mobilesearch&cs=1&oe=UTF-8";

const ALLOWED_LANGUAGES = new Set(["en", "zh_TW"]);
const MAX_STROKES = 300;
const MAX_POINTS = 20000;

export async function recognizeInk(body: any): Promise<string[]> {
  const ink = body?.ink;
  const language = body?.language;

  if (!ALLOWED_LANGUAGES.has(language)) {
    throw new Error("Unsupported language.");
  }
  if (!ink || !Array.isArray(ink.strokes) || ink.strokes.length === 0) {
    throw new Error("No strokes provided.");
  }
  if (ink.strokes.length > MAX_STROKES) {
    throw new Error("Too many strokes.");
  }

  let points = 0;
  const strokes = ink.strokes.map((s: any) => {
    if (!Array.isArray(s) || s.length < 2) throw new Error("Invalid stroke.");
    const [xs, ys, ts] = s;
    if (!Array.isArray(xs) || !Array.isArray(ys) || xs.length !== ys.length) {
      throw new Error("Invalid stroke.");
    }
    points += xs.length;
    const nums = (arr: any[]) => arr.map(Number);
    const stroke = [nums(xs), nums(ys), Array.isArray(ts) ? nums(ts) : []];
    if (stroke.some(part => part.some(n => !Number.isFinite(n)))) throw new Error("Invalid stroke.");
    return stroke;
  });
  if (points > MAX_POINTS) throw new Error("Too many points.");

  const res = await fetch(INPUT_TOOLS_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      options: "enable_pre_space",
      requests: [
        {
          writing_guide: {
            writing_area_width: Math.round(Number(ink.width) || 300),
            writing_area_height: Math.round(Number(ink.height) || 144),
          },
          ink: strokes,
          language,
        },
      ],
    }),
  });
  if (!res.ok) throw new Error(`Handwriting engine HTTP ${res.status}`);

  const data: any = await res.json();
  if (!Array.isArray(data) || data[0] !== "SUCCESS") {
    throw new Error("Handwriting engine returned an error.");
  }
  const candidates = data?.[1]?.[0]?.[1];
  return Array.isArray(candidates) ? candidates.filter((c: any) => typeof c === "string") : [];
}
