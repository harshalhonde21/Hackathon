import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { HttpError, parseBody, parseQuery } from "../lib/http.js";
import { findBroadcastTargets } from "../lib/search.js";
import { understandQuery } from "../lib/understand.js";

export const requestsRouter = Router();

const CreateRequest = z.object({
  requesterId: z.string().min(1),
  query: z.string().trim().min(1).max(300),
  qtyNeeded: z.number().int().min(1).max(10000).default(1),
  urgency: z.enum(["CRITICAL", "HIGH", "NORMAL"]).default("HIGH"),
  radiusKm: z.number().min(1).max(200).default(30),
  downtimeCostPerHour: z.number().int().min(0).max(100_000_000).default(25000),
  note: z.string().trim().max(500).optional(),
});

const requestInclude = {
  requester: true,
  responses: { include: { supplier: true }, orderBy: { createdAt: "asc" as const } },
  targets: { include: { business: { select: { id: true, name: true, type: true, area: true } } }, orderBy: { distanceKm: "asc" as const } },
};

requestsRouter.post("/", async (req, res) => {
  const body = parseBody(CreateRequest, req);
  const requester = await prisma.business.findUnique({ where: { id: body.requesterId } });
  if (!requester) throw new HttpError(404, "Requesting business not found.");

  const u = await understandQuery(body.query);
  const targets = await findBroadcastTargets(u, {
    requesterId: requester.id,
    lat: requester.lat,
    lng: requester.lng,
    radiusKm: body.radiusKm,
    qtyNeeded: body.qtyNeeded,
  });

  const request = await prisma.request.create({
    data: {
      requesterId: requester.id,
      rawQuery: body.query,
      parsed: JSON.parse(JSON.stringify(u)),
      partLabel: u.label,
      category: u.category,
      equivKey: u.equivKey,
      familyKey: u.familyKey,
      qtyNeeded: body.qtyNeeded,
      urgency: body.urgency,
      radiusKm: body.radiusKm,
      downtimeCostPerHour: body.downtimeCostPerHour,
      note: body.note,
      targets: { create: targets },
    },
    include: requestInclude,
  });
  res.status(201).json(request);
});

