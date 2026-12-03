import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { canAccessFirm, requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { writeAuditLog } from "@/lib/audit";
import {
  calculateBrokerageAmount,
  calculateDealValue,
  calculateQuantity,
  formatContractNumber,
  getFinancialYear,
  summarizeBrokerage,
} from "@/lib/calculations";

const createDealSchema = z.object({
  firmId: z.string().min(1),
  paperContractNo: z.string().optional().nullable(),
  date: z.string().min(1),
  sellerId: z.string().min(1),
  buyerId: z.string().min(1),
  itemId: z.string().min(1),
  bags: z.number().int().positive(),
  bhartiKg: z.number().positive(),
  rateUnit: z.enum(["QUINTAL", "PER_20KG", "KG"]),
  sellerRate: z.number().positive(),
  buyerRate: z.number().positive().optional().nullable(),
  conditionText: z.string().optional().nullable(),
  noteSentDate: z.string().optional().nullable(),
  sentToSeller: z.boolean().default(false),
  sentToBuyer: z.boolean().default(false),
  status: z.enum(["OPEN", "DELIVERED", "SETTLED", "CANCELLED", "REJECTED"]).default("OPEN"),
  remarks: z.string().optional().nullable(),
  brokerage: z.object({
    payer: z.enum(["SELLER", "BUYER", "BOTH", "NONE"]),
    basis: z.enum(["PERCENT", "PER_BAG", "PER_QUINTAL"]),
    sellerRateValue: z.number().min(0).default(0),
    buyerRateValue: z.number().min(0).default(0),
  }),
});

export async function GET(request: Request) {
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(request.url);

    const firmId = searchParams.get("firmId") || undefined;
    const from = searchParams.get("from") || undefined;
    const to = searchParams.get("to") || undefined;
    const sellerId = searchParams.get("sellerId") || undefined;
    const buyerId = searchParams.get("buyerId") || undefined;
    const itemId = searchParams.get("itemId") || undefined;
    const status = searchParams.get("status") || undefined;
    const brokerageStatus = searchParams.get("brokerageStatus") || undefined;
    const q = (searchParams.get("q") || "").trim();
    const includeDeleted = searchParams.get("deleted") === "1" && user.role === "OWNER";
    const limit = Math.min(500, Math.max(1, Number(searchParams.get("limit") || 200)));

    if (firmId && !canAccessFirm(user, firmId)) {
      return NextResponse.json({ error: "Access denied for this firm" }, { status: 403 });
    }

    const dateFilter: { gte?: Date; lte?: Date } = {};
    if (from) {
      dateFilter.gte = new Date(`${from}T00:00:00.000`);
    }
    if (to) {
      dateFilter.lte = new Date(`${to}T23:59:59.999`);
    }

    const deals = await prisma.deal.findMany({
      where: {
        deletedAt: includeDeleted ? { not: null } : null,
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
                { paperContractNo: { contains: q } },
                { conditionText: { contains: q } },
                { remarks: { contains: q } },
                { seller: { name: { contains: q } } },
                { seller: { city: { contains: q } } },
                { buyer: { name: { contains: q } } },
                { buyer: { city: { contains: q } } },
                { item: { nameEn: { contains: q } } },
                { item: { nameGu: { contains: q } } },
              ],
            }
          : {}),
      },
      include: {
        firm: { select: { id: true, name: true, codePrefix: true } },
        seller: { select: { id: true, name: true, city: true, phones: true } },
        buyer: { select: { id: true, name: true, city: true, phones: true } },
        item: { select: { id: true, nameEn: true, nameGu: true, nameHi: true } },
        attachments: { select: { id: true, fileName: true, filePath: true, mimeType: true } },
        brokerageEntries: {
          include: {
            payerParty: { select: { id: true, name: true, city: true } },
            payments: { where: { deletedAt: null } },
          },
        },
      },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      take: limit,
    });

    const enriched = deals
      .map((d) => {
        const brokSummary = summarizeBrokerage(d.brokerageEntries);
        return {
          ...d,
          brokerageSummary: brokSummary,
        };
      })
      .filter((d) => {
        if (!brokerageStatus || brokerageStatus === "ALL") return true;
        return d.brokerageSummary.status === brokerageStatus;
      });

    return NextResponse.json({ deals: enriched });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireAuth();
    const data = createDealSchema.parse(await request.json());

    if (!canAccessFirm(user, data.firmId)) {
      return NextResponse.json({ error: "Access denied for this firm" }, { status: 403 });
    }

    const firm = await prisma.firm.findUnique({ where: { id: data.firmId } });
    if (!firm || !firm.isActive) {
      return NextResponse.json({ error: "Firm not found or inactive" }, { status: 404 });
    }

    const settings =
      (await prisma.appSettings.findUnique({ where: { id: 1 } })) ??
      (await prisma.appSettings.create({ data: { id: 1 } }));

    const dealDate = new Date(`${data.date.slice(0, 10)}T12:00:00`);
    if (Number.isNaN(dealDate.getTime())) {
      return NextResponse.json({ error: "Invalid deal date" }, { status: 400 });
    }

    const financialYear = getFinancialYear(dealDate, settings.fyStartMonth);
    const { totalKg, totalQuintals } = calculateQuantity(data.bags, data.bhartiKg);
    const dealValue = calculateDealValue(totalKg, data.sellerRate, data.rateUnit);
    const buyerDealValue =
      data.buyerRate && data.buyerRate > 0
        ? calculateDealValue(totalKg, data.buyerRate, data.rateUnit)
        : null;

    const noteSentDate = data.noteSentDate
      ? new Date(`${data.noteSentDate.slice(0, 10)}T12:00:00`)
      : data.sentToSeller || data.sentToBuyer
      ? dealDate
      : null;

    const deal = await prisma.$transaction(async (tx) => {
      // Atomic increment of per-firm per-FY contract sequence
      const seqRecord = await tx.contractSequence.upsert({
        where: {
          firmId_financialYear: { firmId: firm.id, financialYear },
        },
        update: { lastNumber: { increment: 1 } },
        create: { firmId: firm.id, financialYear, lastNumber: 1 },
      });

      const contractNo = formatContractNumber({
        pattern: settings.contractNoPattern,
        prefix: firm.codePrefix,
        financialYear,
        seq: seqRecord.lastNumber,
        seqPadding: settings.seqPadding,
      });

      const created = await tx.deal.create({
        data: {
          firmId: firm.id,
          contractNo,
          paperContractNo: data.paperContractNo?.trim() || null,
          contractSeq: seqRecord.lastNumber,
          financialYear,
          date: dealDate,
          sellerId: data.sellerId,
          buyerId: data.buyerId,
          itemId: data.itemId,
          bags: data.bags,
          bhartiKg: data.bhartiKg,
          totalKg,
          totalQuintals,
          rateUnit: data.rateUnit,
          sellerRate: data.sellerRate,
          buyerRate: data.buyerRate ?? null,
          dealValue,
          buyerDealValue,
          conditionText: data.conditionText?.trim() || null,
          noteSentDate,
          sentToSeller: data.sentToSeller,
          sentToBuyer: data.sentToBuyer,
          status: data.status,
          remarks: data.remarks?.trim() || null,
          createdById: user.id,
          updatedById: user.id,
        },
      });

      const roles: Array<"SELLER" | "BUYER"> =
        data.brokerage.payer === "NONE"
          ? []
          : data.brokerage.payer === "BOTH"
          ? ["SELLER", "BUYER"]
          : [data.brokerage.payer];

      for (const role of roles) {
        const rateVal =
          role === "SELLER"
            ? data.brokerage.sellerRateValue
            : data.brokerage.buyerRateValue || data.brokerage.sellerRateValue;
        const valForParty =
          role === "BUYER" && buyerDealValue ? buyerDealValue : dealValue;
        const amountDue = calculateBrokerageAmount({
          basis: data.brokerage.basis,
          rateValue: rateVal,
          dealValue: valForParty,
          bags: data.bags,
          totalQuintals,
          roundToRupee: settings.roundBrokerage,
        });

        await tx.brokerageEntry.create({
          data: {
            dealId: created.id,
            payerPartyId: role === "SELLER" ? data.sellerId : data.buyerId,
            payerRole: role,
            basis: data.brokerage.basis,
            rateValue: rateVal,
            amountDue,
          },
        });
      }

      return created;
    });

    await writeAuditLog({
      userId: user.id,
      userName: user.name,
      entityType: "Deal",
      entityId: deal.id,
      action: "CREATE",
      summary: `Created contract ${deal.contractNo} (${deal.bags} bags, ${deal.totalQuintals} qtl)`,
      after: deal,
    });

    return NextResponse.json({ deal }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

