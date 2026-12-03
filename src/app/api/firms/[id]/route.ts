import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireOwner } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { writeAuditLog } from "@/lib/audit";
import { saveUploadedFile } from "@/lib/storage";

const updateFirmSchema = z.object({
  name: z.string().min(1).optional(),
  codePrefix: z.string().min(1).max(16).optional(),
  topHeading: z.string().optional(),
  jurisdiction: z.string().optional(),
  sisterConcern: z.string().optional(),
  address: z.string().optional(),
  phones: z.string().optional(),
  gstNumber: z.string().optional().nullable(),
  panNumber: z.string().optional().nullable(),
  termsText: z.string().optional(),
  footerTagline: z.string().optional(),
  isActive: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireOwner();
    const { id } = await context.params;
    const before = await prisma.firm.findUnique({ where: { id } });
    if (!before) {
      return NextResponse.json({ error: "Firm not found" }, { status: 404 });
    }

    const contentType = request.headers.get("content-type") || "";
    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("logo");
      if (!(file instanceof File) || file.size === 0) {
        return NextResponse.json({ error: "Logo file is required" }, { status: 400 });
      }
      const saved = await saveUploadedFile(file, "logos");
      const updated = await prisma.firm.update({
        where: { id },
        data: { logoPath: saved.relativePath },
      });
      await writeAuditLog({
        userId: user.id,
        userName: user.name,
        entityType: "Firm",
        entityId: id,
        action: "UPDATE",
        summary: `Updated logo for ${updated.name}`,
        before: { logoPath: before.logoPath },
        after: { logoPath: updated.logoPath },
      });
      return NextResponse.json({ firm: updated });
    }

    const data = updateFirmSchema.parse(await request.json());
    const updated = await prisma.firm.update({
      where: { id },
      data: {
        ...(data.name !== undefined ? { name: data.name.trim() } : {}),
        ...(data.codePrefix !== undefined
          ? { codePrefix: data.codePrefix.trim().toUpperCase() }
          : {}),
        ...(data.topHeading !== undefined ? { topHeading: data.topHeading.trim() } : {}),
        ...(data.jurisdiction !== undefined ? { jurisdiction: data.jurisdiction.trim() } : {}),
        ...(data.sisterConcern !== undefined
          ? { sisterConcern: data.sisterConcern.trim() }
          : {}),
        ...(data.address !== undefined ? { address: data.address.trim() } : {}),
        ...(data.phones !== undefined ? { phones: data.phones.trim() } : {}),
        ...(data.gstNumber !== undefined ? { gstNumber: data.gstNumber?.trim() || null } : {}),
        ...(data.panNumber !== undefined ? { panNumber: data.panNumber?.trim() || null } : {}),
        ...(data.termsText !== undefined ? { termsText: data.termsText } : {}),
        ...(data.footerTagline !== undefined ? { footerTagline: data.footerTagline } : {}),
        ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
      },
    });

    await writeAuditLog({
      userId: user.id,
      userName: user.name,
      entityType: "Firm",
      entityId: id,
      action: "UPDATE",
      summary: `Updated firm ${updated.name}`,
      before,
      after: updated,
    });

    return NextResponse.json({ firm: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireOwner();
    const { id } = await context.params;
    const before = await prisma.firm.findUnique({
      where: { id },
      include: { _count: { select: { deals: true } } },
    });
    if (!before) {
      return NextResponse.json({ error: "Firm not found" }, { status: 404 });
    }

    if (before._count.deals > 0) {
      await prisma.firm.update({ where: { id }, data: { isActive: false } });
    } else {
      await prisma.firm.delete({ where: { id } });
    }

    await writeAuditLog({
      userId: user.id,
      userName: user.name,
      entityType: "Firm",
      entityId: id,
      action: "SOFT_DELETE",
      summary: `Deleted/deactivated firm ${before.name}`,
      before,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}

