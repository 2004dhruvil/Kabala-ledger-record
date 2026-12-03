import { prisma } from "./db";
import {
  getFinancialYear,
  getFinancialYearBounds,
  roundToThree,
  roundToTwo,
  summarizeBrokerage,
} from "./calculations";
import { formatDateDDMMYYYY, formatIndianNumber, formatINR } from "./format";

export type ReportType =
  | "daily"
  | "monthly"
  | "yearly"
  | "party"
  | "item"
  | "firm"
  | "brokerage"
  | "yearEnd";

export interface ReportQuery {
  type: ReportType;
  firmId?: string;
  partyId?: string;
  fy?: string;
  from?: string;
  to?: string;
  accessibleFirmIds: string[];
  isOwner: boolean;
}

export interface ReportResult {
  title: string;
  subtitle: string;
  columns: string[];
  rows: Array<Array<string | number>>;
  totalsRow?: Array<string | number>;
  availableFys: string[];
}

export async function generateReportData(query: ReportQuery): Promise<ReportResult> {
  const settings = await prisma.appSettings.findUnique({ where: { id: 1 } });
  const fyStartMonth = settings?.fyStartMonth ?? 4;
  const currentFy = query.fy || getFinancialYear(new Date(), fyStartMonth);

  const firmFilter = query.firmId
    ? { firmId: query.firmId }
    : query.isOwner
    ? {}
    : { firmId: { in: query.accessibleFirmIds } };

  let dateFilter: { gte?: Date; lte?: Date } | undefined;
  if (query.from || query.to) {
    dateFilter = {};
    if (query.from) dateFilter.gte = new Date(`${query.from}T00:00:00.000`);
    if (query.to) dateFilter.lte = new Date(`${query.to}T23:59:59.999`);
  } else if (query.type === "yearly" || query.type === "yearEnd" || query.type === "party" || query.type === "firm" || query.type === "item") {
    const bounds = getFinancialYearBounds(currentFy, fyStartMonth);
    dateFilter = { gte: bounds.start, lte: bounds.end };
  }

  const allFyRows = await prisma.deal.findMany({
    where: { deletedAt: null, ...firmFilter },
    select: { financialYear: true },
    distinct: ["financialYear"],
    orderBy: { financialYear: "desc" },
  });
  const availableFys = Array.from(new Set([currentFy, ...allFyRows.map((r) => r.financialYear)])).sort().reverse();

  const deals = await prisma.deal.findMany({
    where: {
      deletedAt: null,
      ...firmFilter,
      ...(dateFilter ? { date: dateFilter } : {}),
      ...(query.partyId
        ? { OR: [{ sellerId: query.partyId }, { buyerId: query.partyId }] }
        : {}),
    },
    include: {
      firm: { select: { id: true, name: true, codePrefix: true } },
      seller: { select: { id: true, name: true, city: true } },
      buyer: { select: { id: true, name: true, city: true } },
      item: { select: { id: true, nameEn: true, nameGu: true } },
      brokerageEntries: {
        include: {
          payerParty: { select: { id: true, name: true, city: true } },
          payments: { where: { deletedAt: null } },
        },
      },
    },
    orderBy: [{ date: "asc" }, { contractSeq: "asc" }],
  });

  const activeDeals = deals.filter((d) => d.status !== "CANCELLED" && d.status !== "REJECTED");
  const rangeLabel =
    query.from || query.to
      ? `${query.from ? formatDateDDMMYYYY(query.from) : "Start"} to ${query.to ? formatDateDDMMYYYY(query.to) : "Today"}`
      : `FY ${currentFy}`;

  if (query.type === "daily") {
    const dayMap = new Map<string, { deals: number; bags: number; qtl: number; value: number; billed: number }>();
    for (const d of activeDeals) {
      const key = formatDateDDMMYYYY(d.date);
      const cur = dayMap.get(key) ?? { deals: 0, bags: 0, qtl: 0, value: 0, billed: 0 };
      const brok = summarizeBrokerage(d.brokerageEntries);
      cur.deals += 1;
      cur.bags += d.bags;
      cur.qtl = roundToThree(cur.qtl + d.totalQuintals);
      cur.value = roundToTwo(cur.value + d.dealValue);
      cur.billed = roundToTwo(cur.billed + brok.billed);
      dayMap.set(key, cur);
    }
    const rows = Array.from(dayMap.entries()).map(([day, s]) => [
      day,
      s.deals,
      formatIndianNumber(s.bags, 0),
      formatIndianNumber(s.qtl, 2),
      formatINR(s.value, 0),
      formatINR(s.billed, 0),
    ]);
    const tot = Array.from(dayMap.values()).reduce(
      (a, s) => ({
        deals: a.deals + s.deals,
        bags: a.bags + s.bags,
        qtl: roundToThree(a.qtl + s.qtl),
        value: roundToTwo(a.value + s.value),
        billed: roundToTwo(a.billed + s.billed),
      }),
      { deals: 0, bags: 0, qtl: 0, value: 0, billed: 0 }
    );
    return {
      title: "Daily Deals Summary",
      subtitle: rangeLabel,
      columns: ["Date", "Deals", "Bags", "Quintals", "Deal Value", "Brokerage Billed"],
      rows,
      totalsRow: [
        "Total",
        tot.deals,
        formatIndianNumber(tot.bags, 0),
        formatIndianNumber(tot.qtl, 2),
        formatINR(tot.value, 0),
        formatINR(tot.billed, 0),
      ],
      availableFys,
    };
  }

  if (query.type === "monthly" || query.type === "yearly") {
    const monthMap = new Map<string, { label: string; deals: number; bags: number; qtl: number; value: number; billed: number; received: number }>();
    for (const d of activeDeals) {
      const dt = new Date(d.date);
      const sortKey = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
      const label = dt.toLocaleDateString("en-IN", { month: "short", year: "numeric" });
      const cur = monthMap.get(sortKey) ?? { label, deals: 0, bags: 0, qtl: 0, value: 0, billed: 0, received: 0 };
      const brok = summarizeBrokerage(d.brokerageEntries);
      cur.deals += 1;
      cur.bags += d.bags;
      cur.qtl = roundToThree(cur.qtl + d.totalQuintals);
      cur.value = roundToTwo(cur.value + d.dealValue);
      cur.billed = roundToTwo(cur.billed + brok.billed);
      cur.received = roundToTwo(cur.received + brok.received);
      monthMap.set(sortKey, cur);
    }
    const sorted = Array.from(monthMap.entries()).sort((a, b) => a[0].localeCompare(b[0]));
    const rows = sorted.map(([, s]) => [
      s.label,
      s.deals,
      formatIndianNumber(s.bags, 0),
      formatIndianNumber(s.qtl, 2),
      formatINR(s.value, 0),
      formatINR(s.billed, 0),
      formatINR(s.received, 0),
      formatINR(Math.max(0, s.billed - s.received), 0),
    ]);
    const tot = sorted.reduce(
      (a, [, s]) => ({
        deals: a.deals + s.deals,
        bags: a.bags + s.bags,
        qtl: roundToThree(a.qtl + s.qtl),
        value: roundToTwo(a.value + s.value),
        billed: roundToTwo(a.billed + s.billed),
        received: roundToTwo(a.received + s.received),
      }),
      { deals: 0, bags: 0, qtl: 0, value: 0, billed: 0, received: 0 }
    );
    return {
      title: query.type === "yearly" ? `Financial Year Summary (${currentFy})` : "Monthly Summary",
      subtitle: rangeLabel,
      columns: ["Month", "Deals", "Bags", "Quintals", "Deal Value", "Brokerage Billed", "Received", "Pending"],
      rows,
      totalsRow: [
        "Total",
        tot.deals,
        formatIndianNumber(tot.bags, 0),
        formatIndianNumber(tot.qtl, 2),
        formatINR(tot.value, 0),
        formatINR(tot.billed, 0),
        formatINR(tot.received, 0),
        formatINR(Math.max(0, tot.billed - tot.received), 0),
      ],
      availableFys,
    };
  }

  if (query.type === "party") {
    const rows = deals.map((d) => {
      const brok = summarizeBrokerage(d.brokerageEntries);
      return [
        formatDateDDMMYYYY(d.date),
        d.contractNo,
        d.firm.name,
        `${d.seller.name} (${d.seller.city})`,
        `${d.buyer.name} (${d.buyer.city})`,
        d.item.nameEn,
        formatIndianNumber(d.bags, 0),
        formatIndianNumber(d.totalQuintals, 2),
        formatINR(d.dealValue, 0),
        formatINR(brok.billed, 0),
        formatINR(brok.pending, 0),
        d.status,
      ];
    });
    const tot = activeDeals.reduce(
      (a, d) => {
        const brok = summarizeBrokerage(d.brokerageEntries);
        a.bags += d.bags;
        a.qtl = roundToThree(a.qtl + d.totalQuintals);
        a.val = roundToTwo(a.val + d.dealValue);
        a.billed = roundToTwo(a.billed + brok.billed);
        a.pending = roundToTwo(a.pending + brok.pending);
        return a;
      },
      { bags: 0, qtl: 0, val: 0, billed: 0, pending: 0 }
    );
    return {
      title: "Party-wise Deal Statement",
      subtitle: rangeLabel,
      columns: [
        "Date",
        "Contract No.",
        "Firm",
        "Seller",
        "Buyer",
        "Item",
        "Bags",
        "Quintals",
        "Deal Value",
        "Brokerage",
        "Pending Brok.",
        "Status",
      ],
      rows,
      totalsRow: [
        "Active Totals",
        `${activeDeals.length} deals`,
        "",
        "",
        "",
        "",
        formatIndianNumber(tot.bags, 0),
        formatIndianNumber(tot.qtl, 2),
        formatINR(tot.val, 0),
        formatINR(tot.billed, 0),
        formatINR(tot.pending, 0),
        "",
      ],
      availableFys,
    };
  }

  if (query.type === "item") {
    const itemMap = new Map<string, { name: string; deals: number; bags: number; qtl: number; value: number; billed: number }>();
    for (const d of activeDeals) {
      const cur = itemMap.get(d.itemId) ?? {
        name: d.item.nameGu ? `${d.item.nameEn} (${d.item.nameGu})` : d.item.nameEn,
        deals: 0,
        bags: 0,
        qtl: 0,
        value: 0,
        billed: 0,
      };
      const brok = summarizeBrokerage(d.brokerageEntries);
      cur.deals += 1;
      cur.bags += d.bags;
      cur.qtl = roundToThree(cur.qtl + d.totalQuintals);
      cur.value = roundToTwo(cur.value + d.dealValue);
      cur.billed = roundToTwo(cur.billed + brok.billed);
      itemMap.set(d.itemId, cur);
    }
    const items = Array.from(itemMap.values()).sort((a, b) => b.value - a.value);
    const rows = items.map((s) => [
      s.name,
      s.deals,
      formatIndianNumber(s.bags, 0),
      formatIndianNumber(s.qtl, 2),
      formatINR(s.value, 0),
      formatINR(s.billed, 0),
    ]);
    const tot = items.reduce(
      (a, s) => ({
        deals: a.deals + s.deals,
        bags: a.bags + s.bags,
        qtl: roundToThree(a.qtl + s.qtl),
        value: roundToTwo(a.value + s.value),
        billed: roundToTwo(a.billed + s.billed),
      }),
      { deals: 0, bags: 0, qtl: 0, value: 0, billed: 0 }
    );
    return {
      title: "Item-wise Summary",
      subtitle: rangeLabel,
      columns: ["Item / Quality", "Deals", "Bags", "Quintals", "Deal Value", "Brokerage Billed"],
      rows,
      totalsRow: [
        "Total",
        tot.deals,
        formatIndianNumber(tot.bags, 0),
        formatIndianNumber(tot.qtl, 2),
        formatINR(tot.value, 0),
        formatINR(tot.billed, 0),
      ],
      availableFys,
    };
  }

  if (query.type === "firm") {
    const firmMap = new Map<string, { name: string; deals: number; bags: number; qtl: number; value: number; billed: number; received: number }>();
    for (const d of activeDeals) {
      const cur = firmMap.get(d.firmId) ?? {
        name: d.firm.name,
        deals: 0,
        bags: 0,
        qtl: 0,
        value: 0,
        billed: 0,
        received: 0,
      };
      const brok = summarizeBrokerage(d.brokerageEntries);
      cur.deals += 1;
      cur.bags += d.bags;
      cur.qtl = roundToThree(cur.qtl + d.totalQuintals);
      cur.value = roundToTwo(cur.value + d.dealValue);
      cur.billed = roundToTwo(cur.billed + brok.billed);
      cur.received = roundToTwo(cur.received + brok.received);
      firmMap.set(d.firmId, cur);
    }
    const firms = Array.from(firmMap.values()).sort((a, b) => b.value - a.value);
    const rows = firms.map((s) => [
      s.name,
      s.deals,
      formatIndianNumber(s.bags, 0),
      formatIndianNumber(s.qtl, 2),
      formatINR(s.value, 0),
      formatINR(s.billed, 0),
      formatINR(s.received, 0),
      formatINR(Math.max(0, s.billed - s.received), 0),
    ]);
    const tot = firms.reduce(
      (a, s) => ({
        deals: a.deals + s.deals,
        bags: a.bags + s.bags,
        qtl: roundToThree(a.qtl + s.qtl),
        value: roundToTwo(a.value + s.value),
        billed: roundToTwo(a.billed + s.billed),
        received: roundToTwo(a.received + s.received),
      }),
      { deals: 0, bags: 0, qtl: 0, value: 0, billed: 0, received: 0 }
    );
    return {
      title: "Firm-wise Summary",
      subtitle: rangeLabel,
      columns: ["Firm", "Deals", "Bags", "Quintals", "Deal Value", "Billed", "Received", "Pending"],
      rows,
      totalsRow: [
        "Total",
        tot.deals,
        formatIndianNumber(tot.bags, 0),
        formatIndianNumber(tot.qtl, 2),
        formatINR(tot.value, 0),
        formatINR(tot.billed, 0),
        formatINR(tot.received, 0),
        formatINR(Math.max(0, tot.billed - tot.received), 0),
      ],
      availableFys,
    };
  }

  if (query.type === "brokerage") {
    const partyBrokMap = new Map<
      string,
      { party: string; city: string; entries: number; billed: number; received: number; pending: number }
    >();
    for (const d of deals) {
      for (const e of d.brokerageEntries) {
        if (query.partyId && e.payerPartyId !== query.partyId) continue;
        const rec = e.payments.reduce((a, p) => a + p.amount, 0);
        const cur = partyBrokMap.get(e.payerPartyId) ?? {
          party: e.payerParty.name,
          city: e.payerParty.city,
          entries: 0,
          billed: 0,
          received: 0,
          pending: 0,
        };
        cur.entries += 1;
        cur.billed = roundToTwo(cur.billed + e.amountDue);
        cur.received = roundToTwo(cur.received + rec);
        cur.pending = Math.max(0, roundToTwo(cur.billed - cur.received));
        partyBrokMap.set(e.payerPartyId, cur);
      }
    }
    const list = Array.from(partyBrokMap.values()).sort((a, b) => b.pending - a.pending);
    const rows = list.map((s) => [
      `${s.party}${s.city ? ` (${s.city})` : ""}`,
      s.entries,
      formatINR(s.billed, 0),
      formatINR(s.received, 0),
      formatINR(s.pending, 0),
    ]);
    const tot = list.reduce(
      (a, s) => ({
        entries: a.entries + s.entries,
        billed: roundToTwo(a.billed + s.billed),
        received: roundToTwo(a.received + s.received),
        pending: roundToTwo(a.pending + s.pending),
      }),
      { entries: 0, billed: 0, received: 0, pending: 0 }
    );
    return {
      title: "Brokerage Received vs Pending (Party-wise)",
      subtitle: rangeLabel,
      columns: ["Payer Party", "Entries", "Total Billed", "Received", "Pending"],
      rows,
      totalsRow: [
        "Total",
        tot.entries,
        formatINR(tot.billed, 0),
        formatINR(tot.received, 0),
        formatINR(tot.pending, 0),
      ],
      availableFys,
    };
  }

  // Year-end closing report (March closing): grouped by Firm + Payer Party
  const closingMap = new Map<
    string,
    {
      firmName: string;
      partyName: string;
      city: string;
      dealsAsSeller: number;
      dealsAsBuyer: number;
      totalQuintals: number;
      totalDealValue: number;
      brokBilled: number;
      brokReceived: number;
      brokPending: number;
    }
  >();

  const ensureKey = (firmId: string, firmName: string, partyId: string, partyName: string, city: string) => {
    const key = `${firmId}::${partyId}`;
    let cur = closingMap.get(key);
    if (!cur) {
      cur = {
        firmName,
        partyName,
        city,
        dealsAsSeller: 0,
        dealsAsBuyer: 0,
        totalQuintals: 0,
        totalDealValue: 0,
        brokBilled: 0,
        brokReceived: 0,
        brokPending: 0,
      };
      closingMap.set(key, cur);
    }
    return cur;
  };

  for (const d of activeDeals) {
    const sRec = ensureKey(d.firmId, d.firm.name, d.sellerId, d.seller.name, d.seller.city);
    sRec.dealsAsSeller += 1;
    sRec.totalQuintals = roundToThree(sRec.totalQuintals + d.totalQuintals);
    sRec.totalDealValue = roundToTwo(sRec.totalDealValue + d.dealValue);

    const bRec = ensureKey(d.firmId, d.firm.name, d.buyerId, d.buyer.name, d.buyer.city);
    bRec.dealsAsBuyer += 1;
    bRec.totalQuintals = roundToThree(bRec.totalQuintals + d.totalQuintals);
    bRec.totalDealValue = roundToTwo(bRec.totalDealValue + (d.buyerDealValue ?? d.dealValue));

    for (const e of d.brokerageEntries) {
      const target = e.payerRole === "SELLER" ? sRec : bRec;
      const rec = e.payments.reduce((a, p) => a + p.amount, 0);
      target.brokBilled = roundToTwo(target.brokBilled + e.amountDue);
      target.brokReceived = roundToTwo(target.brokReceived + rec);
      target.brokPending = Math.max(0, roundToTwo(target.brokBilled - target.brokReceived));
    }
  }

  const closingList = Array.from(closingMap.values()).sort(
    (a, b) => a.firmName.localeCompare(b.firmName) || a.partyName.localeCompare(b.partyName)
  );
  const rows = closingList.map((r) => [
    r.firmName,
    `${r.partyName}${r.city ? ` (${r.city})` : ""}`,
    r.dealsAsSeller,
    r.dealsAsBuyer,
    formatIndianNumber(r.totalQuintals, 2),
    formatINR(r.totalDealValue, 0),
    formatINR(r.brokBilled, 0),
    formatINR(r.brokReceived, 0),
    formatINR(r.brokPending, 0),
  ]);

  const tot = closingList.reduce(
    (a, r) => ({
      brokBilled: roundToTwo(a.brokBilled + r.brokBilled),
      brokReceived: roundToTwo(a.brokReceived + r.brokReceived),
      brokPending: roundToTwo(a.brokPending + r.brokPending),
    }),
    { brokBilled: 0, brokReceived: 0, brokPending: 0 }
  );

  return {
    title: `Year-End Closing Report — FY ${currentFy} (March Closing)`,
    subtitle: `Firm & Party Totals • ${rangeLabel}`,
    columns: [
      "Firm",
      "Party",
      "Seller Deals",
      "Buyer Deals",
      "Qty (Qtl)",
      "Deal Volume",
      "Brokerage Billed",
      "Received",
      "Pending Closing",
    ],
    rows,
    totalsRow: [
      "Brokerage Grand Totals",
      `${closingList.length} firm-party accounts`,
      "",
      "",
      "",
      "",
      formatINR(tot.brokBilled, 0),
      formatINR(tot.brokReceived, 0),
      formatINR(tot.brokPending, 0),
    ],
    availableFys,
  };
}

