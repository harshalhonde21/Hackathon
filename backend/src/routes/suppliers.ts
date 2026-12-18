import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { prisma } from "../db.js";
import { aiEnabled } from "../lib/ai.js";
import { fileToDataUrl, HttpError, parseBody, parseQuery } from "../lib/http.js";
import { previewImage, previewSheet, upsertStock } from "../lib/importer.js";
import { CATEGORIES, emptyFields, parseWithRules } from "../lib/parts.js";
import { understandQuery } from "../lib/understand.js";

/* ------------------------------ Businesses ------------------------------- */

export const businessesRouter = Router();

businessesRouter.get("/", async (_req, res) => {
  const list = await prisma.business.findMany({
    orderBy: [{ type: "asc" }, { createdAt: "asc" }],
    include: { _count: { select: { inventory: true } } },
  });
  res.json(list);
});

businessesRouter.get("/:id", async (req, res) => {
  const b = await prisma.business.findUnique({ where: { id: req.params.id }, include: { _count: { select: { inventory: true, requests: true, responses: true } } } });
  if (!b) throw new HttpError(404, "Business not found.");
  res.json(b);
});

const NewBusiness = z.object({
  name: z.string().trim().min(2).max(120),
  type: z.enum(["FACTORY", "DEALER", "REPAIR_SHOP"]),
  area: z.string().trim().min(2).max(80),
  address: z.string().trim().min(2).max(200),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  phone: z.string().trim().regex(/^\+?[0-9 ]{8,16}$/, "Enter a valid phone number"),
  contactName: z.string().trim().min(2).max(80),
});

businessesRouter.post("/", async (req, res) => {
  const body = parseBody(NewBusiness, req);
  const b = await prisma.business.create({ data: { ...body, verified: false, responseRate: 0.8, avgResponseMins: 30 } });
  res.status(201).json(b);
});