requestsRouter.get("/", async (req, res) => {
  const { requesterId, status } = parseQuery(
    z.object({ requesterId: z.string().optional(), status: z.enum(["OPEN", "FULFILLED", "CANCELLED"]).optional() }),
    req,
  );
  const list = await prisma.request.findMany({
    where: { ...(requesterId ? { requesterId } : {}), ...(status ? { status } : {}) },
    include: { requester: true, _count: { select: { responses: true, targets: true } } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  res.json(list);
});

requestsRouter.get("/:id", async (req, res) => {
  const r = await prisma.request.findUnique({ where: { id: req.params.id }, include: requestInclude });
  if (!r) throw new HttpError(404, "Request not found.");
  res.json(r);
});

const CreateResponse = z.object({
  supplierId: z.string().min(1),
  qty: z.number().int().min(1).max(10000),
  price: z.number().min(0).nullable().optional(),
  etaMinutes: z.number().int().min(1).max(60 * 24 * 14),
  condition: z.enum(["NEW", "USED", "REFURBISHED"]).default("NEW"),
  partOffered: z.string().trim().max(200).optional(),
  note: z.string().trim().max(500).optional(),
});

requestsRouter.post("/:id/responses", async (req, res) => {
  const body = parseBody(CreateResponse, req);
  const request = await prisma.request.findUnique({ where: { id: req.params.id } });
  if (!request) throw new HttpError(404, "Request not found.");
  if (request.status !== "OPEN") throw new HttpError(409, "This request is already closed.");
  if (request.requesterId === body.supplierId) throw new HttpError(400, "This is your own request, so you cannot reply to it.");
  const supplier = await prisma.business.findUnique({ where: { id: body.supplierId } });
  if (!supplier) throw new HttpError(404, "Supplier not found.");

  const response = await prisma.response.upsert({
    where: { requestId_supplierId: { requestId: request.id, supplierId: supplier.id } },
    create: { requestId: request.id, supplierId: supplier.id, qty: body.qty, price: body.price ?? null, etaMinutes: body.etaMinutes, condition: body.condition, partOffered: body.partOffered, note: body.note },
    update: { qty: body.qty, price: body.price ?? null, etaMinutes: body.etaMinutes, condition: body.condition, partOffered: body.partOffered, note: body.note, status: "OFFERED" },
    include: { supplier: true },
  });
  res.status(201).json(response);
});

requestsRouter.post("/:id/accept", async (req, res) => {
  const { responseId } = parseBody(z.object({ responseId: z.string().min(1) }), req);
  const request = await prisma.request.findUnique({ where: { id: req.params.id } });
  if (!request) throw new HttpError(404, "Request not found.");
  if (request.status !== "OPEN") throw new HttpError(409, "This request is already closed.");
  const response = await prisma.response.findFirst({ where: { id: responseId, requestId: request.id } });
  if (!response) throw new HttpError(404, "Offer not found for this request.");

  await prisma.$transaction(async (tx) => {
    await tx.response.update({ where: { id: response.id }, data: { status: "ACCEPTED" } });
    await tx.response.updateMany({ where: { requestId: request.id, id: { not: response.id } }, data: { status: "DECLINED" } });
    await tx.request.update({ where: { id: request.id }, data: { status: "FULFILLED", fulfilledAt: new Date(), acceptedResponseId: response.id } });

    // Reduce the supplier's listed stock so search stays truthful.
    const keys = [request.equivKey, request.familyKey].filter(Boolean) as string[];
    if (keys.length) {
      const stock = await tx.inventory.findFirst({
        where: { businessId: response.supplierId, qty: { gt: 0 }, part: { OR: [{ equivKey: { in: keys } }, { familyKey: { in: keys } }] } },
        orderBy: { qty: "desc" },
      });
      if (stock) await tx.inventory.update({ where: { id: stock.id }, data: { qty: Math.max(0, stock.qty - response.qty) } });
    }
  });

  const updated = await prisma.request.findUnique({ where: { id: request.id }, include: requestInclude });
  res.json(updated);
});

requestsRouter.post("/:id/cancel", async (req, res) => {
  const request = await prisma.request.findUnique({ where: { id: req.params.id } });
  if (!request) throw new HttpError(404, "Request not found.");
  if (request.status !== "OPEN") throw new HttpError(409, "This request is already closed.");
  const updated = await prisma.request.update({ where: { id: request.id }, data: { status: "CANCELLED" }, include: requestInclude });
  res.json(updated);
});

/** The chosen shop says the part is on the way. */
requestsRouter.post("/:id/dispatch", async (req, res) => {
  const { supplierId } = parseBody(z.object({ supplierId: z.string().min(1) }), req);
  const request = await prisma.request.findUnique({ where: { id: req.params.id }, include: { responses: true } });
  if (!request) throw new HttpError(404, "Request not found.");
  const accepted = request.responses.find((r) => r.id === request.acceptedResponseId);
  if (request.status !== "FULFILLED" || !accepted) throw new HttpError(409, "No shop has been chosen for this request yet.");
  if (accepted.supplierId !== supplierId) throw new HttpError(403, "Only the chosen shop can mark this as sent.");
  if (request.receivedAt) throw new HttpError(409, "The part has already been received.");
  const updated = await prisma.request.update({
    where: { id: request.id },
    data: { dispatchedAt: request.dispatchedAt ?? new Date() },
    include: requestInclude,
  });
  res.json(updated);
});

/** The factory has the part in hand and the machine can run again. */
requestsRouter.post("/:id/received", async (req, res) => {
  const request = await prisma.request.findUnique({ where: { id: req.params.id } });
  if (!request) throw new HttpError(404, "Request not found.");
  if (request.status !== "FULFILLED") throw new HttpError(409, "Choose a shop first.");
  if (request.receivedAt) throw new HttpError(409, "You already marked this part as received.");
  const now = new Date();
  const updated = await prisma.request.update({
    where: { id: request.id },
    // If the shop forgot to press "sent", count it as sent now.
    data: { receivedAt: now, dispatchedAt: request.dispatchedAt ?? now },
    include: requestInclude,
  });
  res.json(updated);
});
