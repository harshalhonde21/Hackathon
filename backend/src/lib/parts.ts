/**
 * Part understanding without AI.
 *
 * Every part, whether it comes from a search box, a spreadsheet row or the AI,
 * ends up as a PartFields object. buildKeys() then turns those fields into:
 *  - equivKey:  parts with the same key are drop-in equivalents across brands
 *  - familyKey: same size or rating but a different variant (check before use)
 * Keeping key-building deterministic means AI output and rule output always
 * agree on what "the same part" is.
 */

export type Category =
  | "BEARING"
  | "V_BELT"
  | "PROX_SENSOR"
  | "SOLENOID_VALVE"
  | "OIL_SEAL"
  | "CONTACTOR"
  | "OTHER";

export const CATEGORIES: Category[] = [
  "BEARING",
  "V_BELT",
  "PROX_SENSOR",
  "SOLENOID_VALVE",
  "OIL_SEAL",
  "CONTACTOR",
  "OTHER",
];

export type SealType = "SEALED" | "SHIELDED" | "OPEN";

export interface PartFields {
  category: Category;
  brand: string | null;
  partNumber: string | null;
  description: string | null;
  // Bearings
  bearingBase: string | null; // e.g. 6205, 22210, NU205, UCP205
  sealType: SealType | null;
  clearance: string | null; // C3, C4
  // V-belts
  beltSection: string | null; // A, B, C, SPA, SPB, SPZ, Z
  beltLength: number | null; // inches for classical sections, mm for SP*
  // Proximity sensors
  threadSize: string | null; // M8, M12, M18, M30
  output: "PNP" | "NPN" | null;
  contact: "NO" | "NC" | null;
  sensingMm: number | null;
  // Solenoid valves
  valveType: string | null; // 5/2, 3/2, 5/3
  portSize: string | null; // 1/8, 1/4, 3/8, 1/2
  // Oil seals
  sealDims: string | null; // 35X52X7
  // Contactors / valves
  currentA: number | null;
  coilVoltage: string | null; // 24VDC, 230VAC
}

export interface PartKeys {
  equivKey: string | null;
  familyKey: string | null;
  label: string;
  specs: Record<string, string | number>;
}

export const emptyFields = (category: Category = "OTHER"): PartFields => ({
  category,
  brand: null,
  partNumber: null,
  description: null,
  bearingBase: null,
  sealType: null,
  clearance: null,
  beltSection: null,
  beltLength: null,
  threadSize: null,
  output: null,
  contact: null,
  sensingMm: null,
  valveType: null,
  portSize: null,
  sealDims: null,
  currentA: null,
  coilVoltage: null,
});

export const normPartNumber = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");

/* -------------------------------------------------------------------------- */
/* Brands                                                                     */
/* -------------------------------------------------------------------------- */

const BRAND_ALIASES: Record<string, string[]> = {
  SKF: ["skf"],
  FAG: ["fag", "schaeffler"],
  NTN: ["ntn"],
  NSK: ["nsk"],
  KOYO: ["koyo", "jtekt"],
  TIMKEN: ["timken"],
  NBC: ["nbc", "nei"],
  ZKL: ["zkl"],
  URB: ["urb"],
  NACHI: ["nachi"],
  FENNER: ["fenner"],
  GATES: ["gates"],
  OPTIBELT: ["optibelt"],
  DUNLOP: ["dunlop"],
  OMRON: ["omron"],
  SICK: ["sick"],
  "PEPPERL+FUCHS": ["pepperl", "p+f", "pepperl+fuchs", "pepperl fuchs"],
  AUTONICS: ["autonics"],
  IFM: ["ifm"],
  FESTO: ["festo"],
  SMC: ["smc"],
  AIRTAC: ["airtac"],
  JANATICS: ["janatics"],
  SIEMENS: ["siemens"],
  SCHNEIDER: ["schneider", "telemecanique"],
  "L&T": ["l&t", "l & t", "larsen", "lnt"],
  ABB: ["abb"],
  NOK: ["nok"],
  CFW: ["cfw", "freudenberg"],
  GENERIC: ["generic", "local", "chinese", "unbranded", "non-branded", "no brand"],
};

export function canonicalBrand(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const s = raw.trim().toLowerCase();
  if (!s) return null;
  for (const [brand, aliases] of Object.entries(BRAND_ALIASES)) {
    if (aliases.some((a) => s === a || s.startsWith(a + " ") || s.replace(/\s+/g, "") === a.replace(/\s+/g, ""))) {
      return brand;
    }
  }
  return raw.trim().toUpperCase();
}

