/**
 * OpenAI integration. The model only fills in structured PartFields;
 * equivalence keys are always built by the deterministic code in parts.ts.
 * Every function returns null when AI is off or fails, so callers fall back
 * to the rule-based parser.
 */
import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { z } from "zod";
import { CATEGORIES, canonicalBrand, type PartFields } from "./parts.js";

const apiKey = process.env.OPENAI_API_KEY?.trim();
export const AI_MODEL = process.env.OPENAI_MODEL?.trim() || "gpt-5.4-mini";
const REASONING_EFFORT = (process.env.OPENAI_REASONING_EFFORT?.trim() || "low") as "low" | "medium" | "minimal";

const client = apiKey ? new OpenAI({ apiKey, timeout: 60_000, maxRetries: 1 }) : null;
export const aiEnabled = () => client !== null;

/* ------------------------------- Schemas --------------------------------- */

const FieldsSchema = z.object({
  category: z.enum(CATEGORIES as [string, ...string[]]),
  brand: z.string().nullable(),
  partNumber: z.string().nullable(),
  description: z.string().nullable(),
  bearingBase: z.string().nullable(),
  sealType: z.enum(["SEALED", "SHIELDED", "OPEN"]).nullable(),
  clearance: z.string().nullable(),
  beltSection: z.string().nullable(),
  beltLength: z.number().nullable(),
  threadSize: z.enum(["M8", "M12", "M18", "M30"]).nullable(),
  output: z.enum(["PNP", "NPN"]).nullable(),
  contact: z.enum(["NO", "NC"]).nullable(),
  sensingMm: z.number().nullable(),
  valveType: z.string().nullable(),
  portSize: z.enum(["1/8", "1/4", "3/8", "1/2"]).nullable(),
  sealDims: z.string().nullable(),
  currentA: z.number().nullable(),
  coilVoltage: z.string().nullable(),
});

const QuerySchema = z.object({
  fields: FieldsSchema,
  confidence: z.number().describe("0 to 1: how sure you are about the identification"),
  interpretation: z.string().describe("One short English sentence describing the part that is needed"),
});

const RowSchema = z.object({
  sourceRow: z.number().describe("1-based row or line number in the source"),
  written: z.string().describe("The line as it is written in the source, short, so the owner can compare"),
  crossedOut: z.boolean().describe("True if the line is struck through, cut, cancelled or marked nil / issued / 0 left"),
  fields: FieldsSchema,
  qty: z.number().nullable(),
  price: z.number().nullable().describe("Unit price in INR"),
  condition: z.enum(["NEW", "USED", "REFURBISHED"]),
  isSurplus: z.boolean().describe("True if the row says the item is surplus, idle, excess, slow-moving or not needed"),
  binLocation: z.string().nullable(),
  confidence: z.number(),
  issue: z
    .string()
    .nullable()
    .describe(
      "Only if the owner must check something you could not read for sure. Very simple English for a shop owner, under 12 words, e.g. \"Is this 6206 ZZ? Please check.\" Never mention categories, formats or rules. Null if nothing to check.",
    ),
});

const RowsSchema = z.object({ rows: z.array(RowSchema) });

export type AiQuery = z.infer<typeof QuerySchema>;
export type AiRow = z.infer<typeof RowSchema>;

/* -------------------------------- Prompt --------------------------------- */

const DOMAIN_RULES = `You are an expert MRO (maintenance, repair, operations) spare-parts engineer working with factories in Nagpur, India (MIDC Hingna, Butibori, MIHAN).
Users may write in English, Hindi, Marathi or Hinglish, with typos and shop-floor slang.

Fill the structured fields. Use null for anything not stated or not safely inferable. Never invent part numbers.
Categories:
- BEARING: bearingBase is the basic designation without seal/clearance suffix (6205, 6305, 6004, 608, 22210, 30205, NU205, UCP205).
  sealType: SEALED for 2RS, 2RS1, 2RSR, 2RSH, LLU, LLB, DDU, VV, "rubber seal"; SHIELDED for ZZ, 2Z, 2ZR, "metal cover"; OPEN when explicitly open; else null.
  If only dimensions are given (bore x OD x width), convert to the standard deep-groove designation, e.g. 25x52x15 -> 6205, 20x47x14 -> 6204, 30x62x16 -> 6206, 25x62x17 -> 6305.
  clearance like C3 or C4.
- V_BELT: beltSection A, B, C, Z, SPA, SPB, SPC or SPZ; beltLength is the number in the designation (inches for A/B/C, mm for SP sections). "A-42" -> A, 42.
- PROX_SENSOR (inductive proximity): threadSize M8/M12/M18/M30, output PNP/NPN, contact NO/NC, sensingMm.
  Decode known model numbers when certain, e.g. Autonics PR18-8DP = M18 8mm PNP NO, PR12-4DN = M12 4mm NPN NO; Pepperl+Fuchs NBB8-18GM50-E2 = M18 8mm PNP NO, -E0 = NPN NO.
- SOLENOID_VALVE: valveType like 5/2, 3/2, 5/3; portSize 1/8, 1/4, 3/8, 1/2 (inch BSP); coilVoltage like 24VDC or 230VAC. Airtac 4V210-08 = 5/2 1/4", 4V310-10 = 5/2 3/8".
- OIL_SEAL: sealDims as SHAFTxBOREXWIDTH in mm, upper-case X, e.g. 35X52X7.
- CONTACTOR: currentA is the AC-3 rating (Schneider LC1D09 = 9, LC1D18 = 18; Siemens 3RT2016 = 9, 3RT2017 = 12; L&T MNX 9 = 9), coilVoltage like 230VAC or 24VDC (Schneider suffix M7 = 230VAC... use 230VAC; BD = 24VDC).
- OTHER: anything else; keep partNumber and a clear English description.
coilVoltage format: digits + V + AC/DC, e.g. 24VDC, 230VAC, 110VAC.
brand: the manufacturer name as written (SKF, FAG, NTN, NSK, Fenner, Omron, Airtac, Siemens...). "local", "chinese" or "duplicate" -> GENERIC.`;

