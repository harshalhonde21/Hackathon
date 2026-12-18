/**
 * Finds stock that can solve the need, nearby, and ranks it.
 */
import { prisma } from "../db.js";
import type { Prisma } from "../generated/prisma/client.js";
import { haversineKm, travelMinutes } from "./geo.js";
import { compatibilityNote, unspecifiedNote } from "./parts.js";
import type { Understanding } from "./understand.js";

export type MatchLevel = "EXACT" | "EQUIVALENT" | "COMPATIBLE" | "RELATED";

export interface SearchOptions {
  lat: number;
  lng: number;
  radiusKm: number;
  qtyNeeded?: number;
  excludeBusinessId?: string | null;
  condition?: "NEW" | "USED" | "REFURBISHED" | null;
}

export interface SearchResult {
  inventoryId: string;
  matchLevel: MatchLevel;
  note: string | null;
  score: number;
  distanceKm: number;
  travelMins: number;
  qty: number;
  condition: string;
  price: number | null;
  isSurplus: boolean;
  updatedAt: Date;
  part: { id: string; brand: string; partNumber: string; name: string; category: string; specs: unknown };
  business: {
    id: string;
    name: string;
    type: string;
    area: string;
    address: string;
    lat: number;
    lng: number;
    phone: string;
    contactName: string;
    verified: boolean;
    responseRate: number;
    avgResponseMins: number;
  };
}

const LEVEL_WEIGHT: Record<MatchLevel, number> = { EXACT: 40, EQUIVALENT: 36, COMPATIBLE: 18, RELATED: 5 };

function freshnessScore(updatedAt: Date): number {
  const days = (Date.now() - updatedAt.getTime()) / 86_400_000;
  if (days <= 7) return 10;
  if (days <= 30) return 6;
  return 2;
}

const inventoryInclude = { part: true, business: true } satisfies Prisma.InventoryInclude;

