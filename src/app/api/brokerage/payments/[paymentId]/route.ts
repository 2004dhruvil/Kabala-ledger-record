import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { canAccessFirm, requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { writeAuditLog } from "@/lib/audit";

const updatePaymentSchema = z.object({
  amount: z.number().positive().optional(),
  paymentDate: z.string().min(1).optional(),
  mode: z.string().min(1).optional(),
  referenceNo: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ paymentId: string }> }
) {
  try {
    const user = await requireAuth();
    const { paymentId } = await context.params;
    const before = await prisma.brokeragePayment.findUnique({
      where: { id: paymentId },
      include: { entry: { include: { deal: true } } },
    });

    if (!before || before.deletedAt) {
      return NextResponse.json({ error: "Payment not found" }, { status: 404 });
    }
    if (!canAccessFirm(user, before.entry.deal.firmId)) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    const data = updatePaymentSchema.parse(await request.json());
    const paymentDate = data.paymentDate
      ? new Date(`${data.paymentDate.slice(0, 10)}T12:00:00`)
      : before.paymentDate;
    if (Number.isNaN(paymentDate.getTime())) {
      return NextResponse.json({ error: "Invalid payment date" }, { status: 400 });
    }

    const updated = await prisma.brokeragePayment.update({
      where: { id: paymentId },
      data: {
        ...(data.amount !== undefined ? { amount: data.amount } : {}),
        paymentDate,
        ...(data.mode !== undefined ? { mode: data.mode } : {}),
        ...(data.referenceNo !== undefined
          ? { referenceNo: data.referenceNo?.trim() || null }
          : {}),
        ...(data.notes !== undefined ? { notes: data.notes?.trim() || null } : {}),
      },
    });

    await writeAuditLog({
      userId: user.id,
      userName: user.name,
      entityType: "BrokeragePayment",
      entityId: paymentId,
      action: "UPDATE",
      summary: `Updated payment on ${before.entry.deal.contractNo} (₹${updated.amount}, ${updated.mode})`,
      before,
      after: updated,
    });

    return NextResponse.json({ payment: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ paymentId: string }> }
) {
  try {
    const user = await requireAuth();
    const { paymentId } = await context.params;
    const payment = await prisma.brokeragePayment.findUnique({
      where: { id: paymentId },
      include: { entry: { include: { deal: true } } },
    });

    if (!payment || payment.deletedAt) {
      return NextResponse.json({ error: "Payment not found" }, { status: 404 });
    }
    if (!canAccessFirm(user, payment.entry.deal.firmId)) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    const updated = await prisma.brokeragePayment.update({
      where: { id: paymentId },
      data: { deletedAt: new Date() },
    });

    await writeAuditLog({
      userId: user.id,
      userName: user.name,
      entityType: "BrokeragePayment",
      entityId: paymentId,
      action: "SOFT_DELETE",
      summary: `Soft-deleted payment ₹${payment.amount} on ${payment.entry.deal.contractNo}`,
      before: payment,
      after: updated,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
