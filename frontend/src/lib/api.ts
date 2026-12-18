/** Typed client for the SpareNear Express API. */

export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000").replace(/\/$/, "");

export type BusinessType = "FACTORY" | "DEALER" | "REPAIR_SHOP";
export type Condition = "NEW" | "USED" | "REFURBISHED";
export type Urgency = "CRITICAL" | "HIGH" | "NORMAL";
export type RequestStatus = "OPEN" | "FULFILLED" | "CANCELLED";
export type MatchLevel = "EXACT" | "EQUIVALENT" | "COMPATIBLE" | "RELATED";

export interface Business {
  id: string;
  name: string;
  type: BusinessType;
  area: string;
  address: string;
  lat: number;
  lng: number;
  phone: string;
  contactName: string;
  verified: boolean;
  responseRate: number;
  avgResponseMins: number;
  _count?: { inventory: number };
}

export interface Part {
  id: string;
  brand: string;
  partNumber: string;
  name: string;
  category: string;
  specs: Record<string, string | number>;
  equivKey?: string;
  familyKey?: string;
}

export interface Understanding {
  query: string;
  source: "catalogue" | "rules" | "ai" | "ai-photo" | "text";
  category: string;
  label: string;
  equivKey: string | null;
  familyKey: string | null;
  specs: Record<string, string | number>;
  brand: string | null;
  confidence: number;
  interpretation: string;
}

export interface SearchResult {
  inventoryId: string;
  matchLevel: MatchLevel;
  note: string | null;
  score: number;
  distanceKm: number;
  travelMins: number;
  qty: number;
  condition: Condition;
  price: number | null;
  isSurplus: boolean;
  updatedAt: string;
  part: Part;
  business: Business;
}

export interface SearchResponse {
  understanding: Understanding;
  origin: { lat: number; lng: number; label: string };
  radiusKm: number;
  aiEnabled: boolean;
  summary: { total: number; exactOrEquivalent: number; suppliersWithStock: number; broadcastReach: number; broadcastTotal: number; nearestKm: number | null };
  results: SearchResult[];
}

export interface Offer {
  id: string;
  requestId: string;
  supplierId: string;
  qty: number;
  price: number | null;
  etaMinutes: number;
  condition: Condition;
  partOffered: string | null;
  note: string | null;
  status: "OFFERED" | "ACCEPTED" | "DECLINED";
  createdAt: string;
  supplier: Business;
}

export interface UrgentRequest {
  id: string;
  requesterId: string;
  rawQuery: string;
  parsed: Understanding;
  partLabel: string;
  category: string;
  qtyNeeded: number;
  urgency: Urgency;
  radiusKm: number;
  downtimeCostPerHour: number;
  note: string | null;
  status: RequestStatus;
  acceptedResponseId: string | null;
  createdAt: string;
  fulfilledAt: string | null;
  dispatchedAt: string | null;
  receivedAt: string | null;
  requester: Business;
  responses: Offer[];
  targets: { businessId: string; hasListedStock: boolean; distanceKm: number; seenAt: string | null; business: Pick<Business, "id" | "name" | "type" | "area"> }[];
}

export interface RequestListItem extends Omit<UrgentRequest, "responses" | "targets"> {
  _count: { responses: number; targets: number };
}

export interface InventoryItem {
  id: string;
  businessId: string;
  qty: number;
  condition: Condition;
  price: number | null;
  isSurplus: boolean;
  binLocation: string | null;
  updatedAt: string;
  part: Part;
}

export interface InboxItem {
  requestId: string;
  businessId: string;
  hasListedStock: boolean;
  distanceKm: number;
  isNew: boolean;
  createdAt: string;
  request: UrgentRequest & { _count: { responses: number } };
  myResponse: Offer | null;
  matchingStock: InventoryItem[];
}

export interface PartFields {
  category: string;
  brand: string | null;
  partNumber: string | null;
  description: string | null;
  [k: string]: unknown;
}

export interface PreviewRow {
  sourceRow: number;
  raw: string;
  fields: PartFields;
  label: string;
  equivKey: string | null;
  specs: Record<string, string | number>;
  qty: number | null;
  price: number | null;
  condition: Condition;
  isSurplus: boolean;
  binLocation: string | null;
  confidence: number;
  issue: string | null;
}

