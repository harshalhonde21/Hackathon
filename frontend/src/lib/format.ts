export const inr = (n: number | null | undefined) =>
  n === null || n === undefined ? "—" : `₹${Math.round(n).toLocaleString("en-IN")}`;

/** ₹1.5 L / ₹2.3 Cr style for big headline numbers. */
export function inrShort(n: number): string {
  if (n >= 1e7) return `₹${(n / 1e7).toFixed(2)} Cr`;
  if (n >= 1e5) return `₹${(n / 1e5).toFixed(1)} L`;
  return inr(n);
}

export function timeAgo(iso: string | Date, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return `${d} day${d > 1 ? "s" : ""} ago`;
}

export function duration(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m ${String(sec).padStart(2, "0")}s`;
}

export const minutes = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60 ? `${m % 60} min` : ""}`.trim());

const digits = (phone: string) => phone.replace(/[^0-9]/g, "");
export const telLink = (phone: string) => `tel:+${digits(phone)}`;
export const waLink = (phone: string, text: string) => `https://wa.me/${digits(phone)}?text=${encodeURIComponent(text)}`;

export const CATEGORY_LABEL: Record<string, string> = {
  BEARING: "Bearings",
  V_BELT: "V-belts",
  PROX_SENSOR: "Proximity sensors",
  SOLENOID_VALVE: "Solenoid valves",
  OIL_SEAL: "Oil seals",
  CONTACTOR: "Contactors",
  OTHER: "Other",
};

export const TYPE_LABEL: Record<string, string> = { FACTORY: "Factory", DEALER: "Parts shop", REPAIR_SHOP: "Repair shop" };
export const CONDITION_LABEL: Record<string, string> = { NEW: "New", USED: "Old (used)", REFURBISHED: "Repaired" };

/** Friendly names for part details. Details not listed here are not shown. */
export const SPEC_LABEL: Record<string, string> = {
  size: "Size",
  seal: "Cover",
  clearance: "Fit",
  bore: "Shaft size",
  candidates: "Options",
  section: "Type",
  length: "Length",
  thread: "Thread",
  output: "Output",
  contact: "Contact",
  sensing: "Range",
  type: "Kind",
  port: "Pipe size",
  coil: "Voltage",
  rating: "Current",
};

export const STATUS_BADGE = {
  OPEN: { tone: "red" as const, label: "Waiting for replies" },
  FULFILLED: { tone: "green" as const, label: "Part found" },
  CANCELLED: { tone: "stone" as const, label: "Cancelled" },
};

/** Where a request is, from asking to the part reaching the factory. */
export function progressBadge(r: { status: keyof typeof STATUS_BADGE; dispatchedAt?: string | null; receivedAt?: string | null }) {
  if (r.status !== "FULFILLED") return STATUS_BADGE[r.status];
  if (r.receivedAt) return { tone: "green" as const, label: "Part received" };
  if (r.dispatchedAt) return { tone: "blue" as const, label: "On the way" };
  return { tone: "amber" as const, label: "Shop chosen" };
}
