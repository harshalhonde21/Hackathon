/**
 * Turns whatever the user typed (or a photo) into a structured understanding.
 * Order, cheapest first:
 *   1. Catalogue lookup: the query contains a part number we already know.
 *   2. Rules: confident regex parse (no AI cost).
 *   3. AI: free text, other languages, vague descriptions.
 */
import { prisma } from "../db.js";
import { aiEnabled, aiIdentifyPhoto, aiParseQuery } from "./ai.js";
import { bearingsWithBore, buildKeys, findBrand, normPartNumber, parseWithRules, type Category, type PartFields } from "./parts.js";

export interface Understanding {
  query: string;
  source: "catalogue" | "rules" | "ai" | "ai-photo" | "text";
  category: Category;
  label: string;
  equivKey: string | null;
  familyKey: string | null;
  // Several possible sizes, e.g. "25 mm bore bearing" -> 6005 / 6205 / 6305.
  altKeys?: string[];
  specs: Record<string, string | number>;
  brand: string | null;
  partNumberNorm: string | null;
  confidence: number;
  interpretation: string;
  fields: PartFields | null;
}

async function catalogueLookup(query: string): Promise<Understanding | null> {
  const tokens = query.split(/[\s,;]+/).filter(Boolean);
  const candidates = new Set<string>();
  for (let i = 0; i < tokens.length; i++) {
    for (let j = i + 1; j <= Math.min(tokens.length, i + 3); j++) {
      const n = normPartNumber(tokens.slice(i, j).join(""));
      if (n.length >= 5) candidates.add(n);
    }
  }
  if (candidates.size === 0) return null;
  const parts = await prisma.part.findMany({ where: { partNumberNorm: { in: [...candidates] } } });
  if (parts.length === 0) return null;
  // Prefer the longest (most specific) match.
  const part = parts.sort((a, b) => b.partNumberNorm.length - a.partNumberNorm.length)[0];
  return {
    query,
    source: "catalogue",
    category: part.category as Category,
    label: part.name,
    equivKey: part.equivKey,
    familyKey: part.familyKey,
    specs: (part.specs ?? {}) as Record<string, string | number>,
    // Only treat the brand as wanted if the user actually typed it.
    brand: findBrand(query),
    partNumberNorm: part.partNumberNorm,
    confidence: 0.95,
    interpretation: `${part.brand} ${part.partNumber}: ${part.name}`,
    fields: null,
  };
}

function fromFields(query: string, fields: PartFields, source: Understanding["source"], confidence: number, interpretation?: string): Understanding {
  const keys = buildKeys(fields, "query");
  return {
    query,
    source,
    category: fields.category,
    label: keys.label,
    equivKey: keys.equivKey,
    familyKey: keys.familyKey,
    specs: keys.specs,
    brand: fields.brand,
    partNumberNorm: fields.partNumber ? normPartNumber(fields.partNumber) : null,
    confidence,
    interpretation: interpretation || keys.label,
    fields,
  };
}

// Small in-memory cache so a search followed by an urgent request for the
// same text does not pay for a second AI call.
const cache = new Map<string, Understanding>();
const CACHE_MAX = 500;
const cacheKey = (q: string) => q.trim().toLowerCase().replace(/\s+/g, " ");

export function rememberUnderstanding(u: Understanding) {
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value as string);
  cache.set(cacheKey(u.query), u);
}

export async function understandQuery(query: string): Promise<Understanding> {
  const cached = cache.get(cacheKey(query));
  if (cached) return cached;
  const u = await understandUncached(query);
  if (u.source === "ai") rememberUnderstanding(u);
  return u;
}

async function understandUncached(query: string): Promise<Understanding> {
  const q = query.trim();
  const hit = await catalogueLookup(q);
  if (hit) return hit;

  const rules = parseWithRules(q);
  const ruleKeys = buildKeys(rules.fields, "query");
  if (rules.confidence >= 0.75 && (ruleKeys.equivKey || ruleKeys.familyKey)) {
    return fromFields(q, rules.fields, "rules", rules.confidence);
  }

  // "25mm shaft wala bearing": the rules turn a shaft size into the exact bearing sizes.
  const bySize = boreOnlyBearing(q, rules.fields);

  if (aiEnabled()) {
    const ai = await aiParseQuery(q);
    if (ai) {
      const u = fromFields(q, ai.fields, "ai", ai.confidence, ai.interpretation);
      // Only a shaft size was typed: show every bearing that fits it, not one size the AI guessed.
      const guessedNumber = !!bySize && u.category === "BEARING" && !!ai.fields.bearingBase && !q.includes(ai.fields.bearingBase);
      if (ai.confidence >= 0.5 && (u.equivKey || u.familyKey) && !guessedNumber) return u;
      // The AI only knew the kind of part ("a bearing"): a size the rules found is more useful.
      const aiBySize = bySize ?? boreOnlyBearing(q, ai.fields);
      if (aiBySize) return aiBySize;
      // A vague guess ("unclear request") is worse than an honest "not found".
      if (ai.confidence >= 0.5 && u.category !== "OTHER") return u;
    }
  }

  if (ruleKeys.equivKey || ruleKeys.familyKey) return fromFields(q, rules.fields, "rules", rules.confidence);
  if (bySize) return bySize;
  return { ...fromFields(q, rules.fields, "text", rules.confidence), source: "text" };
}

export async function understandPhoto(imageDataUrl: string, hint?: string): Promise<Understanding | null> {
  const ai = await aiIdentifyPhoto(imageDataUrl, hint);
  if (!ai) return null;
  const query = ai.interpretation;
  // A readable part number on the label may already be in our catalogue.
  let u: Understanding | null = null;
  if (ai.fields.partNumber) {
    const hit = await catalogueLookup(`${ai.fields.brand ?? ""} ${ai.fields.partNumber}`);
    if (hit) u = { ...hit, source: "ai-photo", query };
  }
  u ??= fromFields(query, ai.fields, "ai-photo", ai.confidence, ai.interpretation);
  // The frontend raises an urgent request with the interpretation as its text.
  rememberUnderstanding(u);
  return u;
}

/** "25mm shaft bearing, sealed" without AI: every standard bearing with that bore. */
function boreOnlyBearing(q: string, fields: PartFields): Understanding | null {
  if (fields.category !== "BEARING") return null;
  const m = q.toUpperCase().match(/(\d{1,3})\s*MM\b/);
  if (!m) return null;
  const bases = bearingsWithBore(Number(m[1]));
  if (bases.length === 0) return null;
  const seal = fields.sealType;
  const altKeys = bases.map((b) => (seal ? `BRG-${b}-${seal}` : `BRG-${b}`));
  const sealText = seal === "SEALED" ? ", rubber sealed" : seal === "SHIELDED" ? ", metal shielded" : "";
  return {
    query: q,
    source: "rules",
    category: "BEARING",
    label: `Bearing for ${m[1]} mm shaft${sealText} (${bases.join(" / ")})`,
    equivKey: null,
    familyKey: null,
    altKeys,
    specs: { bore: `${m[1]} mm`, candidates: bases.join(", "), ...(seal ? { seal: sealText.slice(2) } : {}) },
    brand: fields.brand,
    partNumberNorm: null,
    confidence: 0.5,
    interpretation: `Any standard ball bearing with a ${m[1]} mm bore${sealText}. Check the outer diameter with the supplier.`,
    fields,
  };
}
