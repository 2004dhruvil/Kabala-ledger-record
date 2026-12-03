import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { canAccessFirm, requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { roundToTwo } from "@/lib/calculations";

export async function GET(request: Request) {
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(request.url);
    const firmId = searchParams.get("firmId") || undefined;
    const partyId = searchParams.get("partyId") || undefined;
    const status = searchParams.get("status") || undefined; // PENDING | PARTIAL | PAID

    if (firmId && !canAccessFirm(user, firmId)) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    const entries = await prisma.brokerageEntry.findMany({
      where: {
        ...(partyId ? { payerPartyId: partyId } : {}),
        deal: {
          deletedAt: null,
          ...(firmId
            ? { firmId }
            : user.role === "STAFF"
            ? { firmId: { in: user.firmIds } }
            : {}),
        },
      },
      include: {
        payerParty: { select: { id: true, name: true, city: true, phones: true } },
        deal: {
          select: {
            id: true,
            contractNo: true,
            date: true,
            status: true,
            bags: true,
            totalQuintals: true,
            dealValue: true,
            firm: { select: { id: true, name: true } },
            item: { select: { nameEn: true, nameGu: true } },
          },
        },
        payments: {
          where: { deletedAt: null },
          orderBy: { paymentDate: "desc" },
        },
      },
      orderBy: [{ deal: { date: "desc" } }, { createdAt: "desc" }],
    });

    const mapped = entries
      .map((e) => {
        const received = roundToTwo(
          e.payments.reduce((acc, p) => acc + p.amount, 0)
        );
        const pending = Math.max(0, roundToTwo(e.amountDue - received));
        let entryStatus: "PENDING" | "PARTIAL" | "PAID" = "PENDING";
        if (pending <= 0) entryStatus = "PAID";
        else if (received > 0) entryStatus = "PARTIAL";

        return {
          ...e,
          received,
          pending,
          entryStatus,
        };
      })
      .filter((e) => (!status || status === "ALL" ? true : e.entryStatus === status));

    const totals = mapped.reduce(
      (acc, e) => {
        acc.billed = roundToTwo(acc.billed + e.amountDue);
        acc.received = roundToTwo(acc.received + e.received);
        acc.pending = roundToTwo(acc.pending + e.pending);
        return acc;
      },
      { billed: 0, received: 0, pending: 0 }
    );

    return NextResponse.json({ entries: mapped, totals });
  } catch (err) {
    return handleApiError(err);
  }
}

