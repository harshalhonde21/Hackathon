/**
 * Seeds the demo cluster. Safe to re-run: it wipes the SpareNear tables first.
 * Run with: npm run db:seed
 */
import { prisma } from "../src/db.js";
import { findBroadcastTargets } from "../src/lib/search.js";
import { buildKeys, emptyFields, normPartNumber, type PartFields } from "../src/lib/parts.js";
import { travelMinutes } from "../src/lib/geo.js";
import { understandQuery } from "../src/lib/understand.js";
import { BUSINESSES, FIXED_STOCK, PAST_REQUESTS, buildCatalogue } from "./seed-data.js";

// Deterministic random numbers so every seed gives the same data.
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(2027);
const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)];
const between = (a: number, b: number) => a + Math.floor(rand() * (b - a + 1));
const daysAgo = (d: number, extraHours = 0) => new Date(Date.now() - d * 86_400_000 - extraHours * 3_600_000);

async function main() {
  console.log("Clearing old data...");
  await prisma.response.deleteMany();
  await prisma.requestTarget.deleteMany();
  await prisma.request.deleteMany();
  await prisma.inventory.deleteMany();
  await prisma.part.deleteMany();
  await prisma.business.deleteMany();

  console.log("Creating businesses...");
  const biz = new Map<string, { id: string; type: string; lat: number; lng: number }>();
  for (const [i, b] of BUSINESSES.entries()) {
    const { key, ...data } = b;
    // Staggered join dates keep the list order of seed-data.ts (first = demo factory).
    const created = await prisma.business.create({ data: { ...data, createdAt: new Date(daysAgo(30).getTime() + i * 60_000) } });
    biz.set(key, created);
  }

  console.log("Creating part catalogue...");
  const catalogue = buildCatalogue();
  const partIds = new Map<string, { id: string; basePrice: number; category: string }>();
  for (const p of catalogue) {
    const fields: PartFields = { ...emptyFields(p.fields.category), ...p.fields, brand: p.brand, partNumber: p.partNumber };
    const keys = buildKeys(fields, "stock");
    const norm = normPartNumber(p.partNumber);
    const equivKey = keys.equivKey ?? keys.familyKey ?? `PN-${norm}`;
    const part = await prisma.part.create({
      data: {
        category: p.fields.category,
        brand: p.brand,
        partNumber: p.partNumber,
        partNumberNorm: norm,
        name: keys.label,
        equivKey,
        familyKey: keys.familyKey ?? equivKey,
        specs: keys.specs,
      },
    });
    partIds.set(`${p.brand}|${p.partNumber}`, { id: part.id, basePrice: p.basePrice, category: p.fields.category });
  }

  console.log("Placing stock...");
  const taken = new Set<string>();
  let lines = 0;
  const addStock = async (businessId: string, partKey: string, qty: number, condition: "NEW" | "USED" | "REFURBISHED", isSurplus: boolean, ageDays: number) => {
    const part = partIds.get(partKey);
    if (!part) throw new Error(`Unknown seed part ${partKey}`);
    const k = `${businessId}|${part.id}|${condition}`;
    if (taken.has(k)) return;
    taken.add(k);
    const factor = condition === "NEW" ? 1 : condition === "USED" ? 0.45 : 0.65;
    const markup = 0.9 + rand() * 0.25;
    await prisma.inventory.create({
      data: {
        businessId,
        partId: part.id,
        qty,
        condition,
        isSurplus,
        price: Math.round(part.basePrice * factor * markup),
        binLocation: rand() < 0.6 ? `R${between(1, 9)}-S${between(1, 6)}` : null,
        createdAt: daysAgo(ageDays + 20),
        updatedAt: daysAgo(ageDays, between(0, 8)),
      },
    });
    lines++;
  };

  for (const s of FIXED_STOCK) {
    await addStock(biz.get(s.business)!.id, `${s.brand}|${s.partNumber}`, s.qty, s.condition ?? "NEW", s.surplus ?? false, s.daysAgo);
  }

  const keys = [...partIds.keys()];
  // Dealers focus on categories; repair shops hold used and reconditioned parts.
  const DEALER_FOCUS: Record<string, string[]> = {
    gbh: ["BEARING", "OIL_SEAL"],
    iit: ["BEARING", "V_BELT", "OIL_SEAL", "PROX_SENSOR"],
    hpt: ["BEARING", "V_BELT", "OIL_SEAL"],
    cap: ["PROX_SENSOR", "SOLENOID_VALVE", "CONTACTOR"],
    bis: ["BEARING", "V_BELT", "CONTACTOR", "SOLENOID_VALVE", "OIL_SEAL"],
  };
  for (const b of BUSINESSES) {
    const id = biz.get(b.key)!.id;
    if (b.type === "DEALER") {
      const focus = DEALER_FOCUS[b.key];
      const pool = keys.filter((k) => focus.includes(partIds.get(k)!.category));
      for (let i = 0; i < 34; i++) await addStock(id, pick(pool), between(4, 60), "NEW", false, between(0, 25));
    } else if (b.type === "REPAIR_SHOP") {
      const pool = keys.filter((k) => ["BEARING", "CONTACTOR", "PROX_SENSOR", "SOLENOID_VALVE", "V_BELT"].includes(partIds.get(k)!.category));
      for (let i = 0; i < 12; i++) await addStock(id, pick(pool), between(1, 8), rand() < 0.5 ? "USED" : "REFURBISHED", false, between(1, 40));
    } else {
      // Factories: a few spares, often idle surplus from replaced machines.
      for (let i = 0; i < 7; i++) await addStock(id, pick(keys), between(1, 10), "NEW", rand() < 0.6, between(2, 60));
    }
  }
  console.log(`  ${lines} stock lines`);

  console.log("Creating past urgent requests...");
  for (const r of PAST_REQUESTS) {
    const requester = biz.get(r.requester)!;
    const u = await understandQuery(r.query);
    const radiusKm = 35;
    const targets = await findBroadcastTargets(u, { requesterId: requester.id, lat: requester.lat, lng: requester.lng, radiusKm, qtyNeeded: r.qty });
    const createdAt = r.outcome === "OPEN" ? new Date(Date.now() - between(8, 40) * 60_000) : daysAgo(r.daysAgo, between(1, 9));

    const request = await prisma.request.create({
      data: {
        requesterId: requester.id,
        rawQuery: r.query,
        parsed: JSON.parse(JSON.stringify(u)),
        partLabel: u.label,
        category: u.category,
        equivKey: u.equivKey,
        familyKey: u.familyKey,
        qtyNeeded: r.qty,
        urgency: r.urgency,
        radiusKm,
        downtimeCostPerHour: r.cost,
        status: r.outcome,
        createdAt,
        targets: { create: targets.map((t) => ({ ...t, seenAt: r.outcome === "OPEN" ? null : createdAt, createdAt })) },
      },
    });

    // Suppliers with listed stock answer first; others sometimes.
    const responders = targets
      .filter((t) => t.hasListedStock || rand() < 0.3)
      .sort((a, b) => Number(b.hasListedStock) - Number(a.hasListedStock) || a.distanceKm - b.distanceKm)
      .slice(0, r.outcome === "OPEN" ? 0 : between(2, 4));
    const responseIds: { id: string; at: Date }[] = [];
    for (const t of responders) {
      const at = new Date(createdAt.getTime() + between(4, 45) * 60_000);
      const resp = await prisma.response.create({
        data: {
          requestId: request.id,
          supplierId: t.businessId,
          qty: r.qty,
          price: null,
          etaMinutes: travelMinutes(t.distanceKm) + between(10, 40),
          condition: "NEW",
          note: t.hasListedStock ? "In stock, can send now." : "Can arrange from our godown.",
          createdAt: at,
        },
      });
      responseIds.push({ id: resp.id, at });
    }

    if (r.outcome === "FULFILLED" && responseIds.length) {
      const chosen = responseIds[0];
      const fulfilledAt = new Date(chosen.at.getTime() + between(5, 50) * 60_000);
      await prisma.response.update({ where: { id: chosen.id }, data: { status: "ACCEPTED" } });
      await prisma.response.updateMany({ where: { requestId: request.id, id: { not: chosen.id } }, data: { status: "DECLINED" } });
      // Part sent soon after, and received about when the shop promised.
      const eta = (await prisma.response.findUniqueOrThrow({ where: { id: chosen.id } })).etaMinutes;
      const dispatchedAt = new Date(fulfilledAt.getTime() + between(3, 15) * 60_000);
      const receivedAt = new Date(fulfilledAt.getTime() + Math.round(eta * (0.8 + rand() * 0.5)) * 60_000);
      await prisma.request.update({ where: { id: request.id }, data: { fulfilledAt, dispatchedAt, receivedAt, acceptedResponseId: chosen.id } });
    } else if (r.outcome === "FULFILLED") {
      await prisma.request.update({ where: { id: request.id }, data: { status: "CANCELLED" } });
    }
  }

  const counts = {
    businesses: await prisma.business.count(),
    parts: await prisma.part.count(),
    stockLines: await prisma.inventory.count(),
    requests: await prisma.request.count(),
    responses: await prisma.response.count(),
  };
  console.log("Seed complete:", counts);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
