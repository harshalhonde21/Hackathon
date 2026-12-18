/**
 * Demo data for one industrial cluster around Nagpur.
 * Business names, people and phone numbers are FICTIONAL. Areas and
 * coordinates are real places (approximate), and part numbers follow real
 * manufacturer designations so the equivalence logic can be demonstrated.
 */
import type { PartFields } from "../src/lib/parts.js";

export type SeedBusiness = {
  key: string;
  name: string;
  type: "FACTORY" | "DEALER" | "REPAIR_SHOP";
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

export const BUSINESSES: SeedBusiness[] = [
  // Factories (they need parts, and some hold idle spares)
  { key: "vpc", name: "Vidarbha Precision Castings", type: "FACTORY", area: "MIDC Hingna", address: "Plot B-12, MIDC Hingna, Nagpur 440016", lat: 21.0938, lng: 78.9712, phone: "+91 90000 00101", contactName: "R. Deshmukh (Maintenance)", verified: true, responseRate: 0.7, avgResponseMins: 40 },
  { key: "oca", name: "Orange City Auto Components", type: "FACTORY", area: "MIDC Hingna", address: "Plot C-7, MIDC Hingna, Nagpur 440016", lat: 21.0985, lng: 78.9790, phone: "+91 90000 00102", contactName: "S. Kulkarni (Stores)", verified: true, responseRate: 0.8, avgResponseMins: 25 },
  { key: "ssf", name: "Satpuda Steel Fabricators", type: "FACTORY", area: "MIDC Hingna", address: "Plot D-21, MIDC Hingna, Nagpur 440016", lat: 21.0880, lng: 78.9640, phone: "+91 90000 00103", contactName: "A. Patil (Maintenance)", verified: false, responseRate: 0.6, avgResponseMins: 55 },
  { key: "bpl", name: "Butibori Polymers", type: "FACTORY", area: "Butibori MIDC", address: "Plot K-4, Butibori MIDC, Nagpur 441122", lat: 20.9485, lng: 78.9560, phone: "+91 90000 00104", contactName: "P. Wankhede (Engineering)", verified: true, responseRate: 0.75, avgResponseMins: 35 },
  { key: "wtx", name: "Wainganga Textiles", type: "FACTORY", area: "Butibori MIDC", address: "Plot M-18, Butibori MIDC, Nagpur 441122", lat: 20.9560, lng: 78.9470, phone: "+91 90000 00105", contactName: "N. Bhoyar (Maintenance)", verified: false, responseRate: 0.5, avgResponseMins: 60 },
  { key: "dpp", name: "Deccan Pharma Packaging", type: "FACTORY", area: "MIHAN SEZ", address: "Unit 9, MIHAN SEZ, Nagpur 441108", lat: 21.0425, lng: 79.0395, phone: "+91 90000 00106", contactName: "K. Rao (Engineering)", verified: true, responseRate: 0.85, avgResponseMins: 20 },
  { key: "nfp", name: "Nag River Food Processing", type: "FACTORY", area: "Kalmeshwar MIDC", address: "Plot A-3, Kalmeshwar MIDC, Nagpur 441501", lat: 21.2290, lng: 78.9175, phone: "+91 90000 00107", contactName: "V. Thakre (Maintenance)", verified: false, responseRate: 0.55, avgResponseMins: 50 },
  { key: "kae", name: "Kanhan Agro Equipment", type: "FACTORY", area: "Wadi", address: "Amravati Road, Wadi, Nagpur 440023", lat: 21.1575, lng: 78.9950, phone: "+91 90000 00108", contactName: "M. Raut (Production)", verified: true, responseRate: 0.7, avgResponseMins: 30 },

  // Dealers (stock is their business)
  { key: "gbh", name: "Gandhibagh Bearing House", type: "DEALER", area: "Gandhibagh", address: "Near Gandhibagh Garden, Nagpur 440002", lat: 21.1530, lng: 79.1105, phone: "+91 90000 00201", contactName: "J. Agrawal", verified: true, responseRate: 0.95, avgResponseMins: 10 },
  { key: "iit", name: "Itwari Industrial Traders", type: "DEALER", area: "Itwari", address: "Itwari Main Road, Nagpur 440002", lat: 21.1565, lng: 79.1145, phone: "+91 90000 00202", contactName: "H. Jain", verified: true, responseRate: 0.9, avgResponseMins: 15 },
  { key: "hpt", name: "Hingna Power Transmission Stores", type: "DEALER", area: "Hingna Road", address: "Hingna T-Point, Nagpur 440016", lat: 21.1150, lng: 79.0290, phone: "+91 90000 00203", contactName: "D. Mohite", verified: true, responseRate: 0.9, avgResponseMins: 12 },
  { key: "cap", name: "Central Avenue Pneumatics & Controls", type: "DEALER", area: "Central Avenue", address: "Central Avenue, Nagpur 440018", lat: 21.1495, lng: 79.1000, phone: "+91 90000 00204", contactName: "F. Sheikh", verified: true, responseRate: 0.85, avgResponseMins: 18 },
  { key: "bis", name: "Butibori Industrial Supplies", type: "DEALER", area: "Butibori", address: "Butibori Main Road, Nagpur 441108", lat: 20.9620, lng: 78.9600, phone: "+91 90000 00205", contactName: "G. Meshram", verified: false, responseRate: 0.8, avgResponseMins: 20 },

  // Repair shops (used and reconditioned parts)
  { key: "wmr", name: "Wadi Motor Rewinding Works", type: "REPAIR_SHOP", area: "Wadi", address: "Wadi Naka, Nagpur 440023", lat: 21.1540, lng: 79.0040, phone: "+91 90000 00301", contactName: "B. Nagpure", verified: false, responseRate: 0.75, avgResponseMins: 25 },
  { key: "mmr", name: "MIHAN Machine Repair Centre", type: "REPAIR_SHOP", area: "Khapri (MIHAN)", address: "Wardha Road, Khapri, Nagpur 441108", lat: 21.0560, lng: 79.0515, phone: "+91 90000 00302", contactName: "T. Gajbhiye", verified: true, responseRate: 0.8, avgResponseMins: 20 },
  { key: "kre", name: "Kamptee Road Electricals & Repairs", type: "REPAIR_SHOP", area: "Kamptee Road", address: "Kamptee Road, Nagpur 440026", lat: 21.1810, lng: 79.0890, phone: "+91 90000 00303", contactName: "Y. Khan", verified: false, responseRate: 0.7, avgResponseMins: 30 },
];

/* ----------------------------- Part catalogue ---------------------------- */

export type SeedPart = { brand: string; partNumber: string; fields: Partial<PartFields> & { category: PartFields["category"] }; basePrice: number };

const bearingPrice: Record<string, number> = {
  "608": 45, "6004": 110, "6005": 130, "6201": 70, "6202": 80, "6203": 95, "6204": 120, "6205": 150,
  "6206": 210, "6207": 290, "6208": 360, "6305": 240, "6306": 330, "6308": 520,
};
const BRAND_MULT: Record<string, number> = { SKF: 2.4, FAG: 2.2, NTN: 2.0, NSK: 2.1, GENERIC: 0.8, NBC: 1.2 };

const BEARING_VARIANTS: Array<{ brand: string; sealed: string; shielded: string }> = [
  { brand: "SKF", sealed: "-2RS1", shielded: "-2Z" },
  { brand: "FAG", sealed: "-2RSR", shielded: "-2ZR" },
  { brand: "NTN", sealed: "LLU", shielded: "ZZ" },
  { brand: "NSK", sealed: "DDU", shielded: "ZZ" },
  { brand: "NBC", sealed: "-2RS", shielded: "-ZZ" },
  { brand: "GENERIC", sealed: "-2RS", shielded: "-ZZ" },
];

export function buildCatalogue(): SeedPart[] {
  const parts: SeedPart[] = [];

  for (const base of Object.keys(bearingPrice)) {
    for (const v of BEARING_VARIANTS) {
      const price = Math.round(bearingPrice[base] * BRAND_MULT[v.brand]);
      parts.push({ brand: v.brand, partNumber: `${base}${v.sealed}`, fields: { category: "BEARING", bearingBase: base, sealType: "SEALED" }, basePrice: price });
      parts.push({ brand: v.brand, partNumber: `${base}${v.shielded}`, fields: { category: "BEARING", bearingBase: base, sealType: "SHIELDED" }, basePrice: Math.round(price * 0.95) });
    }
  }
  parts.push(
    { brand: "SKF", partNumber: "6205-2RS1/C3", fields: { category: "BEARING", bearingBase: "6205", sealType: "SEALED", clearance: "C3" }, basePrice: 390 },
    { brand: "NTN", partNumber: "UCP205", fields: { category: "BEARING", bearingBase: "UCP205" }, basePrice: 620 },
    { brand: "GENERIC", partNumber: "UCP205", fields: { category: "BEARING", bearingBase: "UCP205" }, basePrice: 260 },
    { brand: "SKF", partNumber: "22210 E", fields: { category: "BEARING", bearingBase: "22210" }, basePrice: 4200 },
    { brand: "FAG", partNumber: "22210-E1", fields: { category: "BEARING", bearingBase: "22210" }, basePrice: 3900 },
    { brand: "SKF", partNumber: "NU 205 ECP", fields: { category: "BEARING", bearingBase: "NU205" }, basePrice: 1650 },
    { brand: "FAG", partNumber: "NU205-E-TVP2", fields: { category: "BEARING", bearingBase: "NU205" }, basePrice: 1500 },
  );

  for (const [section, lengths, price] of [
    ["A", [36, 38, 40, 42, 45, 48, 51, 55], 180],
    ["B", [50, 55, 60, 65, 72], 290],
  ] as const) {
    for (const len of lengths) {
      for (const [brand, mult] of [["FENNER", 1.2], ["GATES", 1.3], ["DUNLOP", 1.0]] as const) {
        parts.push({ brand, partNumber: `${section}${len}`, fields: { category: "V_BELT", beltSection: section, beltLength: len }, basePrice: Math.round(price * mult + len * 2) });
      }
    }
  }

  const sensors: Array<[string, string, string, "PNP" | "NPN", "NO" | "NC", number, number]> = [
    ["AUTONICS", "PR18-8DP", "M18", "PNP", "NO", 8, 950],
    ["AUTONICS", "PR18-8DN", "M18", "NPN", "NO", 8, 950],
    ["AUTONICS", "PR18-8DP2", "M18", "PNP", "NC", 8, 980],
    ["AUTONICS", "PR12-4DN", "M12", "NPN", "NO", 4, 850],
    ["AUTONICS", "PR12-4DP", "M12", "PNP", "NO", 4, 850],
    ["PEPPERL+FUCHS", "NBB8-18GM50-E2", "M18", "PNP", "NO", 8, 2900],
    ["PEPPERL+FUCHS", "NBB4-12GM50-E0", "M12", "NPN", "NO", 4, 2600],
    ["SICK", "IME18-08BPSZC0S", "M18", "PNP", "NO", 8, 3200],
    ["SICK", "IME12-04BNSZC0S", "M12", "NPN", "NO", 4, 2800],
  ];
  for (const [brand, pn, threadSize, output, contact, sensingMm, price] of sensors) {
    parts.push({ brand, partNumber: pn, fields: { category: "PROX_SENSOR", threadSize, output, contact, sensingMm }, basePrice: price });
  }

  const valves: Array<[string, string, string, string, string, number]> = [
    ["AIRTAC", "4V210-08 DC24V", "5/2", "1/4", "24VDC", 1450],
    ["AIRTAC", "4V210-08 AC230V", "5/2", "1/4", "230VAC", 1500],
    ["AIRTAC", "4V310-10 DC24V", "5/2", "3/8", "24VDC", 1900],
    ["GENERIC", "SV 5/2 1/4 24VDC", "5/2", "1/4", "24VDC", 750],
    ["GENERIC", "SV 3/2 1/4 24VDC", "3/2", "1/4", "24VDC", 650],
  ];
  for (const [brand, pn, valveType, portSize, coilVoltage, price] of valves) {
    parts.push({ brand, partNumber: pn, fields: { category: "SOLENOID_VALVE", valveType, portSize, coilVoltage }, basePrice: price });
  }

  for (const [dims, price] of [["25X40X7", 60], ["30X47X7", 70], ["35X52X7", 80], ["40X62X8", 95], ["45X62X8", 105], ["50X72X8", 130]] as const) {
    for (const [brand, mult] of [["NOK", 2.2], ["CFW", 2.0], ["GENERIC", 1]] as const) {
      parts.push({ brand, partNumber: `${dims} TC`, fields: { category: "OIL_SEAL", sealDims: dims }, basePrice: Math.round(price * mult) });
    }
  }

  const contactors: Array<[string, string, number, string, number]> = [
    ["SCHNEIDER", "LC1D09M7", 9, "230VAC", 1350],
    ["SCHNEIDER", "LC1D09BD", 9, "24VDC", 2100],
    ["SCHNEIDER", "LC1D18M7", 18, "230VAC", 2300],
    ["SCHNEIDER", "LC1D25M7", 25, "230VAC", 3100],
    ["SIEMENS", "3RT2016-1AP01", 9, "230VAC", 1500],
    ["SIEMENS", "3RT2017-1AP01", 12, "230VAC", 1800],
    ["SIEMENS", "3RT2026-1AP00", 25, "230VAC", 3300],
    ["L&T", "MNX 9 230VAC", 9, "230VAC", 1150],
    ["L&T", "MNX 18 230VAC", 18, "230VAC", 1950],
  ];
  for (const [brand, pn, currentA, coilVoltage, price] of contactors) {
    parts.push({ brand, partNumber: pn, fields: { category: "CONTACTOR", currentA, coilVoltage }, basePrice: price });
  }

  return parts;
}

/* -------------------------- Stock placed on purpose ------------------------- */

// Guarantees the headline demo works: a Hingna factory needs a 6205 sealed
// bearing and finds equivalents across brands, including idle stock next door.
export const FIXED_STOCK: Array<{ business: string; brand: string; partNumber: string; qty: number; condition?: "NEW" | "USED" | "REFURBISHED"; surplus?: boolean; daysAgo: number }> = [
  { business: "oca", brand: "NTN", partNumber: "6205LLU", qty: 4, surplus: true, daysAgo: 2 },
  { business: "hpt", brand: "FAG", partNumber: "6205-2RSR", qty: 12, daysAgo: 1 },
  { business: "gbh", brand: "SKF", partNumber: "6205-2RS1", qty: 40, daysAgo: 0 },
  { business: "gbh", brand: "SKF", partNumber: "6205-2RS1/C3", qty: 10, daysAgo: 3 },
  { business: "bis", brand: "GENERIC", partNumber: "6205-2RS", qty: 30, daysAgo: 6 },
  { business: "ssf", brand: "NSK", partNumber: "6205ZZ", qty: 6, surplus: true, daysAgo: 9 },
  { business: "mmr", brand: "SKF", partNumber: "6205-2RS1", qty: 2, condition: "USED", daysAgo: 12 },
  // Sensors and valves for the second demo story.
  { business: "cap", brand: "SICK", partNumber: "IME18-08BPSZC0S", qty: 5, daysAgo: 1 },
  { business: "cap", brand: "AIRTAC", partNumber: "4V210-08 DC24V", qty: 14, daysAgo: 2 },
  { business: "dpp", brand: "PEPPERL+FUCHS", partNumber: "NBB8-18GM50-E2", qty: 3, surplus: true, daysAgo: 4 },
  { business: "iit", brand: "AUTONICS", partNumber: "PR18-8DP", qty: 20, daysAgo: 1 },
  { business: "kre", brand: "SCHNEIDER", partNumber: "LC1D09M7", qty: 3, condition: "REFURBISHED", daysAgo: 5 },
  { business: "hpt", brand: "FENNER", partNumber: "A42", qty: 25, daysAgo: 2 },
  { business: "wtx", brand: "GATES", partNumber: "A42", qty: 6, surplus: true, daysAgo: 15 },
  { business: "iit", brand: "NOK", partNumber: "35X52X7 TC", qty: 50, daysAgo: 3 },
];

/* --------------------- Past requests for the dashboard ------------------- */

// Each becomes a real request via the same broadcast logic the API uses.
export const PAST_REQUESTS: Array<{ requester: string; query: string; qty: number; urgency: "CRITICAL" | "HIGH" | "NORMAL"; cost: number; daysAgo: number; outcome: "FULFILLED" | "CANCELLED" | "OPEN" }> = [
  { requester: "vpc", query: "SKF 6208-2RS1", qty: 2, urgency: "CRITICAL", cost: 40000, daysAgo: 13, outcome: "FULFILLED" },
  { requester: "bpl", query: "A45 belt", qty: 4, urgency: "HIGH", cost: 25000, daysAgo: 12, outcome: "FULFILLED" },
  { requester: "dpp", query: "M18 PNP NO proximity sensor", qty: 1, urgency: "CRITICAL", cost: 60000, daysAgo: 11, outcome: "FULFILLED" },
  { requester: "oca", query: "6305 ZZ bearing", qty: 2, urgency: "HIGH", cost: 30000, daysAgo: 10, outcome: "FULFILLED" },
  { requester: "nfp", query: "oil seal 40x62x8", qty: 6, urgency: "NORMAL", cost: 15000, daysAgo: 10, outcome: "FULFILLED" },
  { requester: "wtx", query: "LC1D18M7", qty: 1, urgency: "HIGH", cost: 20000, daysAgo: 9, outcome: "FULFILLED" },
  { requester: "kae", query: "solenoid valve 5/2 1/4 24VDC", qty: 2, urgency: "HIGH", cost: 18000, daysAgo: 8, outcome: "FULFILLED" },
  { requester: "ssf", query: "UCP205", qty: 2, urgency: "NORMAL", cost: 12000, daysAgo: 8, outcome: "CANCELLED" },
  { requester: "vpc", query: "B60 v belt", qty: 3, urgency: "HIGH", cost: 40000, daysAgo: 7, outcome: "FULFILLED" },
  { requester: "bpl", query: "6206 2RS", qty: 4, urgency: "CRITICAL", cost: 25000, daysAgo: 6, outcome: "FULFILLED" },
  { requester: "dpp", query: "contactor 9A 24VDC", qty: 2, urgency: "HIGH", cost: 60000, daysAgo: 5, outcome: "FULFILLED" },
  { requester: "oca", query: "22210 spherical roller bearing", qty: 1, urgency: "CRITICAL", cost: 30000, daysAgo: 4, outcome: "FULFILLED" },
  { requester: "nfp", query: "M12 NPN NO sensor", qty: 2, urgency: "HIGH", cost: 15000, daysAgo: 3, outcome: "FULFILLED" },
  { requester: "kae", query: "6204 ZZ", qty: 6, urgency: "NORMAL", cost: 18000, daysAgo: 2, outcome: "FULFILLED" },
  { requester: "wtx", query: "A48 belt", qty: 2, urgency: "HIGH", cost: 20000, daysAgo: 1, outcome: "FULFILLED" },
  // Still open, so supplier inboxes have something to answer in the demo.
  { requester: "bpl", query: "Airtac 4V310-10 DC24V", qty: 1, urgency: "CRITICAL", cost: 25000, daysAgo: 0, outcome: "OPEN" },
  { requester: "kae", query: "oil seal 35x52x7", qty: 4, urgency: "HIGH", cost: 18000, daysAgo: 0, outcome: "OPEN" },
];
