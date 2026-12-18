import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { prisma } from "../db.js";
import { aiEnabled } from "../lib/ai.js";
import { NAGPUR_CENTRE, haversineKm } from "../lib/geo.js";
import { fileToDataUrl, HttpError, parseQuery } from "../lib/http.js";
import { searchStock } from "../lib/search.js";
import { understandPhoto, understandQuery, type Understanding } from "../lib/understand.js";

export const searchRouter = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024 } });

const SearchParams = z.object({
  q: z.string().trim().min(1).max(300),
  businessId: z.string().optional(),
  lat: z.coerce.number().optional(),
  lng: z.coerce.number().optional(),
  radiusKm: z.coerce.number().min(1).max(200).default(30),
  qty: z.coerce.number().int().min(1).max(10000).default(1),
  condition: z.enum(["NEW", "USED", "REFURBISHED"]).optional(),
});

async function resolveOrigin(businessId?: string, lat?: number, lng?: number) {
  if (lat !== undefined && lng !== undefined && !Number.isNaN(lat) && !Number.isNaN(lng)) return { lat, lng, label: "Your location" };
  if (businessId) {
    const b = await prisma.business.findUnique({ where: { id: businessId } });
    if (b) return { lat: b.lat, lng: b.lng, label: b.name };
  }
  return { ...NAGPUR_CENTRE, label: "Nagpur city centre" };
}

async function respond(u: Understanding, p: z.infer<typeof SearchParams> | Omit<z.infer<typeof SearchParams>, "q">) {
  const origin = await resolveOrigin(p.businessId, p.lat, p.lng);
  const results = await searchStock(u, {
    lat: origin.lat,
    lng: origin.lng,
    radiusKm: p.radiusKm,
    qtyNeeded: p.qty,
    excludeBusinessId: p.businessId,
    condition: p.condition ?? null,
  });
  // How many suppliers an urgent broadcast would reach right now.
  const others = await prisma.business.findMany({
    where: { type: { in: ["DEALER", "REPAIR_SHOP"] }, ...(p.businessId ? { id: { not: p.businessId } } : {}) },
    select: { id: true, lat: true, lng: true },
  });
  const reachableIds = others.filter((b) => haversineKm(origin.lat, origin.lng, b.lat, b.lng) <= p.radiusKm).map((b) => b.id);
  const reachable = reachableIds.length;
  const stockIds = new Set(results.filter((r) => r.matchLevel !== "RELATED").map((r) => r.business.id));
  const withStock = stockIds.size;
  // Each shop counted once: who an urgent request would actually reach.
  const broadcastTotal = new Set([...reachableIds, ...stockIds]).size;
  return {
    understanding: u,
    origin,
    radiusKm: p.radiusKm,
    aiEnabled: aiEnabled(),
    summary: {
      total: results.length,
      exactOrEquivalent: results.filter((r) => r.matchLevel === "EXACT" || r.matchLevel === "EQUIVALENT").length,
      suppliersWithStock: withStock,
      broadcastReach: reachable,
      broadcastTotal,
      nearestKm: results.length ? Math.min(...results.map((r) => r.distanceKm)) : null,
    },
    results,
  };
}

searchRouter.get("/", async (req, res) => {
  const p = parseQuery(SearchParams, req);
  const u = await understandQuery(p.q);
  res.json(await respond(u, p));
});

searchRouter.post("/photo", upload.single("image"), async (req, res) => {
  if (!req.file) throw new HttpError(400, "Please choose a photo.");
  if (!req.file.mimetype.startsWith("image/")) throw new HttpError(400, "Please choose a photo (JPG or PNG).");
  if (!aiEnabled()) throw new HttpError(503, "Photo search is not available right now. Please type the part name or number.");
  const p = SearchParams.omit({ q: true }).parse(req.body ?? {});
  const u = await understandPhoto(fileToDataUrl(req.file), typeof req.body?.hint === "string" ? req.body.hint : undefined);
  if (!u) throw new HttpError(502, "We could not read the photo. Take a clearer, closer picture of the part or its label, or type it instead.");
  res.json(await respond(u, p));
});