/* ------------------------------- Helpers --------------------------------- */

type ContentPart = { type: "input_text"; text: string } | { type: "input_image"; image_url: string; detail: "auto" | "high" | "low" };

async function callParse<T>(schema: z.ZodType<T>, name: string, system: string, content: ContentPart[]): Promise<T | null> {
  if (!client) return null;
  const base = {
    model: AI_MODEL,
    input: [
      { role: "system" as const, content: system },
      { role: "user" as const, content },
    ],
    text: { format: zodTextFormat(schema, name) },
  };
  try {
    const res = await client.responses.parse({ ...base, reasoning: { effort: REASONING_EFFORT } } as never);
    return (res as { output_parsed: T | null }).output_parsed;
  } catch (err) {
    // Some models reject the reasoning parameter: retry once without it.
    const msg = err instanceof Error ? err.message : String(err);
    if (/reasoning/i.test(msg)) {
      try {
        const res = await client.responses.parse(base as never);
        return (res as { output_parsed: T | null }).output_parsed;
      } catch (err2) {
        console.error(`[ai] ${name} failed:`, err2 instanceof Error ? err2.message : err2);
        return null;
      }
    }
    console.error(`[ai] ${name} failed:`, msg);
    return null;
  }
}

function cleanFields(f: z.infer<typeof FieldsSchema>): PartFields {
  return {
    ...f,
    category: f.category as PartFields["category"],
    brand: canonicalBrand(f.brand),
    bearingBase: f.bearingBase ? f.bearingBase.toUpperCase().replace(/\s/g, "") : null,
    beltSection: f.beltSection ? f.beltSection.toUpperCase().replace(/\s/g, "") : null,
    sealDims: f.sealDims ? f.sealDims.toUpperCase().replace(/\s/g, "").replace(/[*×]/g, "X") : null,
    coilVoltage: f.coilVoltage ? f.coilVoltage.toUpperCase().replace(/\s/g, "") : null,
    valveType: f.valveType ? f.valveType.replace(/\s/g, "") : null,
  };
}

/* ------------------------------ Public API ------------------------------- */

export async function aiParseQuery(query: string): Promise<{ fields: PartFields; confidence: number; interpretation: string } | null> {
  const out = await callParse(
    QuerySchema,
    "part_query",
    `${DOMAIN_RULES}\n\nTask: a maintenance engineer typed a search for a spare part they urgently need. Identify the part.`,
    [{ type: "input_text", text: query }],
  );
  if (!out) return null;
  return { fields: cleanFields(out.fields), confidence: out.confidence, interpretation: out.interpretation };
}

export async function aiIdentifyPhoto(imageDataUrl: string, hint?: string): Promise<{ fields: PartFields; confidence: number; interpretation: string } | null> {
  const out = await callParse(
    QuerySchema,
    "part_photo",
    `${DOMAIN_RULES}\n\nTask: the photo shows a spare part, its nameplate, packaging or a label. Read any markings (brand, designation, ratings) and identify the part. If markings are unreadable, give your best category with low confidence.`,
    [
      { type: "input_text", text: hint?.trim() ? `Extra note from the user: ${hint}` : "Identify this part." },
      { type: "input_image", image_url: imageDataUrl, detail: "high" },
    ],
  );
  if (!out) return null;
  return { fields: cleanFields(out.fields), confidence: out.confidence, interpretation: out.interpretation };
}

const EXTRACT_TASK = `Task: convert a small business's stock records into clean inventory rows.
The records may be a messy spreadsheet (odd headers, merged notes, Hinglish, abbreviations like "brg", "qty", "nos", "pcs", "Rs", "/-") or a handwritten or printed stock register photo.
Return one row per distinct stocked item. Skip headers, totals, blank lines and signatures.
If a line is struck through or cancelled, still return it with crossedOut true (it will be dropped).
qty: number of pieces in stock (null if not stated). price: unit price in INR as a number (null if missing).
condition: NEW unless the record says used, old, second-hand, removed from machine (USED) or reconditioned, repaired, rewound (REFURBISHED).
Use "issue" only for something the owner must check; remarks you already handled (old, extra, surplus) are not issues.`;

export async function aiExtractFromTable(tableText: string): Promise<AiRow[] | null> {
  const out = await callParse(RowsSchema, "stock_rows", `${DOMAIN_RULES}\n\n${EXTRACT_TASK}`, [
    { type: "input_text", text: `Spreadsheet rows (tab-separated, first column is the row number):\n${tableText}` },
  ]);
  return out ? out.rows.filter((r) => !r.crossedOut).map((r) => ({ ...r, fields: cleanFields(r.fields) as never })) : null;
}

export async function aiExtractFromImage(imageDataUrl: string): Promise<AiRow[] | null> {
  const out = await callParse(RowsSchema, "stock_rows", `${DOMAIN_RULES}\n\n${EXTRACT_TASK}`, [
    { type: "input_text", text: "Photo of a stock register. Extract every stocked item; number rows by their line order (1, 2, 3...)." },
    { type: "input_image", image_url: imageDataUrl, detail: "high" },
  ]);
  return out ? out.rows.filter((r) => !r.crossedOut).map((r) => ({ ...r, fields: cleanFields(r.fields) as never })) : null;
}
