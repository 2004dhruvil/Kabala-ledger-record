import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { canAccessFirm, requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { roundToTwo, roundToThree, summarizeBrokerage } from "@/lib/calculations";
import { maybeRunDailyBackup } from "@/lib/storage";

export async function GET(request: Request) {
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(request.url);
    const firmId = searchParams.get("firmId") || undefined;

    if (firmId && !canAccessFirm(user, firmId)) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    // Opportunistic daily backup check when dashboard loads
    void maybeRunDailyBackup();

    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);

    const firmFilter = firmId
      ? { firmId }
      : user.role === "STAFF"
      ? { firmId: { in: user.firmIds } }
      : {};

    const [todayDeals, monthDeals, allActiveDeals] = await Promise.all([
      prisma.deal.findMany({
        where: {
          deletedAt: null,
          ...firmFilter,
          date: { gte: todayStart, lte: todayEnd },
        },
        include: {
          firm: { select: { id: true, name: true } },
          seller: { select: { id: true, name: true, city: true } },
          buyer: { select: { id: true, name: true, city: true } },
          item: { select: { nameEn: true, nameGu: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.deal.findMany({
        where: {
          deletedAt: null,
          status: { notIn: ["CANCELLED", "REJECTED"] },
          ...firmFilter,
          date: { gte: monthStart, lte: monthEnd },
        },
        include: {
          brokerageEntries: {
            include: { payments: { where: { deletedAt: null } } },
          },
        },
      }),
      prisma.deal.findMany({
        where: {
          deletedAt: null,
          ...firmFilter,
        },
        include: {
          firm: { select: { id: true, name: true } },
          seller: { select: { id: true, name: true, city: true } },
          buyer: { select: { id: true, name: true, city: true } },
          item: { select: { nameEn: true, nameGu: true } },
          brokerageEntries: {
            include: { payments: { where: { deletedAt: null } } },
          },
        },
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      }),
    ]);

    const monthStats = monthDeals.reduce(
      (acc, d) => {
        acc.dealsCount += 1;
        acc.totalBags += d.bags;
        acc.totalQuintals = roundToThree(acc.totalQuintals + d.totalQuintals);
        acc.totalValue = roundToTwo(acc.totalValue + d.dealValue);
        const brok = summarizeBrokerage(d.brokerageEntries);
        acc.brokerageBilled = roundToTwo(acc.brokerageBilled + brok.billed);
        return acc;
      },
      { dealsCount: 0, totalBags: 0, totalQuintals: 0, totalValue: 0, brokerageBilled: 0 }
    );

    let pendingBrokerage = 0;
    let totalBilledBrokerage = 0;
    let totalReceivedBrokerage = 0;

    const buyerMap = new Map<string, { id: string; name: string; city: string; deals: number; quintals: number; value: number }>();
    const sellerMap = new Map<string, { id: string; name: string; city: string; deals: number; quintals: number; value: number }>();

    for (const d of allActiveDeals) {
      const brok = summarizeBrokerage(d.brokerageEntries);
      totalBilledBrokerage = roundToTwo(totalBilledBrokerage + brok.billed);
      totalReceivedBrokerage = roundToTwo(totalReceivedBrokerage + brok.received);
      pendingBrokerage = roundToTwo(pendingBrokerage + brok.pending);

      if (d.status !== "CANCELLED" && d.status !== "REJECTED") {
        const b = buyerMap.get(d.buyerId) ?? {
          id: d.buyer.id,
          name: d.buyer.name,
          city: d.buyer.city,
          deals: 0,
          quintals: 0,
          value: 0,
        };
        b.deals += 1;
        b.quintals = roundToThree(b.quintals + d.totalQuintals);
        b.value = roundToTwo(b.value + d.dealValue);
        buyerMap.set(d.buyerId, b);

        const s = sellerMap.get(d.sellerId) ?? {
          id: d.seller.id,
          name: d.seller.name,
          city: d.seller.city,
          deals: 0,
          quintals: 0,
          value: 0,
        };
        s.deals += 1;
        s.quintals = roundToThree(s.quintals + d.totalQuintals);
        s.value = roundToTwo(s.value + d.dealValue);
        sellerMap.set(d.sellerId, s);
      }
    }

    const topBuyers = Array.from(buyerMap.values())
      .sort((a, b) => b.value - a.value)
      .slice(0, 5);
    const topSellers = Array.from(sellerMap.values())
      .sort((a, b) => b.value - a.value)
      .slice(0, 5);

    const recentDeals = allActiveDeals.slice(0, 8).map((d) => ({
      ...d,
      brokerageSummary: summarizeBrokerage(d.brokerageEntries),
    }));

    return NextResponse.json({
      todayCount: todayDeals.length,
      todayQuintals: roundToThree(todayDeals.reduce((a, d) => a + d.totalQuintals, 0)),
      monthStats,
      brokerageTotals: {
        billed: totalBilledBrokerage,
        received: totalReceivedBrokerage,
        pending: pendingBrokerage,
      },
      topBuyers,
      topSellers,
      recentDeals,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

