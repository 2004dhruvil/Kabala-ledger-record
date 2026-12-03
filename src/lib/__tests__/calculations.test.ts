import { describe, expect, it } from "vitest";
import {
  calculateBrokerageAmount,
  calculateDealValue,
  calculateQuantity,
  formatContractNumber,
  getFinancialYear,
  getFinancialYearBounds,
  summarizeBrokerage,
} from "../calculations";
import { formatDateDDMMYYYY, formatINR } from "../format";

describe("Quantity and Deal Value Calculations", () => {
  it("computes total kg and quintals accurately", () => {
    const qty = calculateQuantity(400, 50);
    expect(qty.totalKg).toBe(20000);
    expect(qty.totalQuintals).toBe(200);

    const oddQty = calculateQuantity(125, 25);
    expect(oddQty.totalKg).toBe(3125);
    expect(oddQty.totalQuintals).toBe(31.25);
  });

  it("computes deal value across QUINTAL, PER_20KG (Mann), and KG units", () => {
    // 20,000 kg = 200 quintals @ ₹3,650/qtl = ₹7,30,000
    expect(calculateDealValue(20000, 3650, "QUINTAL")).toBe(730000);

    // 25,000 kg = 1,250 mann (20kg units) @ ₹480/20kg = ₹6,00,000
    expect(calculateDealValue(25000, 480, "PER_20KG")).toBe(600000);

    // 1,500 kg @ ₹42/kg = ₹63,000
    expect(calculateDealValue(1500, 42, "KG")).toBe(63000);
  });
});

describe("Brokerage Calculations & Summaries", () => {
  it("computes percentage, per-bag, and per-quintal brokerage", () => {
    expect(
      calculateBrokerageAmount({
        basis: "PERCENT",
        rateValue: 1.0,
        dealValue: 730000,
        bags: 400,
        totalQuintals: 200,
        roundToRupee: true,
      })
    ).toBe(7300);

    expect(
      calculateBrokerageAmount({
        basis: "PER_BAG",
        rateValue: 10,
        dealValue: 500000,
        bags: 300,
        totalQuintals: 150,
        roundToRupee: true,
      })
    ).toBe(3000);

    expect(
      calculateBrokerageAmount({
        basis: "PER_QUINTAL",
        rateValue: 20,
        dealValue: 600000,
        bags: 500,
        totalQuintals: 250,
        roundToRupee: true,
      })
    ).toBe(5000);
  });

  it("rounds or preserves paise according to roundToRupee setting", () => {
    expect(
      calculateBrokerageAmount({
        basis: "PERCENT",
        rateValue: 1.0,
        dealValue: 10055,
        bags: 10,
        totalQuintals: 5,
        roundToRupee: true,
      })
    ).toBe(101);

    expect(
      calculateBrokerageAmount({
        basis: "PERCENT",
        rateValue: 1.0,
        dealValue: 10055,
        bags: 10,
        totalQuintals: 5,
        roundToRupee: false,
      })
    ).toBe(100.55);
  });

  it("summarizes billed, received, pending, and status ignoring soft-deleted payments", () => {
    const partial = summarizeBrokerage([
      {
        amountDue: 7300,
        payments: [
          { amount: 4000, deletedAt: null },
          { amount: 2000, deletedAt: new Date() },
        ],
      },
    ]);
    expect(partial).toEqual({
      billed: 7300,
      received: 4000,
      pending: 3300,
      status: "PARTIAL",
    });

    const paid = summarizeBrokerage([
      { amountDue: 3000, payments: [{ amount: 3000, deletedAt: null }] },
      { amountDue: 3000, payments: [{ amount: 3000, deletedAt: null }] },
    ]);
    expect(paid.status).toBe("PAID");
    expect(paid.pending).toBe(0);
  });
});

describe("Financial Year & Contract Numbering", () => {
  it("computes Indian Apr-Mar financial year correctly", () => {
    expect(getFinancialYear(new Date(2026, 2, 31), 4)).toBe("2025-26"); // 31 March 2026
    expect(getFinancialYear(new Date(2026, 3, 1), 4)).toBe("2026-27"); // 1 April 2026
    expect(getFinancialYear(new Date(2026, 11, 2), 4)).toBe("2026-27"); // 2 Dec 2026
  });

  it("computes FY start and end bounds", () => {
    const { start, end } = getFinancialYearBounds("2026-27", 4);
    expect(formatDateDDMMYYYY(start)).toBe("01/04/2026");
    expect(formatDateDDMMYYYY(end)).toBe("31/03/2027");
  });

  it("formats contract numbers from configurable pattern", () => {
    expect(
      formatContractNumber({
        pattern: "{PREFIX}/{FY}/{SEQ}",
        prefix: "MB",
        financialYear: "2026-27",
        seq: 12,
        seqPadding: 4,
      })
    ).toBe("MB/26-27/0012");
  });

  it("formats Indian currency and dates cleanly", () => {
    expect(formatINR(730000, 0)).toBe("₹7,30,000");
    expect(formatDateDDMMYYYY(new Date(2026, 3, 5))).toBe("05/04/2026");
  });
});

