import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { canAccessFirm, requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { writeAuditLog } from "@/lib/audit";

const paymentSchema = z.object({
  amount: z.number().positive(),
  paymentDate: z.string().min(1),
  mode: z.string().min(1),
  referenceNo: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ entryId: string }> }
) {
  try {
    const user = await requireAuth();
    const { entryId } = await context.params;
    const entry = await prisma.brokerageEntry.findUnique({
      where: { id: entryId },
      include: { deal: true, payerParty: true },
    });

    if (!entry || entry.deal.deletedAt) {
      return NextResponse.json({ error: "Brokerage entry not found" }, { status: 404 });
    }
    if (!canAccessFirm(user, entry.deal.firmId)) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    const data = paymentSchema.parse(await request.json());
    const paymentDate = new Date(`${data.paymentDate.slice(0, 10)}T12:00:00`);
    if (Number.isNaN(paymentDate.getTime())) {
      return NextResponse.json({ error: "Invalid payment date" }, { status: 400 });
    }

    const payment = await prisma.brokeragePayment.create({
      data: {
        entryId,
        amount: data.amount,
        paymentDate,
        mode: data.mode,
        referenceNo: data.referenceNo?.trim() || null,
        notes: data.notes?.trim() || null,
        recordedById: user.id,
      },
    });

    await writeAuditLog({
      userId: user.id,
      userName: user.name,
      entityType: "BrokeragePayment",
      entityId: payment.id,
      action: "CREATE",
      summary: `Recorded ₹${payment.amount} (${payment.mode}) from ${entry.payerParty.name} for ${entry.deal.contractNo}`,
      after: payment,
    });

    return NextResponse.json({ payment }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