export async function searchStock(u: Understanding, opts: SearchOptions): Promise<SearchResult[]> {
  const keyFilters: Prisma.PartWhereInput[] = [];
  if (u.equivKey) keyFilters.push({ equivKey: u.equivKey });
  if (u.familyKey) keyFilters.push({ familyKey: u.familyKey });
  if (u.altKeys?.length) keyFilters.push({ equivKey: { in: u.altKeys } }, { familyKey: { in: u.altKeys } });

  const baseWhere: Prisma.InventoryWhereInput = {
    qty: { gt: 0 },
    ...(opts.excludeBusinessId ? { businessId: { not: opts.excludeBusinessId } } : {}),
    ...(opts.condition ? { condition: opts.condition } : {}),
  };

  let rows = keyFilters.length
    ? await prisma.inventory.findMany({ where: { ...baseWhere, part: { OR: keyFilters } }, include: inventoryInclude })
    : [];

  let textFallback = false;
  if (rows.length === 0) {
    // Nothing structurally equivalent: fall back to a plain text search.
    const words = u.query
      .split(/\s+/)
      .map((w) => w.replace(/[^\p{L}\p{N}\-]/gu, ""))
      .filter((w) => w.length >= 3)
      .slice(0, 6);
    if (words.length) {
      textFallback = true;
      rows = await prisma.inventory.findMany({
        where: {
          ...baseWhere,
          part: {
            OR: words.flatMap((w) => [
              { name: { contains: w, mode: "insensitive" as const } },
              { partNumber: { contains: w, mode: "insensitive" as const } },
            ]),
          },
        },
        include: inventoryInclude,
        take: 50,
      });
    }
  }

  const qtyNeeded = opts.qtyNeeded ?? 1;
  const results: SearchResult[] = [];
  for (const row of rows) {
    const distanceKm = haversineKm(opts.lat, opts.lng, row.business.lat, row.business.lng);
    if (distanceKm > opts.radiusKm) continue;

    let level: MatchLevel;
    let note: string | null = null;
    if (textFallback) {
      level = "RELATED";
      note = "The name matches. Call the shop to make sure it is the right part.";
    } else if (u.equivKey && row.part.equivKey === u.equivKey) {
      const samePart = u.partNumberNorm && row.part.partNumberNorm === u.partNumberNorm && (!u.brand || u.brand === row.part.brand);
      level = samePart ? "EXACT" : "EQUIVALENT";
      // Plain "will fit" needs no extra explanation.
      if (!samePart) note = null;
    } else if (u.altKeys?.length) {
      level = "COMPATIBLE";
      const sp = (row.part.specs ?? {}) as Record<string, string>;
      note = sp.size ? `Size ${sp.size}. Check the outside size matches your old part.` : null;
    } else if (!u.equivKey && u.familyKey && row.part.familyKey === u.familyKey) {
      level = "EQUIVALENT";
      note = unspecifiedNote(row.part.category, row.part.specs);
    } else {
      level = "COMPATIBLE";
      note = compatibilityNote(row.part.category, row.part.specs);
    }

    // Same sensing range for sensors is a better fit.
    let bonus = 0;
    const specs = (row.part.specs ?? {}) as Record<string, string>;
    if (u.category === "PROX_SENSOR" && u.specs.sensing && specs.sensing === u.specs.sensing) bonus += 3;
    if (u.brand && row.part.brand === u.brand) bonus += 2;

    const score =
      LEVEL_WEIGHT[level] +
      Math.max(0, 25 - distanceKm) +
      (row.qty >= qtyNeeded ? 10 : 4) +
      freshnessScore(row.updatedAt) +
      (row.business.verified ? 8 : 0) +
      row.business.responseRate * 7 +
      bonus;

    results.push({
      inventoryId: row.id,
      matchLevel: level,
      note,
      score: Math.round(score * 10) / 10,
      distanceKm: Math.round(distanceKm * 10) / 10,
      travelMins: travelMinutes(distanceKm),
      qty: row.qty,
      condition: row.condition,
      price: row.price,
      isSurplus: row.isSurplus,
      updatedAt: row.updatedAt,
      part: {
        id: row.part.id,
        brand: row.part.brand,
        partNumber: row.part.partNumber,
        name: row.part.name,
        category: row.part.category,
        specs: row.part.specs,
      },
      business: {
        id: row.business.id,
        name: row.business.name,
        type: row.business.type,
        area: row.business.area,
        address: row.business.address,
        lat: row.business.lat,
        lng: row.business.lng,
        phone: row.business.phone,
        contactName: row.business.contactName,
        verified: row.business.verified,
        responseRate: row.business.responseRate,
        avgResponseMins: row.business.avgResponseMins,
      },
    });
  }
  return results.sort((a, b) => b.score - a.score);
}

/** Suppliers an urgent request should be broadcast to. */
export async function findBroadcastTargets(u: Understanding, opts: SearchOptions & { requesterId: string }) {
  const matches = await searchStock(u, { ...opts, excludeBusinessId: opts.requesterId });
  const withStock = new Map<string, number>();
  for (const m of matches) {
    if (m.matchLevel === "RELATED") continue;
    withStock.set(m.business.id, m.distanceKm);
  }
  // Dealers and repair shops often hold stock they never listed, so they
  // are always included. Factories are included only if they list a match.
  const others = await prisma.business.findMany({
    where: { id: { not: opts.requesterId }, type: { in: ["DEALER", "REPAIR_SHOP"] } },
  });
  const targets = new Map<string, { businessId: string; hasListedStock: boolean; distanceKm: number }>();
  for (const [businessId, distanceKm] of withStock) targets.set(businessId, { businessId, hasListedStock: true, distanceKm });
  for (const b of others) {
    if (targets.has(b.id)) continue;
    const d = haversineKm(opts.lat, opts.lng, b.lat, b.lng);
    if (d <= opts.radiusKm) targets.set(b.id, { businessId: b.id, hasListedStock: false, distanceKm: Math.round(d * 10) / 10 });
  }
  return [...targets.values()];
}
