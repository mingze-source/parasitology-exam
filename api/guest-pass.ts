import { guestUser, HttpError, rateLimit } from "./_lib/auth.js";
import { fromOwnPage, newPass } from "./_lib/guestPass.js";
import { refuseRobots, sendError } from "./_lib/learnAccess.js";

// Vercel serverless function: POST /api/guest-pass
// Gives a visitor of the site's own pages a pass for the learning-zone API, as a cookie. Only while OPEN_ACCESS is on.
export default async function handler(req: any, res: any) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }
  try {
    refuseRobots(req.headers);
    const guest = guestUser(req.headers);
    if (!guest) throw new HttpError(401, "Sign-in required.");
    if (!fromOwnPage(req.headers)) throw new HttpError(403, "Not allowed from here.");
    rateLimit(guest.uid, "guest-pass", 120); // a whole classroom can share one address
    res.setHeader("Set-Cookie", newPass());
    return res.status(204).end();
  } catch (error: any) {
    return sendError(res, error);
  }
}
