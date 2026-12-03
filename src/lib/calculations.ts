export type RateUnit = "QUINTAL" | "PER_20KG" | "KG";
export type BrokerageBasis = "PERCENT" | "PER_BAG" | "PER_QUINTAL";
export type BrokeragePayer = "SELLER" | "BUYER" | "BOTH";
export type DealStatus = "OPEN" | "DELIVERED" | "SETTLED" | "CANCELLED" | "REJECTED";

/**
 * Compute total weight in kg and quintals from bags and bharti (kg per bag).
 */
export function calculateQuantity(bags: number, bhartiKg: number): {
  totalKg: number;
  totalQuintals: number;
} {
  const safeBags = Number.isFinite(bags) && bags > 0 ? bags : 0;
  const safeBharti = Number.isFinite(bhartiKg) && bhartiKg > 0 ? bhartiKg : 0;
  const totalKg = roundToTwo(safeBags * safeBharti);
  const totalQuintals = roundToThree(totalKg / 100);
  return { totalKg, totalQuintals };
}

/**
 * Compute total deal value in INR from totalKg, rate, and rateUnit.
 * - QUINTAL: (totalKg / 100) * rate
 * - PER_20KG: (totalKg / 20) * rate (standard Gujarat "mann" / 20kg unit)
 * - KG: totalKg * rate
 */
export function calculateDealValue(
  totalKg: number,
  rate: number,
  rateUnit: RateUnit
): number {
  if (!Number.isFinite(totalKg) || !Number.isFinite(rate) || totalKg <= 0 || rate <= 0) {
    return 0;
  }
  let raw = 0;
  switch (rateUnit) {
    case "QUINTAL":
      raw = (totalKg / 100) * rate;
      break;
    case "PER_20KG":
      raw = (totalKg / 20) * rate;
      break;
    case "KG":
      raw = totalKg * rate;
      break;
  }
  return roundToTwo(raw);
}

/**
 * Compute brokerage amount in INR for a given basis and rateValue.
 * - PERCENT: dealValue * (rateValue / 100)
 * - PER_BAG: bags * rateValue
 * - PER_QUINTAL: totalQuintals * rateValue
 */
export function calculateBrokerageAmount(params: {
  basis: BrokerageBasis;
  rateValue: number;
  dealValue: number;
  bags: number;
  totalQuintals: number;
  roundToRupee?: boolean;
}): number {
  const { basis, rateValue, dealValue, bags, totalQuintals, roundToRupee = true } = params;
  if (!Number.isFinite(rateValue) || rateValue <= 0) return 0;

  let raw = 0;
  switch (basis) {
    case "PERCENT":
      raw = dealValue * (rateValue / 100);
      break;
    case "PER_BAG":
      raw = bags * rateValue;
      break;
    case "PER_QUINTAL":
      raw = totalQuintals * rateValue;
      break;
  }

  if (roundToRupee) {
    return Math.round(raw);
  }
  return roundToTwo(raw);
}

/**
 * Derive Indian Financial Year label (e.g., "2026-27") from a date and fyStartMonth (default 4 = April).
 */
export function getFinancialYear(date: Date, fyStartMonth = 4): string {
  const month = date.getMonth() + 1; // 1..12
  const year = date.getFullYear();
  const startYear = month >= fyStartMonth ? year : year - 1;
  const endShort = String((startYear + 1) % 100).padStart(2, "0");
  return `${startYear}-${endShort}`;
}

/**
 * Return start and end Date bounds (inclusive) for a financial year string like "2026-27".
 */
export function getFinancialYearBounds(fy: string, fyStartMonth = 4): {
  start: Date;
  end: Date;
} {
  const startYear = parseInt(fy.split("-")[0], 10);
  const start = new Date(startYear, fyStartMonth - 1, 1, 0, 0, 0, 0);
  const end = new Date(startYear + 1, fyStartMonth - 1, 0, 23, 59, 59, 999);
  return { start, end };
}

/**
 * Format contract number using configurable pattern, e.g. "{PREFIX}/{FY}/{SEQ}".
 */
export function formatContractNumber(params: {
  pattern: string;
  prefix: string;
  financialYear: string;
  seq: number;
  seqPadding?: number;
}): string {
  const { pattern, prefix, financialYear, seq, seqPadding = 4 } = params;
  const shortFy = financialYear.replace(/^(\d{2})(\d{2})-(\d{2})$/, "$2-$3");
  const paddedSeq = String(seq).padStart(seqPadding, "0");
  return pattern
    .replaceAll("{PREFIX}", prefix)
    .replaceAll("{FY}", shortFy)
    .replaceAll("{FULL_FY}", financialYear)
    .replaceAll("{SEQ}", paddedSeq)
    .replaceAll("{NUM}", String(seq));
}

/**
 * Compute brokerage summary (billed, received, pending, status) from entries & payments.
 */
export function summarizeBrokerage(
  entries: Array<{
    amountDue: number;
    payments: Array<{ amount: number; deletedAt?: Date | null }>;
  }>
): {
  billed: number;
  received: number;
  pending: number;
  status: "NONE" | "PENDING" | "PARTIAL" | "PAID";
} {
  let billed = 0;
  let received = 0;
  for (const entry of entries) {
    billed += entry.amountDue || 0;
    for (const p of entry.payments || []) {
      if (!p.deletedAt) {
        received += p.amount || 0;
      }
    }
  }
  billed = roundToTwo(billed);
  received = roundToTwo(received);
  const pending = Math.max(0, roundToTwo(billed - received));

  let status: "NONE" | "PENDING" | "PARTIAL" | "PAID" = "NONE";
  if (billed > 0) {
    if (pending <= 0) status = "PAID";
    else if (received > 0) status = "PARTIAL";
    else status = "PENDING";
  }

  return { billed, received, pending, status };
}

export function roundToTwo(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function roundToThree(n: number): number {
  return Math.round((n + Number.EPSILON) * 1000) / 1000;
}

