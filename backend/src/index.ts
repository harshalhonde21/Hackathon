import "dotenv/config";
import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import { MulterError } from "multer";
import { prisma } from "./db.js";
import { AI_MODEL, aiEnabled } from "./lib/ai.js";
import { HttpError } from "./lib/http.js";
import { requestsRouter } from "./routes/requests.js";
import { searchRouter } from "./routes/search.js";
import { statsRouter } from "./routes/stats.js";
import { businessesRouter, importRouter, inventoryRouter } from "./routes/suppliers.js";

const app = express();
const origins = (process.env.CORS_ORIGIN ?? "http://localhost:3000").split(",").map((s) => s.trim());

app.use(cors({ origin: origins }));
app.use(express.json({ limit: "2mb" }));

app.get("/api/health", async (_req, res) => {
  await prisma.$queryRaw`SELECT 1`;
  res.json({ ok: true, ai: aiEnabled(), model: aiEnabled() ? AI_MODEL : null });
});
app.get("/api/meta", (_req, res) => res.json({ aiEnabled: aiEnabled(), model: aiEnabled() ? AI_MODEL : null }));

app.use("/api/search", searchRouter);
app.use("/api/requests", requestsRouter);
app.use("/api/businesses", businessesRouter);
app.use("/api/inventory", inventoryRouter);
app.use("/api/import", importRouter);
app.use("/api/stats", statsRouter);

app.use((_req, res) => res.status(404).json({ error: "Not found" }));

// Express 5 forwards rejected promises from async handlers here.
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof HttpError) return void res.status(err.status).json({ error: err.message, details: err.details });
  if (err instanceof MulterError) return void res.status(400).json({ error: err.code === "LIMIT_FILE_SIZE" ? "File is too large." : err.message });
  if (err && typeof err === "object" && "name" in err && (err as { name: string }).name === "ZodError") {
    return void res.status(400).json({ error: "Some details are missing or wrong. Please check and try again.", details: (err as { issues?: unknown }).issues });
  }
  console.error(err);
  res.status(500).json({ error: "Something went wrong. Please try again." });
});

const port = Number(process.env.PORT ?? 4000);
app.listen(port, () => {
  console.log(`SpareNear API on http://localhost:${port}  (AI: ${aiEnabled() ? AI_MODEL : "off, rule-based fallback"})`);
});
