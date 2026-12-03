import { z } from "zod";
import type { RateUnit } from "./calculations";

const GUJARATI_DIGITS = "૦૧૨૩૪૫૬૭૮૯";
const DEVANAGARI_DIGITS = "०१२३४५६७८९";

/**
 * Convert Gujarati (૦-૯) and Devanagari (०-९) numerals to ASCII digits (0-9).
 */
export function normalizeIndicDigits(input: string): string {
  let out = "";
  for (const ch of input) {
    const gIdx = GUJARATI_DIGITS.indexOf(ch);
    if (gIdx !== -1) {
      out += String(gIdx);
      continue;
    }
    const dIdx = DEVANAGARI_DIGITS.indexOf(ch);
    if (dIdx !== -1) {
      out += String(dIdx);
      continue;
    }
    out += ch;
  }
  return out;
}

/**
 * Parse DD/MM/YY, DD-MM-YYYY, or YYYY-MM-DD (including Gujarati digits) into YYYY-MM-DD.
 */
export function parseScannedDateToIso(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = normalizeIndicDigits(raw).trim();
  const isoMatch = cleaned.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  const dmyMatch = cleaned.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (dmyMatch) {
    const [, d, m, yRaw] = dmyMatch;
    const y = yRaw.length === 2 ? `20${yRaw}` : yRaw;
    const monthNum = Number(m);
    const dayNum = Number(d);
    if (monthNum >= 1 && monthNum <= 12 && dayNum >= 1 && dayNum <= 31) {
      return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
    }
  }
  return null;
}