export function findBrand(text: string): string | null {
  const s = ` ${text.toLowerCase()} `;
  for (const [brand, aliases] of Object.entries(BRAND_ALIASES)) {
    if (brand === "GENERIC") continue;
    for (const a of aliases) {
      const re = new RegExp(`(^|[^a-z0-9])${a.replace(/[+&]/g, (c) => "\\" + c)}([^a-z0-9]|$)`);
      if (re.test(s)) return brand;
    }
  }
  if (/\b(local|generic|chinese|unbranded)\b/.test(s)) return "GENERIC";
  return null;
}

/* -------------------------------------------------------------------------- */
/* Bearing dimension table (deep groove ball bearings)                        */
/* -------------------------------------------------------------------------- */

// base -> [bore, OD, width] in mm
export const BEARING_DIMS: Record<string, [number, number, number]> = {
  "608": [8, 22, 7],
  "6000": [10, 26, 8], "6001": [12, 28, 8], "6002": [15, 32, 9], "6003": [17, 35, 10],
  "6004": [20, 42, 12], "6005": [25, 47, 12], "6006": [30, 55, 13], "6007": [35, 62, 14],
  "6008": [40, 68, 15], "6009": [45, 75, 16], "6010": [50, 80, 16],
  "6200": [10, 30, 9], "6201": [12, 32, 10], "6202": [15, 35, 11], "6203": [17, 40, 12],
  "6204": [20, 47, 14], "6205": [25, 52, 15], "6206": [30, 62, 16], "6207": [35, 72, 17],
  "6208": [40, 80, 18], "6209": [45, 85, 19], "6210": [50, 90, 20], "6211": [55, 100, 21],
  "6212": [60, 110, 22],
  "6300": [10, 35, 11], "6301": [12, 37, 12], "6302": [15, 42, 13], "6303": [17, 47, 14],
  "6304": [20, 52, 15], "6305": [25, 62, 17], "6306": [30, 72, 19], "6307": [35, 80, 21],
  "6308": [40, 90, 23], "6309": [45, 100, 25], "6310": [50, 110, 27],
};

/** All standard deep-groove sizes with this bore, e.g. 25 mm -> 6005, 6205, 6305. */
export function bearingsWithBore(bore: number): string[] {
  return Object.entries(BEARING_DIMS)
    .filter(([, [b]]) => b === bore)
    .map(([base]) => base);
}

function bearingFromDims(bore: number, od: number, width?: number): string | null {
  for (const [base, [b, o, w]] of Object.entries(BEARING_DIMS)) {
    if (b === bore && o === od && (width === undefined || w === width)) return base;
  }
  return null;
}

const BEARING_TYPE_NAMES: Array<[RegExp, string]> = [
  [/^(UC[PFLT]?)\d/, "Insert / pillow block bearing"],
  [/^(NU|NJ|NUP|N)\d/, "Cylindrical roller bearing"],
  [/^2[23]\d{3}/, "Spherical roller bearing"],
  [/^3[0-3]\d{3}/, "Tapered roller bearing"],
  [/^(6|16|60|62|63|618|619)/, "Deep groove ball bearing"],
];

export function bearingTypeName(base: string): string {
  for (const [re, name] of BEARING_TYPE_NAMES) if (re.test(base)) return name;
  return "Bearing";
}

/* -------------------------------------------------------------------------- */
/* Rule-based parser                                                          */
/* -------------------------------------------------------------------------- */

export interface RuleParse {
  fields: PartFields;
  confidence: number; // 0..1, how sure the rules are
}

/** "24VDC", "230 V AC", "DC24V", or a bare "230V" (>= 110 V is taken as AC). */
function detectVoltage(u: string): string | null {
  const a = u.match(/(\d{2,3})\s*V\s*(AC|DC)\b|(\d{2,3})\s*(VAC|VDC)\b/);
  if (a) return a[1] ? `${a[1]}V${a[2]}` : `${a[3]}V${a[4].slice(1)}`;
  const b = u.match(/\b(AC|DC)\s*(\d{2,3})\s*V\b/);
  if (b) return `${b[2]}V${b[1]}`;
  const c = u.match(/(\d{2,3})\s*V(OLTS?)?\b/);
  if (c) return Number(c[1]) >= 110 ? `${c[1]}VAC` : `${c[1]}VDC`;
  return null;
}