/** Urgent requests broadcast to this supplier. */
businessesRouter.get("/:id/inbox", async (req, res) => {
  const businessId = req.params.id;
  const since = new Date(Date.now() - 7 * 86_400_000);
  const targets = await prisma.requestTarget.findMany({
    where: { businessId, request: { OR: [{ status: "OPEN" }, { createdAt: { gte: since } }] } },
    include: {
      request: {
        include: {
          requester: true,
          responses: { where: { supplierId: businessId } },
          _count: { select: { responses: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  // Mark as seen the first time the inbox shows them.
  const unseen = targets.filter((t) => !t.seenAt).map((t) => t.requestId);
  if (unseen.length) await prisma.requestTarget.updateMany({ where: { businessId, requestId: { in: unseen } }, data: { seenAt: new Date() } });

  // Which of this supplier's stock items match each request.
  const keys = [...new Set(targets.flatMap((t) => [t.request.equivKey, t.request.familyKey]).filter(Boolean) as string[])];
  const myStock = keys.length
    ? await prisma.inventory.findMany({
        where: { businessId, qty: { gt: 0 }, part: { OR: [{ equivKey: { in: keys } }, { familyKey: { in: keys } }] } },
        include: { part: true },
      })
    : [];

  res.json(
    targets.map((t) => ({
      ...t,
      isNew: !t.seenAt,
      myResponse: t.request.responses[0] ?? null,
      matchingStock: myStock.filter((s) => s.part.equivKey === t.request.equivKey || (t.request.familyKey && s.part.familyKey === t.request.familyKey)),
    })),
  );
});

/* ------------------------------- Inventory ------------------------------- */

export const inventoryRouter = Router();

inventoryRouter.get("/", async (req, res) => {
  const { businessId } = parseQuery(z.object({ businessId: z.string().min(1) }), req);
  const rows = await prisma.inventory.findMany({ where: { businessId }, include: { part: true }, orderBy: [{ isSurplus: "desc" }, { updatedAt: "desc" }] });
  res.json(rows);
});

const AddItem = z.object({
  businessId: z.string().min(1),
  text: z.string().trim().min(2).max(200),
  brand: z.string().trim().max(60).optional(),
  qty: z.number().int().min(0).max(100000),
  price: z.number().min(0).nullable().optional(),
  condition: z.enum(["NEW", "USED", "REFURBISHED"]).default("NEW"),
  isSurplus: z.boolean().default(false),
  binLocation: z.string().trim().max(60).nullable().optional(),
});

/** Add one item by typing it, e.g. "SKF 6205-2RS1, 12 pcs". */
inventoryRouter.post("/", async (req, res) => {
  const body = parseBody(AddItem, req);
  const u = await understandQuery(body.text);
  const fields = u.fields ?? parseWithRules(body.text).fields;
  if (body.brand) fields.brand = body.brand;
  // Typed text without a recognisable designation is stored as-is.
  if (!fields.partNumber && u.category === "OTHER") fields.partNumber = body.text;
  if (u.source === "catalogue") {
    const part = await prisma.part.findFirst({ where: { partNumberNorm: u.partNumberNorm ?? "", ...(u.brand ? { brand: u.brand } : {}) }, orderBy: { createdAt: "asc" } });
    if (part) {
      const inv = await prisma.inventory.upsert({
        where: { businessId_partId_condition: { businessId: body.businessId, partId: part.id, condition: body.condition } },
        create: { businessId: body.businessId, partId: part.id, condition: body.condition, qty: body.qty, price: body.price ?? null, isSurplus: body.isSurplus, binLocation: body.binLocation ?? null },
        update: { qty: body.qty, price: body.price ?? null, isSurplus: body.isSurplus, binLocation: body.binLocation ?? null },
        include: { part: true },
      });
      return void res.status(201).json(inv);
    }
  }
  const result = await upsertStock(body.businessId, [
    { fields, qty: body.qty, price: body.price ?? null, condition: body.condition, isSurplus: body.isSurplus, binLocation: body.binLocation ?? null },
  ]);
  if (result.skipped.length) throw new HttpError(422, "We could not understand that part. Please type the number written on it, or its size.");
  res.status(201).json(result);
});

const PatchItem = z.object({
  qty: z.number().int().min(0).max(100000).optional(),
  price: z.number().min(0).nullable().optional(),
  isSurplus: z.boolean().optional(),
  binLocation: z.string().trim().max(60).nullable().optional(),
});

inventoryRouter.patch("/:id", async (req, res) => {
  const body = parseBody(PatchItem, req);
  const item = await prisma.inventory.update({ where: { id: req.params.id }, data: body, include: { part: true } }).catch(() => null);
  if (!item) throw new HttpError(404, "Stock item not found.");
  res.json(item);
});

inventoryRouter.delete("/:id", async (req, res) => {
  const deleted = await prisma.inventory.delete({ where: { id: req.params.id } }).catch(() => null);
  if (!deleted) throw new HttpError(404, "Stock item not found.");
  res.status(204).end();
});

/* -------------------------------- Import --------------------------------- */

export const importRouter = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

importRouter.post("/preview", upload.single("file"), async (req, res) => {
  const file = req.file;
  if (!file) throw new HttpError(400, "Please choose a file.");
  const name = file.originalname.toLowerCase();
  if (file.mimetype.startsWith("image/")) {
    if (!aiEnabled()) throw new HttpError(503, "Photo upload is not available right now. Please upload an Excel or CSV file.");
    const out = await previewImage(fileToDataUrl(file));
    if (!out) throw new HttpError(502, "We could not read the photo. Take a clear, well-lit picture of the page.");
    return void res.json({ ...out, source: "photo" });
  }
  if (/\.(xlsx|xls|csv|ods|tsv|txt)$/.test(name)) {
    const out = await previewSheet(file.buffer);
    if (out.rows.length === 0) throw new HttpError(422, "We could not find any items in that file.");
    return void res.json({ ...out, source: "sheet" });
  }
  throw new HttpError(400, "Please upload an Excel or CSV file, or a photo (JPG/PNG) of your stock book.");
});

const FieldsShape = z
  .object({ category: z.enum(CATEGORIES as [string, ...string[]]) })
  .passthrough();

const CommitBody = z.object({
  businessId: z.string().min(1),
  rows: z
    .array(
      z.object({
        fields: FieldsShape,
        qty: z.number().int().min(0).max(100000),
        price: z.number().min(0).nullable(),
        condition: z.enum(["NEW", "USED", "REFURBISHED"]),
        isSurplus: z.boolean(),
        binLocation: z.string().nullable(),
      }),
    )
    .min(1)
    .max(500),
});

importRouter.post("/commit", async (req, res) => {
  const body = parseBody(CommitBody, req);
  const business = await prisma.business.findUnique({ where: { id: body.businessId } });
  if (!business) throw new HttpError(404, "Business not found.");
  const result = await upsertStock(
    business.id,
    body.rows.map((r) => ({ ...r, fields: { ...emptyFields(r.fields.category as never), ...(r.fields as object) } as never })),
  );
  res.json(result);
});
