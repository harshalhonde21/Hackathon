/**
 * Supplier onboarding: messy spreadsheet or register photo -> clean rows the
 * supplier reviews -> catalogue parts and inventory.
 */
import * as XLSX from "xlsx";
import { prisma } from "../db.js";
import { aiEnabled, aiExtractFromImage, aiExtractFromTable, type AiRow } from "./ai.js";
import { buildKeys, canonicalBrand, emptyFields, normPartNumber, parseWithRules, type PartFields } from "./parts.js";

export interface PreviewRow {
  sourceRow: number;
  raw: string;
  fields: PartFields;
  label: string;
  equivKey: string | null;
  specs: Record<string, string | number>;
  qty: number | null;
  price: number | null;
  condition: "NEW" | "USED" | "REFURBISHED";
  isSurplus: boolean;
  binLocation: string | null;
  confidence: number;
  issue: string | null;
}

const MAX_ROWS = 300;
const CHUNK = 40;

/* ------------------------------ File parsing ----------------------------- */

export function readSheet(buffer: Buffer): string[][] {
  const wb = XLSX.read(buffer, { type: "buffer" });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1, raw: false, defval: "" });
  return rows
    .map((r) => r.map((c) => String(c ?? "").trim()))
    .filter((r) => r.some((c) => c !== ""))
    .slice(0, MAX_ROWS + 1);
}

function toPreview(sourceRow: number, raw: string, fields: PartFields, rest: Omit<PreviewRow, "sourceRow" | "raw" | "fields" | "label" | "equivKey" | "specs">): PreviewRow {
  const keys = buildKeys(fields, "stock");
  let issue = rest.issue;
  if (!keys.equivKey && !keys.familyKey && !fields.partNumber) issue = issue ?? "We could not understand this line. Untick it, or add the part number.";
  if (rest.qty === null) issue = issue ?? "How many do you have? Please fill in the number.";
  return { sourceRow, raw, fields, label: keys.label, equivKey: keys.equivKey ?? keys.familyKey, specs: keys.specs, ...rest, issue };
}

function fromAiRow(r: AiRow, raw: string): PreviewRow {
  return toPreview(r.sourceRow, raw, r.fields as PartFields, {
    qty: r.qty === null ? null : Math.max(0, Math.round(r.qty)),
    price: r.price,
    condition: r.condition,
    isSurplus: r.isSurplus,
    binLocation: r.binLocation,
    confidence: r.confidence,
    issue: r.issue,
  });
}

/* --------------------- Rule-based fallback (no AI key) -------------------- */

const HEADER_HINTS = {
  qty: /^(qty|quantity|stock|nos|pcs|balance|bal|closing|available|avail)/i,
  price: /(price|rate|cost|mrp|amount|rs|inr|value)/i,
  brand: /^(make|brand|mfr|manufacturer|company)/i,
  part: /(part|item|desc|description|material|name|particular|code|model|no\.?$)/i,
  condition: /(cond|condition|status|new\/old)/i,
  bin: /(bin|rack|location|shelf)/i,
  remark: /(remark|note|comment)/i,
};

