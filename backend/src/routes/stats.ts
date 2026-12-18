import { Router } from "express";
import { prisma } from "../db.js";

export const statsRouter = Router();

/**
 * Assumption used for the impact estimate: without a local network, sourcing
 * an urgent part from distributors in Mumbai, Pune or Hyderabad takes about
 * 36 hours (the problem statement: "lines wait days"). Shown in the UI.
 */
export const BASELINE_HOURS = 36;

const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

statsRouter.get("/", async (_req, res) => {
  const [businesses, inventory, requests, responses, partsCount] = await Promise.all([
    prisma.business.findMany({ select: { id: true, name: true, type: true, area: true, lat: true, lng: true, verified: true } }),
    prisma.inventory.findMany({ select: { qty: true, price: true, isSurplus: true, businessId: true } }),
    prisma.request.findMany({ include: { responses: { select: { createdAt: true, supplierId: true, etaMinutes: true, status: true } } }, orderBy: { createdAt: "desc" } }),
    prisma.response.findMany({ include: { supplier: { select: { id: true, name: true, area: true, type: true } } } }),
    prisma.part.count(),
  ]);

  const fulfilled = requests.filter((r) => r.status === "FULFILLED" && r.fulfilledAt);
  const fulfilHours = fulfilled.map((r) => (r.fulfilledAt!.getTime() - r.createdAt.getTime()) / 3_600_000);
  const firstResponseMins = requests
    .filter((r) => r.responses.length)
    .map((r) => (Math.min(...r.responses.map((x) => x.createdAt.getTime())) - r.createdAt.getTime()) / 60_000);

  // The line is back once the part is in hand. Use the real "received" time
  // when the factory pressed it, otherwise the shop's promised delivery time.
  const hoursToPart = (r: (typeof fulfilled)[number]) => {
    if (r.receivedAt) return (r.receivedAt.getTime() - r.createdAt.getTime()) / 3_600_000;
    const accepted = r.responses.find((x) => x.status === "ACCEPTED");
    return (r.fulfilledAt!.getTime() - r.createdAt.getTime()) / 3_600_000 + (accepted ? accepted.etaMinutes / 60 : 0);
  };
  const received = fulfilled.filter((r) => r.receivedAt);

  let hoursSaved = 0;
  let rupeesSaved = 0;
  for (const r of fulfilled) {
    const total = hoursToPart(r);
    const saved = Math.max(0, BASELINE_HOURS - total);
    hoursSaved += saved;
    rupeesSaved += saved * r.downtimeCostPerHour;
  }

  // Requests per day, last 14 days.
  // Calendar days in the server's local time zone (IST on a Nagpur machine).
  const localDate = (t: Date) => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
  const days: { date: string; raised: number; fulfilled: number }[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    days.push({ date: localDate(d), raised: 0, fulfilled: 0 });
  }
  const dayIndex = new Map(days.map((d, i) => [d.date, i]));
  for (const r of requests) {
    const i = dayIndex.get(localDate(r.createdAt));
    if (i !== undefined) days[i].raised++;
    if (r.fulfilledAt) {
      const j = dayIndex.get(localDate(r.fulfilledAt));
      if (j !== undefined) days[j].fulfilled++;
    }
  }

  const byCategory = new Map<string, number>();
  for (const r of requests) byCategory.set(r.category, (byCategory.get(r.category) ?? 0) + 1);

  const topParts = new Map<string, number>();
  for (const r of requests) topParts.set(r.partLabel, (topParts.get(r.partLabel) ?? 0) + 1);

  const supplierAgg = new Map<string, { id: string; name: string; area: string; type: string; offers: number; accepted: number; etaSum: number }>();
  for (const r of responses) {
    const a = supplierAgg.get(r.supplierId) ?? { ...r.supplier, offers: 0, accepted: 0, etaSum: 0 };
    a.offers++;
    a.etaSum += r.etaMinutes;
    if (r.status === "ACCEPTED") a.accepted++;
    supplierAgg.set(r.supplierId, a);
  }

  const surplus = inventory.filter((i) => i.isSurplus);
  res.json({
    baselineHours: BASELINE_HOURS,
    network: {
      businesses: businesses.length,
      factories: businesses.filter((b) => b.type === "FACTORY").length,
      dealers: businesses.filter((b) => b.type === "DEALER").length,
      repairShops: businesses.filter((b) => b.type === "REPAIR_SHOP").length,
      verified: businesses.filter((b) => b.verified).length,
      parts: partsCount,
      stockLines: inventory.length,
      stockUnits: inventory.reduce((s, i) => s + i.qty, 0),
      surplusUnits: surplus.reduce((s, i) => s + i.qty, 0),
      surplusValue: Math.round(surplus.reduce((s, i) => s + i.qty * (i.price ?? 0), 0)),
    },
    requests: {
      total: requests.length,
      open: requests.filter((r) => r.status === "OPEN").length,
      fulfilled: fulfilled.length,
      cancelled: requests.filter((r) => r.status === "CANCELLED").length,
      fulfilmentRate: requests.length ? fulfilled.length / Math.max(1, requests.filter((r) => r.status !== "OPEN").length) : 0,
      medianHoursToFulfil: median(fulfilHours),
      medianMinsToFirstOffer: median(firstResponseMins),
      received: received.length,
      // Request raised -> part in the factory's hands.
      medianHoursToPart: median(fulfilled.map(hoursToPart)),
    },
    impact: {
      downtimeHoursSaved: Math.round(hoursSaved),
      rupeesSaved: Math.round(rupeesSaved),
    },
    timeline: days,
    byCategory: [...byCategory.entries()].map(([category, count]) => ({ category, count })).sort((a, b) => b.count - a.count),
    topParts: [...topParts.entries()].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count).slice(0, 6),
    topSuppliers: [...supplierAgg.values()]
      .map((s) => ({ id: s.id, name: s.name, area: s.area, type: s.type, offers: s.offers, accepted: s.accepted, avgEtaMins: Math.round(s.etaSum / s.offers) }))
      .sort((a, b) => b.accepted - a.accepted || b.offers - a.offers)
      .slice(0, 6),
    recent: requests.slice(0, 8).map((r) => ({ id: r.id, partLabel: r.partLabel, status: r.status, urgency: r.urgency, createdAt: r.createdAt, fulfilledAt: r.fulfilledAt, dispatchedAt: r.dispatchedAt, receivedAt: r.receivedAt, offers: r.responses.length })),
    map: businesses,
  });
});
