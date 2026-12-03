import fs from "node:fs/promises";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { canAccessFirm, requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { resolveUploadPath } from "@/lib/storage";
import { writeAuditLog } from "@/lib/audit";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;
    const attachment = await prisma.dealAttachment.findUnique({
      where: { id },
      include: { deal: true },
    });
    if (!attachment) {
      return NextResponse.json({ error: "Attachment not found" }, { status: 404 });
    }
    if (!canAccessFirm(user, attachment.deal.firmId)) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    await prisma.dealAttachment.delete({ where: { id } });
    try {
      await fs.unlink(resolveUploadPath(attachment.filePath));
    } catch {
      // File may already be missing on disk
    }

    await writeAuditLog({
      userId: user.id,
      userName: user.name,
      entityType: "Deal",
      entityId: attachment.dealId,
      action: "UPDATE",
      summary: `Removed attachment ${attachment.fileName} from ${attachment.deal.contractNo}`,
      before: attachment,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}