function detectSeal(u: string): SealType | null {
  if (/(2RS1?|2RSR|2RSH|2RSL|LLU|LLB|DDU|2RU|VV|RS1|-RS\b|\bRS\b|\bSEALED\b|RUBBER\s*SEAL|\bSEAL(ED)?\s*(BOTH|2)\b)/.test(u)) return "SEALED";
  if (/(ZZ|2Z(R)?\b|-Z\b|\bZ\b|\bSHIELD(ED)?\b|METAL\s*(COVER|SHIELD))/.test(u)) return "SHIELDED";
  if (/\bOPEN\b/.test(u)) return "OPEN";
  return null;
}

export function parseWithRules(input: string): RuleParse {
  const text = input.trim();
  const u = ` ${text.toUpperCase().replace(/[_]/g, " ")} `;
  const brand = findBrand(text);

  const mentionsBearing = /\b(BEARING|BRG|BALL\s*BEARING|ROLLER|BEARIN|BERING|BEARNG)\b/.test(u);
  const mentionsBelt = /\b(BELT|V-?BELT|VEE)\b/.test(u);
  const mentionsSensor = /\b(PROX|PROXIMITY|INDUCTIVE|SENSOR)\b/.test(u);
  const mentionsValve = /\b(SOLENOID|VALVE|SOV)\b/.test(u);
  const mentionsSeal = /\b(OIL\s*SEAL|SEAL\s*RING|SHAFT\s*SEAL|TC\s*SEAL|OILSEAL)\b/.test(u) || /\bSEAL\b/.test(u) && !mentionsBearing && !/\d{4}/.test(u);
  const mentionsContactor = /\b(CONTACTOR|CONTACTER)\b/.test(u) || /\b(LC1D\d|3RT\d|MNX\s*\d)/.test(u);

  // ---------- Contactors
  if (mentionsContactor) {
    const f = emptyFields("CONTACTOR");
    f.brand = brand;
    const amp = u.match(/(\d{1,3})\s*(A|AMP|AMPS)\b/);
    const lc1 = u.match(/LC1D(\d{2,3})([A-Z]\d)?/);
    const sie = u.match(/3RT\s*20(1[5-8]|2[3-8])/);
    const mnx = u.match(/MNX\s*(\d{1,3})/);
    if (lc1) { f.currentA = Number(lc1[1]); f.brand ??= "SCHNEIDER"; f.partNumber = lc1[0]; if (lc1[2] === "M7") f.coilVoltage = "230VAC"; if (lc1[2] === "BD") f.coilVoltage = "24VDC"; }
    if (sie) { const map: Record<string, number> = { "15": 7, "16": 9, "17": 12, "18": 16, "23": 9, "24": 12, "25": 17, "26": 25, "27": 32, "28": 38 }; f.currentA = map[sie[1]] ?? null; f.brand ??= "SIEMENS"; f.partNumber = sie[0].replace(/\s/g, ""); }
    if (mnx) { f.currentA = Number(mnx[1]); f.brand ??= "L&T"; f.partNumber = `MNX ${mnx[1]}`; }
    if (amp && !f.currentA) f.currentA = Number(amp[1]);
    f.coilVoltage ??= detectVoltage(u);
    return { fields: f, confidence: f.currentA ? 0.8 : 0.4 };
  }

  // ---------- Proximity sensors
  if (mentionsSensor || /\bM(8|12|18|30)\b.*\b(PNP|NPN)\b|\b(PNP|NPN)\b.*\bM(8|12|18|30)\b/.test(u)) {
    const f = emptyFields("PROX_SENSOR");
    f.brand = brand;
    const thread = u.match(/\bM\s?(8|12|18|30)\b/);
    if (thread) f.threadSize = `M${thread[1]}`;
    const out = u.match(/\b(PNP|NPN)\b/);
    if (out) f.output = out[1] as "PNP" | "NPN";
    if (/\bN\.?\s?C\b|NORMALLY\s*CLOSED/.test(u)) f.contact = "NC";
    else if (/\bN\.?\s?O\b|NORMALLY\s*OPEN/.test(u)) f.contact = "NO";
    const dist = u.match(/(\d{1,2}(?:\.\d)?)\s*MM/);
    if (dist) f.sensingMm = Number(dist[1]);
    const known = [f.threadSize, f.output, f.contact, f.sensingMm].filter(Boolean).length;
    return { fields: f, confidence: known >= 3 ? 0.85 : known >= 1 ? 0.5 : 0.2 };
  }

  // ---------- Solenoid valves
  if (mentionsValve || /\b4V[1-4]10/.test(u)) {
    const f = emptyFields("SOLENOID_VALVE");
    f.brand = brand;
    const airtac = u.match(/\b4V([1-4])10-?(06|08|10|15)\b/);
    if (airtac) {
      f.brand ??= "AIRTAC";
      f.partNumber = `4V${airtac[1]}10-${airtac[2]}`;
      f.valveType = "5/2";
      f.portSize = { "06": "1/8", "08": "1/4", "10": "3/8", "15": "1/2" }[airtac[2]] ?? null;
    }
    const vt = u.match(/\b([35])\s*\/\s*([23])\b/);
    if (vt) f.valveType = `${vt[1]}/${vt[2]}`;
    const port = u.match(/\b(1\/8|1\/4|3\/8|1\/2)\s*("|INCH|IN\b|BSP)?/);
    if (port) f.portSize = port[1];
    f.coilVoltage = detectVoltage(u);
    const known = [f.valveType, f.portSize, f.coilVoltage].filter(Boolean).length;
    return { fields: f, confidence: known >= 2 ? 0.8 : 0.4 };
  }

  // ---------- V-belts
  const belt = u.match(/\b(SPA|SPB|SPC|SPZ|A|B|C|Z)\s?-?\s?(\d{2,4})\b/);
  if (mentionsBelt || (belt && !mentionsBearing && /^\s*(SPA|SPB|SPC|SPZ|A|B|C)\s?-?\d{2,4}\s*$/.test(text.toUpperCase()))) {
    const f = emptyFields("V_BELT");
    f.brand = brand;
    if (belt) {
      f.beltSection = belt[1];
      f.beltLength = Number(belt[2]);
    }
    return { fields: f, confidence: belt ? 0.85 : 0.3 };
  }

  // ---------- Size triples: oil seal or bearing by dimensions
  const dims = u.match(/(\d{1,3})\s*[X*×]\s*(\d{1,3})\s*[X*×]\s*(\d{1,2})/);
  if (dims) {
    const [a, b, c] = [Number(dims[1]), Number(dims[2]), Number(dims[3])];
    const asBearing = bearingFromDims(a, b, c);
    if (mentionsSeal || (!mentionsBearing && !asBearing)) {
      const f = emptyFields("OIL_SEAL");
      f.brand = brand;
      f.sealDims = `${a}X${b}X${c}`;
      return { fields: f, confidence: 0.85 };
    }
    if (asBearing) {
      const f = emptyFields("BEARING");
      f.brand = brand;
      f.bearingBase = asBearing;
      f.sealType = detectSeal(u);
      return { fields: f, confidence: 0.75 };
    }
  }

  // ---------- Bearings by designation
  const bearingRe = /(?<![A-Z0-9])(UC[PFLT]?\s?2\d{2}|NUP?\s?\d{3,4}|NJ\s?\d{3,4}|2[23]\d{3}|3[0-3]\d{3}|16\d{3}|6[0-4]\d{2}|60\d|62\d|608)(?:\s?[-/]?\s?([A-Z0-9/]{1,8}))?(?![0-9])/;
  const m = u.match(bearingRe);
  if (m && (mentionsBearing || brand === null || ["SKF", "FAG", "NTN", "NSK", "KOYO", "TIMKEN", "NBC", "ZKL", "URB", "NACHI", "GENERIC"].includes(brand ?? ""))) {
    const f = emptyFields("BEARING");
    f.brand = brand;
    f.bearingBase = m[1].replace(/\s/g, "");
    f.sealType = detectSeal(u) ?? (m[2] ? detectSeal(` ${m[2]} `) : null);
    const cl = u.match(/\bC([2-5])\b|\/C([2-5])/);
    if (cl) f.clearance = `C${cl[1] ?? cl[2]}`;
    // Keep the designation plus a real suffix (2RS, ZZ, LLU, C3, E1...), never trailing words.
    const suffix = m[2] && /^(?:[0-9A-Z/]*\d[0-9A-Z/]*|ZZ|Z|RS|RZ|LLU|LLB|DDU|VV|E|ECP|EK|ZR)$/.test(m[2]) ? m[2] : "";
    f.partNumber = suffix ? `${m[1].replace(/\s/g, "")}-${suffix}` : m[1].replace(/\s/g, "");
    return { fields: f, confidence: mentionsBearing || brand ? 0.9 : 0.7 };
  }

  if (mentionsBearing) {
    const f = emptyFields("BEARING");
    f.brand = brand;
    const bore = u.match(/(\d{1,3})\s*MM\s*(BORE|SHAFT|ID)|(BORE|SHAFT|ID)\s*(\d{1,3})/);
    const od = u.match(/(\d{2,3})\s*MM?\s*(OD|OUTER)|(OD|OUTER)\s*(\d{2,3})/);
    if (bore && od) {
      const base = bearingFromDims(Number(bore[1] ?? bore[4]), Number(od[1] ?? od[4]));
      if (base) { f.bearingBase = base; f.sealType = detectSeal(u); return { fields: f, confidence: 0.6 }; }
    }
    f.sealType = detectSeal(u);
    return { fields: f, confidence: 0.2 };
  }

  if (mentionsSeal) {
    const f = emptyFields("OIL_SEAL");
    f.brand = brand;
    return { fields: f, confidence: 0.2 };
  }

  // ---------- Unknown: keep the raw token as a part number guess
  const f = emptyFields("OTHER");
  f.brand = brand;
  // Only a token with a digit in it looks like a part number.
  const token = text.match(/(?=[A-Za-z0-9\-/.]*\d)[A-Za-z0-9][A-Za-z0-9\-/.]{3,}/);
  f.partNumber = token ? token[0] : null;
  f.description = text;
  return { fields: f, confidence: 0.1 };
}

/* -------------------------------------------------------------------------- */
/* Keys and labels                                                            */
/* -------------------------------------------------------------------------- */

const SEAL_LABEL: Record<SealType, string> = {
  SEALED: "rubber sealed (2RS)",
  SHIELDED: "metal shielded (ZZ)",
  OPEN: "open (no cover)",
};

/**
 * mode "stock": a real stocked part, so a missing seal means an open bearing.
 * mode "query": a search, so a missing variant means "any variant" and only
 * familyKey is set.
 */
export function buildKeys(f: PartFields, mode: "stock" | "query" = "stock"): PartKeys {
  const specs: Record<string, string | number> = {};
  let equivKey: string | null = null;
  let familyKey: string | null = null;
  let label = "";

  switch (f.category) {
    case "BEARING": {
      if (f.bearingBase) {
        const base = f.bearingBase.toUpperCase().replace(/\s/g, "");
        const dims = BEARING_DIMS[base];
        if (dims) specs.size = `${dims[0]} x ${dims[1]} x ${dims[2]} mm (bore x OD x width)`;
        specs.type = bearingTypeName(base);
        if (f.clearance) specs.clearance = f.clearance;
        familyKey = `BRG-${base}`;
        if (/^(6|16)\d/.test(base)) {
          // Deep groove ball bearings: the seal decides interchangeability.
          const seal: SealType | null = f.sealType ?? (mode === "stock" ? "OPEN" : null);
          equivKey = seal ? `BRG-${base}-${seal}` : null;
          specs.seal = seal ? SEAL_LABEL[seal] : "any seal type";
          label = `${bearingTypeName(base)} ${base}${seal ? `, ${SEAL_LABEL[seal]}` : ""}`;
        } else {
          equivKey = familyKey;
          label = `${bearingTypeName(base)} ${base}`;
        }
      } else label = "Bearing (size not given)";
      break;
    }
    case "V_BELT": {
      if (f.beltSection && f.beltLength) {
        const sec = f.beltSection.toUpperCase();
        equivKey = `BELT-${sec}-${f.beltLength}`;
        // A belt of another length never fits, so the family is the exact size.
        familyKey = equivKey;
        specs.section = sec;
        specs.length = sec.startsWith("SP") ? `${f.beltLength} mm` : `${f.beltLength} inch`;
        label = `V-belt ${sec}${f.beltLength}`;
      } else label = "V-belt (size not given)";
      break;
    }
    case "PROX_SENSOR": {
      const parts = [f.threadSize, f.output, f.contact].filter(Boolean);
      if (f.threadSize) specs.thread = f.threadSize;
      if (f.output) specs.output = f.output;
      if (f.contact) specs.contact = f.contact;
      if (f.sensingMm) specs.sensing = `${f.sensingMm} mm`;
      // Sensing range is a spec, not part of the key: ranking prefers the same range.
      if (f.threadSize && f.output && f.contact) {
        familyKey = `PROX-${f.threadSize}-${f.output}`;
        equivKey = `PROX-${f.threadSize}-${f.output}-${f.contact}`;
      } else if (f.threadSize && f.output) {
        familyKey = `PROX-${f.threadSize}-${f.output}`;
      }
      label = `Inductive proximity sensor ${parts.join(" ")}${f.sensingMm ? `, ${f.sensingMm} mm` : ""}`.trim();
      break;
    }
    case "SOLENOID_VALVE": {
      if (f.valveType) specs.type = f.valveType;
      if (f.portSize) specs.port = `${f.portSize}"`;
      if (f.coilVoltage) specs.coil = f.coilVoltage;
      if (f.valveType && f.portSize) {
        familyKey = `SV-${f.valveType}-${f.portSize}`;
        equivKey = f.coilVoltage ? `SV-${f.valveType}-${f.portSize}-${f.coilVoltage}` : null;
      }
      label = `Solenoid valve ${[f.valveType, f.portSize ? `${f.portSize}"` : null, f.coilVoltage].filter(Boolean).join(" ")}`.trim();
      break;
    }
    case "OIL_SEAL": {
      if (f.sealDims) {
        equivKey = `SEAL-${f.sealDims}`;
        familyKey = equivKey;
        specs.size = `${f.sealDims.replace(/X/g, " x ")} mm (shaft x bore x width)`;
        label = `Oil seal ${f.sealDims.replace(/X/g, "x")}`;
      } else label = "Oil seal (size not given)";
      break;
    }
    case "CONTACTOR": {
      if (f.currentA) specs.rating = `${f.currentA} A (AC-3)`;
      if (f.coilVoltage) specs.coil = f.coilVoltage;
      if (f.currentA) {
        familyKey = `CONT-${f.currentA}A`;
        equivKey = f.coilVoltage ? `CONT-${f.currentA}A-${f.coilVoltage}` : null;
      }
      label = `Power contactor ${f.currentA ? `${f.currentA} A` : ""}${f.coilVoltage ? `, ${f.coilVoltage} coil` : ""}`.trim();
      break;
    }
    default: {
      if (f.partNumber) {
        equivKey = `PN-${normPartNumber(f.partNumber)}`;
        familyKey = equivKey;
      }
      // Keep the part number visible: "Pillow block UCF 206", not just "pillow block".
      const desc = f.description?.trim() ?? "";
      const pn = f.partNumber?.trim() ?? "";
      const hasPn = pn && normPartNumber(desc).includes(normPartNumber(pn));
      label = (pn && !hasPn ? `${desc} ${pn}`.trim() : desc || pn) || "Unidentified part";
      label = label.charAt(0).toUpperCase() + label.slice(1);
    }
  }
  return { equivKey, familyKey, label, specs };
}

/** Human-readable explanation of how a stocked part relates to what was asked. */
export function compatibilityNote(category: string, stockedSpecs: unknown): string | null {
  const s = (stockedSpecs ?? {}) as Record<string, string>;
  switch (category) {
    case "BEARING":
      return `Same size, but this one is ${s.seal ?? "a different type"}. Ask your fitter if that is OK for your machine.`;
    case "PROX_SENSOR":
      return `Same size, but ${s.contact === "NC" ? "NC (normally closed)" : "NO (normally open)"} type. Ask your electrician before fitting.`;
    case "SOLENOID_VALVE":
      return `Same valve, but it works on ${s.coil ?? "a different voltage"}. The coil may need changing.`;
    case "CONTACTOR":
      return `Same size, but it works on ${s.coil ?? "a different voltage"}. Ask your electrician before fitting.`;
    default:
      return null;
  }
}

/** Note shown when the search did not say which variant it needs. */
export function unspecifiedNote(category: string, stockedSpecs: unknown): string | null {
  const s = (stockedSpecs ?? {}) as Record<string, string>;
  switch (category) {
    case "BEARING":
      return s.seal ? `This one is ${s.seal}. Check it is the same as your old part.` : null;
    case "SOLENOID_VALVE":
      return s.coil ? `This one works on ${s.coil}. Check it is the same as your old part.` : null;
    case "CONTACTOR":
      return s.coil ? `This one works on ${s.coil}. Check it is the same as your old part.` : null;
    case "PROX_SENSOR":
      return s.contact ? `This one is ${s.contact} type. Check it is the same as your old part.` : null;
    default:
      return null;
  }
}
