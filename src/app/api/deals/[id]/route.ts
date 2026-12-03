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
  summarizeBrokerage,
} from "@/lib/calculations";

const updateDealSchema = z.object({
  paperContractNo: z.string().optional().nullable(),
  date: z.string().min(1).optional(),
  sellerId: z.string().min(1).optional(),
  buyerId: z.string().min(1).optional(),
  itemId: z.string().min(1).optional(),
  bags: z.number().int().positive().optional(),
  bhartiKg: z.number().positive().optional(),
  rateUnit: z.enum(["QUINTAL", "PER_20KG", "KG"]).optional(),
  sellerRate: z.number().positive().optional(),
  buyerRate: z.number().positive().optional().nullable(),
  conditionText: z.string().optional().nullable(),
  noteSentDate: z.string().optional().nullable(),
  sentToSeller: z.boolean().optional(),
  sentToBuyer: z.boolean().optional(),
  status: z.enum(["OPEN", "DELIVERED", "SETTLED", "CANCELLED", "REJECTED"]).optional(),
  remarks: z.string().optional().nullable(),
  brokerage: z
    .object({
      payer: z.enum(["SELLER", "BUYER", "BOTH", "NONE"]),
      basis: z.enum(["PERCENT", "PER_BAG", "PER_QUINTAL"]),
      sellerRateValue: z.number().min(0).default(0),
      buyerRateValue: z.number().min(0).default(0),
    })
    .optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;

    const deal = await prisma.deal.findUnique({
      where: { id },
      include: {
        firm: true,
        seller: true,
        buyer: true,
        item: true,
        attachments: { orderBy: { createdAt: "desc" } },
        brokerageEntries: {
          include: {
            payerParty: true,
            payments: {
              where: { deletedAt: null },
              orderBy: { paymentDate: "desc" },
            },
          },
        },
      },
    });

    if (!deal || (deal.deletedAt && user.role !== "OWNER")) {
      return NextResponse.json({ error: "Deal not found" }, { status: 404 });
    }
    if (!canAccessFirm(user, deal.firmId)) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    const auditLogs = await prisma.auditLog.findMany({
      where: { entityType: "Deal", entityId: id },
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    return NextResponse.json({
      deal: {
        ...deal,
        brokerageSummary: summarizeBrokerage(deal.brokerageEntries),
      },
      auditLogs,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;
    const before = await prisma.deal.findUnique({
      where: { id },
      include: { brokerageEntries: { include: { payments: true } } },
    });

    if (!before || before.deletedAt) {
      return NextResponse.json({ error: "Deal not found" }, { status: 404 });
    }
    if (!canAccessFirm(user, before.firmId)) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    const data = updateDealSchema.parse(await request.json());
    const settings =
      (await prisma.appSettings.findUnique({ where: { id: 1 } })) ??
      (await prisma.appSettings.create({ data: { id: 1 } }));

    const bags = data.bags ?? before.bags;
    const bhartiKg = data.bhartiKg ?? before.bhartiKg;
    const rateUnit = (data.rateUnit ?? before.rateUnit) as "QUINTAL" | "PER_20KG" | "KG";
    const sellerRate = data.sellerRate ?? before.sellerRate;
    const buyerRate =
      data.buyerRate !== undefined ? data.buyerRate : before.buyerRate;
    const sellerId = data.sellerId ?? before.sellerId;
    const buyerId = data.buyerId ?? before.buyerId;

    const { totalKg, totalQuintals } = calculateQuantity(bags, bhartiKg);
    const dealValue = calculateDealValue(totalKg, sellerRate, rateUnit);
    const buyerDealValue =
      buyerRate && buyerRate > 0
        ? calculateDealValue(totalKg, buyerRate, rateUnit)
        : null;

    const dealDate = data.date
      ? new Date(`${data.date.slice(0, 10)}T12:00:00`)
      : before.date;

    const noteSentDate =
      data.noteSentDate !== undefined
        ? data.noteSentDate
          ? new Date(`${data.noteSentDate.slice(0, 10)}T12:00:00`)
          : null
        : before.noteSentDate;

    const updated = await prisma.$transaction(async (tx) => {
      const updatedDeal = await tx.deal.update({
        where: { id },
        data: {
          paperContractNo:
            data.paperContractNo !== undefined
              ? data.paperContractNo?.trim() || null
              : before.paperContractNo,
          date: dealDate,
          sellerId,
          buyerId,
          itemId: data.itemId ?? before.itemId,
          bags,
          bhartiKg,
          totalKg,
          totalQuintals,
          rateUnit,
          sellerRate,
          buyerRate,
          dealValue,
          buyerDealValue,
          conditionText:
            data.conditionText !== undefined
              ? data.conditionText?.trim() || null
              : before.conditionText,
          noteSentDate,
          sentToSeller: data.sentToSeller ?? before.sentToSeller,
          sentToBuyer: data.sentToBuyer ?? before.sentToBuyer,
          status: data.status ?? before.status,
          remarks:
            data.remarks !== undefined
              ? data.remarks?.trim() || null
              : before.remarks,
          updatedById: user.id,
        },
      });

      if (data.brokerage) {
        const roles: Array<"SELLER" | "BUYER"> =
          data.brokerage.payer === "NONE"
            ? []
            : data.brokerage.payer === "BOTH"
            ? ["SELLER", "BUYER"]
            : [data.brokerage.payer];

        // Remove entries not in target roles only if they have no active payments
        for (const existing of before.brokerageEntries) {
          const role = existing.payerRole as "SELLER" | "BUYER";
          if (!roles.includes(role)) {
            const activePayments = existing.payments.filter((p) => !p.deletedAt);
            if (activePayments.length > 0) {
              throw new Error(
                `Cannot remove ${role} brokerage entry because payments already exist.`
              );
            }
            await tx.brokerageEntry.delete({ where: { id: existing.id } });
          }
        }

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
            bags,
            totalQuintals,
            roundToRupee: settings.roundBrokerage,
          });
          const payerPartyId = role === "SELLER" ? sellerId : buyerId;

          await tx.brokerageEntry.upsert({
            where: { dealId_payerRole: { dealId: id, payerRole: role } },
            update: {
              payerPartyId,
              basis: data.brokerage.basis,
              rateValue: rateVal,
              amountDue,
            },
            create: {
              dealId: id,
              payerPartyId,
              payerRole: role,
              basis: data.brokerage.basis,
              rateValue: rateVal,
              amountDue,
            },
          });
        }
      }

      return updatedDeal;
    });

    await writeAuditLog({
      userId: user.id,
      userName: user.name,
      entityType: "Deal",
      entityId: id,
      action: "UPDATE",
      summary: `Updated contract ${updated.contractNo}`,
      before,
      after: updated,
    });

    return NextResponse.json({ deal: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;
    const before = await prisma.deal.findUnique({ where: { id } });
    if (!before || before.deletedAt) {
      return NextResponse.json({ error: "Deal not found" }, { status: 404 });
    }
    if (!canAccessFirm(user, before.firmId)) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    const updated = await prisma.deal.update({
      where: { id },
      data: { deletedAt: new Date(), updatedById: user.id },
    });

    await writeAuditLog({
      userId: user.id,
      userName: user.name,
      entityType: "Deal",
      entityId: id,
      action: "SOFT_DELETE",
      summary: `Soft-deleted contract ${before.contractNo}`,
      before,
      after: updated,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}