export function extractNumber(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) return raw;
  if (typeof raw !== "string") return null;
  const norm = normalizeIndicDigits(raw).replace(/,/g, "");
  const m = norm.match(/\d+(?:\.\d+)?/);
  if (!m) return null;
  const n = Number(m[0]);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function normalizeForMatch(s: string | null | undefined): string {
  if (!s) return "";
  return normalizeIndicDigits(s)
    .toLowerCase()
    .replace(/[.,()\[\]\-_/\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function scoreSimilarity(needle: string, haystack: string): number {
  const a = normalizeForMatch(needle);
  const b = normalizeForMatch(haystack);
  if (!a || !b) return 0;
  if (a === b) return 100;
  if (b.includes(a) || a.includes(b)) return 80;
  const tokensA = a.split(" ").filter((t) => t.length >= 2);
  const tokensB = b.split(" ").filter((t) => t.length >= 2);
  if (tokensA.length === 0 || tokensB.length === 0) return 0;
  let hits = 0;
  for (const ta of tokensA) {
    if (tokensB.some((tb) => tb.includes(ta) || ta.includes(tb))) {
      hits += 1;
    }
  }
  return Math.round((hits / Math.max(tokensA.length, tokensB.length)) * 70);
}

export function fuzzyMatchFirm<T extends { id: string; name: string; codePrefix: string }>(
  firmName: string | null | undefined,
  firms: T[]
): T | null {
  if (!firmName) return null;
  let best: T | null = null;
  let bestScore = 39;
  for (const f of firms) {
    const sc = Math.max(
      scoreSimilarity(firmName, f.name),
      scoreSimilarity(firmName, f.codePrefix)
    );
    if (sc > bestScore) {
      bestScore = sc;
      best = f;
    }
  }
  return best;
}

export function fuzzyMatchParty<T extends { id: string; name: string; city: string }>(
  name: string | null | undefined,
  city: string | null | undefined,
  parties: T[]
): T | null {
  if (!name) return null;
  let best: T | null = null;
  let bestScore = 44;
  for (const p of parties) {
    let sc = scoreSimilarity(name, p.name);
    if (city && p.city && scoreSimilarity(city, p.city) >= 60) {
      sc += 15;
    }
    if (sc > bestScore) {
      bestScore = sc;
      best = p;
    }
  }
  return best;
}

export function fuzzyMatchItem<
  T extends { id: string; nameEn: string; nameGu?: string | null; nameHi?: string | null }
>(itemName: string | null | undefined, items: T[]): T | null {
  if (!itemName) return null;
  let best: T | null = null;
  let bestScore = 39;
  for (const it of items) {
    const sc = Math.max(
      scoreSimilarity(itemName, it.nameEn),
      scoreSimilarity(itemName, it.nameGu || ""),
      scoreSimilarity(itemName, it.nameHi || "")
    );
    if (sc > bestScore) {
      bestScore = sc;
      best = it;
    }
  }
  return best;
}

const geminiResponseSchema = z.object({
  firmName: z.string().nullable().optional(),
  paperContractNo: z.string().nullable().optional(),
  date: z.string().nullable().optional(),
  sellerName: z.string().nullable().optional(),
  sellerCity: z.string().nullable().optional(),
  buyerName: z.string().nullable().optional(),
  buyerCity: z.string().nullable().optional(),
  itemName: z.string().nullable().optional(),
  bags: z.union([z.number(), z.string()]).nullable().optional(),
  bhartiKg: z.union([z.number(), z.string()]).nullable().optional(),
  rate: z.union([z.number(), z.string()]).nullable().optional(),
  rateUnit: z.enum(["QUINTAL", "PER_20KG", "KG"]).nullable().optional(),
  conditionText: z.string().nullable().optional(),
  noteSentDate: z.string().nullable().optional(),
  remarks: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
});

export interface ScanKabalaResult {
  extracted: {
    firmName: string | null;
    paperContractNo: string | null;
    date: string | null;
    sellerName: string | null;
    sellerCity: string | null;
    buyerName: string | null;
    buyerCity: string | null;
    itemName: string | null;
    bags: number | null;
    bhartiKg: number | null;
    rate: number | null;
    rateUnit: RateUnit | null;
    conditionText: string | null;
    noteSentDate: string | null;
    remarks: string | null;
    notes: string | null;
  };
  matched: {
    firmId: string | null;
    sellerId: string | null;
    buyerId: string | null;
    itemId: string | null;
  };
}

export async function scanKabalaImage(params: {
  buffer: Buffer;
  mimeType: string;
  apiKey: string;
  firms: Array<{ id: string; name: string; codePrefix: string }>;
  parties: Array<{ id: string; name: string; city: string }>;
  items: Array<{ id: string; nameEn: string; nameGu: string | null; nameHi: string | null }>;
}): Promise<ScanKabalaResult> {
  const { buffer, mimeType, apiKey, firms, parties, items } = params;

  const knownFirms = firms.map((f) => f.name).join(", ");
  const knownItems = items
    .map((i) => [i.nameEn, i.nameGu, i.nameHi].filter(Boolean).join(" / "))
    .join("; ");

  const prompt = `You are an expert OCR assistant for an Indian rice/grain brokerage business in Gujarat (Kabala / Sauda Chithi / Contract Form).
Read this paper contract form image carefully. Printed labels are usually in English/Hindi (e.g., MEGHNA BROKERS, NO., DATE, SELLER M/s., Buyer M/s., मालकी जात / Item, दागीना / Bags, भरती / Bharti, कन्डीशन / Condition, भाव / Bhav / Rate, सोदे की नोंध दोनो पार्टीयोको भेजी है).
Handwriting is often in Gujarati script and Gujarati numerals (૦=0, ૧=1, ૨=2, ૩=3, ૪=4, ૫=5, ૬=6, ૭=7, ૮=8, ૯=9).

Known firms: ${knownFirms || "Meghna Brokers, Meet Broker, Pooja Canvassing, Abhi Canvassing"}
Known items: ${knownItems}

Extract the fields into strict JSON with these exact keys (use null if blank or unreadable):
{
  "firmName": string | null,
  "paperContractNo": string | null (convert Gujarati digits to ASCII digits, e.g. "497"),
  "date": string | null (in YYYY-MM-DD format, converting Gujarati/DD-MM-YY dates like 10/11/25 -> "2025-11-10"),
  "sellerName": string | null (keep Gujarati or English text cleanly as written, without "M/s."),
  "sellerCity": string | null,
  "buyerName": string | null (without "M/s."),
  "buyerCity": string | null,
  "itemName": string | null (text written next to मालकी जात),
  "bags": number | null (numeric count next to दागीना, converting Gujarati digits e.g. ૪૦૦ -> 400),
  "bhartiKg": number | null (weight per bag in kg next to भरती, null if blank),
  "rate": number | null (numeric rate next to भाव, converting Gujarati digits e.g. ૧૭૨૫ -> 1725),
  "rateUnit": "QUINTAL" | "PER_20KG" | "KG" | null (guess if unit is indicated, otherwise null),
  "conditionText": string | null (text next to कन्डीशन),
  "noteSentDate": string | null (date written below "सोदे की नोंध दोनो पार्टीयोको भेजी है" in YYYY-MM-DD),
  "remarks": string | null,
  "notes": string | null (brief note on any handwritten fields that were faint or uncertain)
}`;

  const candidateModels = Array.from(
    new Set(
      [
        process.env.GEMINI_OCR_MODEL,
        "gemini-3.5-flash-lite",
        "gemini-2.5-flash",
      ].filter((m): m is string => Boolean(m))
    )
  );

  let json: {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  } | null = null;
  let lastError = "";

  for (const model of candidateModels) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              {
                inlineData: {
                  mimeType: mimeType || "image/jpeg",
                  data: buffer.toString("base64"),
                },
              },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.1,
        },
      }),
    });

    if (res.ok) {
      json = await res.json();
      break;
    }

    const errText = await res.text().catch(() => "");
    lastError = `OCR service error (${res.status}): ${errText.slice(0, 200)}`;
    if (res.status !== 404) {
      throw new Error(lastError);
    }
  }

  if (!json) {
    throw new Error(lastError || "OCR service failed on all candidate models.");
  }
  const rawText: string | undefined =
    json?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new Error("OCR service returned an empty response.");
  }

  let parsedRaw: unknown;
  try {
    parsedRaw = JSON.parse(rawText);
  } catch {
    const match = rawText.match(/\{[\s\S]*\}/);
    if (!match) throw new Error("OCR output was not valid JSON.");
    parsedRaw = JSON.parse(match[0]);
  }

  const parsed = geminiResponseSchema.parse(parsedRaw);

  const paperContractNo = parsed.paperContractNo
    ? normalizeIndicDigits(parsed.paperContractNo).trim()
    : null;
  const date = parseScannedDateToIso(parsed.date);
  const noteSentDate = parseScannedDateToIso(parsed.noteSentDate);
  const bags = extractNumber(parsed.bags);
  const bhartiKg = extractNumber(parsed.bhartiKg);
  const rate = extractNumber(parsed.rate);

  const matchedFirm = fuzzyMatchFirm(parsed.firmName, firms);
  const matchedSeller = fuzzyMatchParty(parsed.sellerName, parsed.sellerCity, parties);
  const matchedBuyer = fuzzyMatchParty(parsed.buyerName, parsed.buyerCity, parties);
  const matchedItem = fuzzyMatchItem(parsed.itemName, items);

  return {
    extracted: {
      firmName: parsed.firmName ?? null,
      paperContractNo,
      date,
      sellerName: parsed.sellerName ?? null,
      sellerCity: parsed.sellerCity ?? null,
      buyerName: parsed.buyerName ?? null,
      buyerCity: parsed.buyerCity ?? null,
      itemName: parsed.itemName ?? null,
      bags,
      bhartiKg,
      rate,
      rateUnit: parsed.rateUnit ?? null,
      conditionText: parsed.conditionText ?? null,
      noteSentDate,
      remarks: parsed.remarks ?? null,
      notes: parsed.notes ?? null,
    },
    matched: {
      firmId: matchedFirm?.id ?? null,
      sellerId: matchedSeller?.id ?? null,
      buyerId: matchedBuyer?.id ?? null,
      itemId: matchedItem?.id ?? null,
    },
  };
}