export interface Stats {
  baselineHours: number;
  network: { businesses: number; factories: number; dealers: number; repairShops: number; verified: number; parts: number; stockLines: number; stockUnits: number; surplusUnits: number; surplusValue: number };
  requests: { total: number; open: number; fulfilled: number; cancelled: number; fulfilmentRate: number; medianHoursToFulfil: number | null; medianMinsToFirstOffer: number | null; received: number; medianHoursToPart: number | null };
  impact: { downtimeHoursSaved: number; rupeesSaved: number };
  timeline: { date: string; raised: number; fulfilled: number }[];
  byCategory: { category: string; count: number }[];
  topParts: { label: string; count: number }[];
  topSuppliers: { id: string; name: string; area: string; type: BusinessType; offers: number; accepted: number; avgEtaMins: number }[];
  recent: { id: string; partLabel: string; status: RequestStatus; urgency: Urgency; createdAt: string; fulfilledAt: string | null; dispatchedAt: string | null; receivedAt: string | null; offers: number }[];
  map: Pick<Business, "id" | "name" | "type" | "area" | "lat" | "lng" | "verified">[];
}

export class ApiError extends Error {
  constructor(public status: number, message: string, public details?: unknown) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { ...init, cache: "no-store" });
  } catch {
    throw new ApiError(0, "We can't connect right now. Please check your internet and try again.");
  }
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const details = Array.isArray(body.details) ? body.details : undefined;
    throw new ApiError(res.status, body.error ?? "Something went wrong. Please try again.", details);
  }
  return body as T;
}

const json = (method: string, data: unknown): RequestInit => ({
  method,
  headers: { "content-type": "application/json" },
  body: JSON.stringify(data),
});

export const api = {
  meta: () => request<{ aiEnabled: boolean; model: string | null }>("/api/meta"),
  businesses: () => request<Business[]>("/api/businesses"),
  createBusiness: (data: Omit<Business, "id" | "verified" | "responseRate" | "avgResponseMins">) => request<Business>("/api/businesses", json("POST", data)),
  inbox: (businessId: string) => request<InboxItem[]>(`/api/businesses/${businessId}/inbox`),

  search: (params: Record<string, string | number | undefined>) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") qs.set(k, String(v));
    return request<SearchResponse>(`/api/search?${qs}`);
  },
  searchPhoto: (file: File, params: { businessId?: string; radiusKm?: number; hint?: string }) => {
    const fd = new FormData();
    fd.set("image", file);
    if (params.businessId) fd.set("businessId", params.businessId);
    if (params.radiusKm) fd.set("radiusKm", String(params.radiusKm));
    if (params.hint) fd.set("hint", params.hint);
    return request<SearchResponse>("/api/search/photo", { method: "POST", body: fd });
  },

  createRequest: (data: { requesterId: string; query: string; qtyNeeded: number; urgency: Urgency; radiusKm: number; downtimeCostPerHour: number; note?: string }) =>
    request<UrgentRequest>("/api/requests", json("POST", data)),
  requests: (requesterId?: string) => request<RequestListItem[]>(`/api/requests${requesterId ? `?requesterId=${requesterId}` : ""}`),
  getRequest: (id: string) => request<UrgentRequest>(`/api/requests/${id}`),
  respond: (id: string, data: { supplierId: string; qty: number; price?: number | null; etaMinutes: number; condition: Condition; partOffered?: string; note?: string }) =>
    request<Offer>(`/api/requests/${id}/responses`, json("POST", data)),
  accept: (id: string, responseId: string) => request<UrgentRequest>(`/api/requests/${id}/accept`, json("POST", { responseId })),
  cancel: (id: string) => request<UrgentRequest>(`/api/requests/${id}/cancel`, json("POST", {})),
  markSent: (id: string, supplierId: string) => request<UrgentRequest>(`/api/requests/${id}/dispatch`, json("POST", { supplierId })),
  markReceived: (id: string) => request<UrgentRequest>(`/api/requests/${id}/received`, json("POST", {})),

  inventory: (businessId: string) => request<InventoryItem[]>(`/api/inventory?businessId=${businessId}`),
  addItem: (data: { businessId: string; text: string; qty: number; price?: number | null; condition: Condition; isSurplus: boolean; binLocation?: string | null }) =>
    request<unknown>("/api/inventory", json("POST", data)),
  updateItem: (id: string, data: Partial<Pick<InventoryItem, "qty" | "price" | "isSurplus" | "binLocation">>) => request<InventoryItem>(`/api/inventory/${id}`, json("PATCH", data)),
  deleteItem: (id: string) => request<void>(`/api/inventory/${id}`, { method: "DELETE" }),

  importPreview: (file: File) => {
    const fd = new FormData();
    fd.set("file", file);
    return request<{ rows: PreviewRow[]; usedAi: boolean; source: "sheet" | "photo" }>("/api/import/preview", { method: "POST", body: fd });
  },
  importCommit: (businessId: string, rows: Array<Pick<PreviewRow, "fields" | "price" | "condition" | "isSurplus" | "binLocation"> & { qty: number }>) =>
    request<{ created: number; updated: number; skipped: string[] }>("/api/import/commit", json("POST", { businessId, rows })),

  stats: () => request<Stats>("/api/stats"),
};