function ruleExtract(rows: string[][]): PreviewRow[] {
  if (rows.length === 0) return [];
  const header = rows[0];
  const col = (re: RegExp) => header.findIndex((h) => re.test(h));
  const qtyCol = col(HEADER_HINTS.qty);
  const priceCol = col(HEADER_HINTS.price);
  const brandCol = col(HEADER_HINTS.brand);
  const condCol = col(HEADER_HINTS.condition);
  const binCol = col(HEADER_HINTS.bin);
  const remarkCol = col(HEADER_HINTS.remark);
  const serialCol = header.findIndex((h) => /^(sr\.?\s*no\.?|s\.?\s*no\.?|#|sl\.?\s*no\.?|serial)$/i.test(h.trim()));
  const textCols = header.map((_h, i) => i).filter((i) => ![qtyCol, priceCol, condCol, binCol, serialCol].includes(i));

  return rows.slice(1).flatMap((r, i) => {
    const text = textCols.map((c) => r[c]).filter(Boolean).join(" ");
    // Skip totals and rows with nothing describing an item.
    if (!/[a-z]/i.test(text) || /^\s*(grand\s*)?total\b/i.test(text)) return [];
    const parsed = parseWithRules(text);
    if (!parsed.fields.brand && brandCol >= 0) parsed.fields.brand = canonicalBrand(r[brandCol]);
    const num = (s: string | undefined) => {
      const m = (s ?? "").replace(/,/g, "").match(/\d+(\.\d+)?/);
      return m ? Number(m[0]) : null;
    };
    const condText = `${condCol >= 0 ? r[condCol] : ""} ${remarkCol >= 0 ? r[remarkCol] : ""} ${text}`.toLowerCase();
    const condition = /recond|repaired|rewound|refurb/.test(condText) ? "REFURBISHED" : /\bused\b|second[\s-]?hand|removed from/.test(condText) ? "USED" : "NEW";
    return [toPreview(i + 2, r.filter(Boolean).join(" | "), parsed.fields, {
      qty: num(qtyCol >= 0 ? r[qtyCol] : undefined),
      price: num(priceCol >= 0 ? r[priceCol] : undefined),
      condition,
      isSurplus: /surplus|excess|idle|extra|slow|not\s*req|spare\s*extra/.test(condText),
      binLocation: binCol >= 0 ? r[binCol] || null : null,
      confidence: parsed.confidence,
      issue: null,
    })];
  });
}

/* --------------------------------- API ----------------------------------- */

export async function previewSheet(buffer: Buffer): Promise<{ rows: PreviewRow[]; usedAi: boolean }> {
  const rows = readSheet(buffer);
  if (rows.length < 2) return { rows: [], usedAi: false };
  if (!aiEnabled()) return { rows: ruleExtract(rows), usedAi: false };

  const header = rows[0];
  const body = rows.slice(1);
  const rawByRow = new Map<number, string>();
  body.forEach((r, i) => rawByRow.set(i + 2, r.filter(Boolean).join(" | ")));

  const chunks: string[] = [];
  for (let i = 0; i < body.length; i += CHUNK) {
    const lines = [`0\t${header.join("\t")}`, ...body.slice(i, i + CHUNK).map((r, j) => `${i + j + 2}\t${r.join("\t")}`)];
    chunks.push(lines.join("\n"));
  }
  const results = await Promise.all(chunks.map((c) => aiExtractFromTable(c)));
  if (results.some((r) => r === null)) {
    // Any failed chunk: use the rule parser for the whole sheet so nothing is silently dropped.
    return { rows: ruleExtract(rows), usedAi: false };
  }
  const out = results.flat().filter(Boolean) as AiRow[];
  return { rows: out.map((r) => fromAiRow(r, rawByRow.get(r.sourceRow) ?? "")).sort((a, b) => a.sourceRow - b.sourceRow), usedAi: true };
}

export async function previewImage(dataUrl: string): Promise<{ rows: PreviewRow[]; usedAi: boolean } | null> {
  const out = await aiExtractFromImage(dataUrl);
  if (!out) return null;
  return { rows: out.map((r) => fromAiRow(r, r.written || "(from photo)")), usedAi: true };
}

/** Designation used when the source row has no explicit part number. */
function derivedPartNumber(f: PartFields): string | null {
  switch (f.category) {
    case "BEARING":
      if (!f.bearingBase) return null;
      return f.bearingBase + (f.sealType === "SEALED" ? "-2RS" : f.sealType === "SHIELDED" ? "-ZZ" : "") + (f.clearance ? `/${f.clearance}` : "");
    case "V_BELT":
      return f.beltSection && f.beltLength ? `${f.beltSection}${f.beltLength}` : null;
    case "OIL_SEAL":
      return f.sealDims ? `${f.sealDims} TC` : null;
    case "PROX_SENSOR":
      return f.threadSize && f.output ? `PROX-${f.threadSize}-${f.output}${f.contact ? `-${f.contact}` : ""}${f.sensingMm ? `-${f.sensingMm}MM` : ""}` : null;
    case "SOLENOID_VALVE":
      return f.valveType && f.portSize ? `SV ${f.valveType} ${f.portSize}${f.coilVoltage ? ` ${f.coilVoltage}` : ""}` : null;
    case "CONTACTOR":
      return f.currentA ? `CONTACTOR ${f.currentA}A${f.coilVoltage ? ` ${f.coilVoltage}` : ""}` : null;
    default:
      return null;
  }
}

export interface CommitRow {
  fields: PartFields;
  qty: number;
  price: number | null;
  condition: "NEW" | "USED" | "REFURBISHED";
  isSurplus: boolean;
  binLocation: string | null;
}

/** Create or reuse catalogue parts and upsert the supplier's stock. */
export async function upsertStock(businessId: string, rows: CommitRow[]) {
  let created = 0;
  let updated = 0;
  const skipped: string[] = [];
  for (const row of rows) {
    const f: PartFields = { ...emptyFields(row.fields.category), ...row.fields };
    f.brand = canonicalBrand(f.brand) ?? "GENERIC";
    const partNumber = f.partNumber?.trim() || derivedPartNumber(f);
    if (!partNumber) {
      skipped.push(f.description ?? "unidentified row");
      continue;
    }
    const keys = buildKeys(f, "stock");
    const norm = normPartNumber(partNumber);
    const equivKey = keys.equivKey ?? keys.familyKey ?? `PN-${norm}`;
    const familyKey = keys.familyKey ?? equivKey;
    const part = await prisma.part.upsert({
      where: { brand_partNumberNorm: { brand: f.brand, partNumberNorm: norm } },
      create: { category: f.category, brand: f.brand, partNumber, partNumberNorm: norm, name: keys.label, equivKey, familyKey, specs: keys.specs },
      update: {},
    });
    const existing = await prisma.inventory.findUnique({
      where: { businessId_partId_condition: { businessId, partId: part.id, condition: row.condition } },
    });
    await prisma.inventory.upsert({
      where: { businessId_partId_condition: { businessId, partId: part.id, condition: row.condition } },
      create: { businessId, partId: part.id, condition: row.condition, qty: Math.max(0, Math.round(row.qty)), price: row.price, isSurplus: row.isSurplus, binLocation: row.binLocation },
      update: { qty: Math.max(0, Math.round(row.qty)), price: row.price, isSurplus: row.isSurplus, binLocation: row.binLocation },
    });
    if (existing) updated++;
    else created++;
  }
  return { created, updated, skipped };
}
