import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireOwner } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { writeAuditLog } from "@/lib/audit";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const owner = await requireOwner();
    const { id } = await context.params;
    const before = await prisma.deal.findUnique({ where: { id } });
    if (!before || !before.deletedAt) {
      return NextResponse.json({ error: "Deleted deal not found" }, { status: 404 });
    }

    const updated = await prisma.deal.update({
      where: { id },
      data: { deletedAt: null, updatedById: owner.id },
    });

    await writeAuditLog({
      userId: owner.id,
      userName: owner.name,
      entityType: "Deal",
      entityId: id,
      action: "RESTORE",
      summary: `Restored contract ${before.contractNo}`,
      before,
      after: updated,
    });

    return NextResponse.json({ deal: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

