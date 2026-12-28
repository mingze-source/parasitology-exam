import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import dotenv from "dotenv";
import handwritingHandler from "./api/recognize-handwriting.js";
import guestPassHandler from "./api/guest-pass.js";
import learnHandler from "./api/learn.js";
import learnPhotosHandler from "./api/learn-photos.js";
import tutorHandler from "./api/tutor.js";
import secondOpinionHandler from "./api/second-opinion.js";
import drivePhotoHandler from "./api/drive-photo.js";

// Local development / self-hosted server.
// On Vercel, /api/* routes are served by the files in api/ instead.

dotenv.config({ path: [".env.local", ".env"] });

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: "2mb" }));

// Handwriting recognition proxy (fallback when the browser can't reach the engine directly)
app.post("/api/recognize-handwriting", (req, res) => handwritingHandler(req, res));

// The learning-zone files are only readable through /api/learn (never as static files)
app.use("/content", (_req, res) => { res.status(404).end(); });

// Learning zone: notes, questions and images for approved users; AI tutor
app.post("/api/guest-pass", (req, res) => guestPassHandler(req, res));
app.get("/api/learn", (req, res) => learnHandler(req, res));
app.get("/api/learn-photos", (req, res) => learnPhotosHandler(req, res));
app.post("/api/tutor", (req, res) => tutorHandler(req, res));
app.all("/api/second-opinion", (req, res) => secondOpinionHandler(req, res));
app.post("/api/drive-photo", (req, res) => drivePhotoHandler(req, res));

// Serve frontend assets
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*all", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
