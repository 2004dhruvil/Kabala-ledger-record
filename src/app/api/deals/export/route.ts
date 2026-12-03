import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { canAccessFirm, requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { summarizeBrokerage } from "@/lib/calculations";
import { formatDateDDMMYYYY } from "@/lib/format";
import { buildExcelBuffer } from "@/lib/excel";

export async function GET(request: Request) {
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(request.url);
    const format = searchParams.get("format") || "excel"; // excel | csv
    const firmId = searchParams.get("firmId") || undefined;
    const from = searchParams.get("from") || undefined;
    const to = searchParams.get("to") || undefined;
    const sellerId = searchParams.get("sellerId") || undefined;
    const buyerId = searchParams.get("buyerId") || undefined;
    const itemId = searchParams.get("itemId") || undefined;
    const status = searchParams.get("status") || undefined;
    const brokerageStatus = searchParams.get("brokerageStatus") || undefined;
    const q = (searchParams.get("q") || "").trim();

    if (firmId && !canAccessFirm(user, firmId)) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    const dateFilter: { gte?: Date; lte?: Date } = {};
    if (from) dateFilter.gte = new Date(`${from}T00:00:00.000`);
    if (to) dateFilter.lte = new Date(`${to}T23:59:59.999`);

    const deals = await prisma.deal.findMany({
      where: {
        deletedAt: null,
        ...(firmId
          ? { firmId }
          : user.role === "STAFF"
          ? { firmId: { in: user.firmIds } }
          : {}),
        ...(from || to ? { date: dateFilter } : {}),
        ...(sellerId ? { sellerId } : {}),
        ...(buyerId ? { buyerId } : {}),
        ...(itemId ? { itemId } : {}),
        ...(status ? { status } : {}),
        ...(q
          ? {
              OR: [
                { contractNo: { contains: q } },
                { seller: { name: { contains: q } } },
                { buyer: { name: { contains: q } } },
                { item: { nameEn: { contains: q } } },
              ],
            }
          : {}),
      },
      include: {
        firm: true,
        seller: true,
        buyer: true,
        item: true,
        brokerageEntries: { include: { payments: { where: { deletedAt: null } } } },
      },
      orderBy: [{ date: "desc" }],
    });

    const rows = deals
      .map((d) => ({ deal: d, brok: summarizeBrokerage(d.brokerageEntries) }))
      .filter(({ brok }) =>
        !brokerageStatus || brokerageStatus === "ALL"
          ? true
          : brok.status === brokerageStatus
      )
      .map(({ deal: d, brok }) => ({
        contractNo: d.contractNo,
        date: formatDateDDMMYYYY(d.date),
        firm: d.firm.name,
        seller: `${d.seller.name}${d.seller.city ? ` (${d.seller.city})` : ""}`,
        buyer: `${d.buyer.name}${d.buyer.city ? ` (${d.buyer.city})` : ""}`,
        item: d.item.nameEn,
        bags: d.bags,
        bhartiKg: d.bhartiKg,
        totalKg: d.totalKg,
        totalQuintals: d.totalQuintals,
        rateUnit: d.rateUnit,
        sellerRate: d.sellerRate,
        buyerRate: d.buyerRate ?? "",
        dealValue: d.dealValue,
        brokBilled: brok.billed,
        brokReceived: brok.received,
        brokPending: brok.pending,
        brokStatus: brok.status,
        status: d.status,
        condition: d.conditionText ?? "",
      }));

    if (format === "csv") {
      const headers = [
        "Contract No",
        "Date",
        "Firm",
        "Seller",
        "Buyer",
        "Item",
        "Bags",
        "Bharti (kg)",
        "Total kg",
        "Quintals",
        "Rate Unit",
        "Seller Rate",
        "Buyer Rate",
        "Deal Value",
        "Brok Billed",
        "Brok Received",
        "Brok Pending",
        "Brok Status",
        "Status",
        "Condition",
      ];
      const csvEscape = (v: unknown) => {
        const s = String(v ?? "");
        return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      };
      const lines = [
        headers.join(","),
        ...rows.map((r) => Object.values(r).map(csvEscape).join(",")),
      ];
      return new NextResponse("\uFEFF" + lines.join("\n"), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="deals-export.csv"',
        },
      });
    }

    const buf = await buildExcelBuffer({
      sheets: [
        {
          name: "Deals",
          columns: [
            { header: "Contract No", key: "contractNo", width: 18 },
            { header: "Date", key: "date", width: 13 },
            { header: "Firm", key: "firm", width: 20 },
            { header: "Seller", key: "seller", width: 26 },
            { header: "Buyer", key: "buyer", width: 26 },
            { header: "Item", key: "item", width: 20 },
            { header: "Bags", key: "bags", width: 10 },
            { header: "Bharti (kg)", key: "bhartiKg", width: 12 },
            { header: "Total kg", key: "totalKg", width: 12 },
            { header: "Quintals", key: "totalQuintals", width: 12 },
            { header: "Rate Unit", key: "rateUnit", width: 12 },
            { header: "Seller Rate", key: "sellerRate", width: 13 },
            { header: "Buyer Rate", key: "buyerRate", width: 13 },
            { header: "Deal Value", key: "dealValue", width: 15 },
            { header: "Brok Billed", key: "brokBilled", width: 14 },
            { header: "Brok Received", key: "brokReceived", width: 14 },
            { header: "Brok Pending", key: "brokPending", width: 14 },
            { header: "Brok Status", key: "brokStatus", width: 12 },
            { header: "Status", key: "status", width: 12 },
            { header: "Condition", key: "condition", width: 32 },
          ],
          rows,
        },
      ],
    });

    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": 'attachment; filename="deals-export.xlsx"',
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

