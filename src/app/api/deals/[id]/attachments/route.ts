import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { canAccessFirm, requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { saveUploadedFile } from "@/lib/storage";
import { writeAuditLog } from "@/lib/audit";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;

    const deal = await prisma.deal.findUnique({ where: { id } });
    if (!deal || deal.deletedAt) {
      return NextResponse.json({ error: "Deal not found" }, { status: 404 });
    }
    if (!canAccessFirm(user, deal.firmId)) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    const formData = await request.formData();
    const files = formData.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
    if (files.length === 0) {
      return NextResponse.json({ error: "No files uploaded" }, { status: 400 });
    }

    const created = [];
    for (const file of files) {
      const saved = await saveUploadedFile(file, "deals");
      const att = await prisma.dealAttachment.create({
        data: {
          dealId: deal.id,
          fileName: saved.fileName,
          filePath: saved.relativePath,
          mimeType: saved.mimeType,
          sizeBytes: saved.sizeBytes,
          uploadedById: user.id,
        },
      });
      created.push(att);
    }

    await writeAuditLog({
      userId: user.id,
      userName: user.name,
      entityType: "Deal",
      entityId: deal.id,
      action: "UPDATE",
      summary: `Uploaded ${created.length} photo(s) to ${deal.contractNo}`,
      after: created,
    });

    return NextResponse.json({ attachments: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

