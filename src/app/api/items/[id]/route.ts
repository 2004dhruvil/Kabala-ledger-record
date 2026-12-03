import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { writeAuditLog } from "@/lib/audit";

const updateItemSchema = z.object({
  nameEn: z.string().min(1).optional(),
  nameGu: z.string().optional().nullable(),
  nameHi: z.string().optional().nullable(),
  defaultRateUnit: z.enum(["QUINTAL", "PER_20KG", "KG"]).optional(),
  defaultBhartiKg: z.number().positive().optional().nullable(),
  isActive: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;
    const before = await prisma.item.findUnique({ where: { id } });
    if (!before) {
      return NextResponse.json({ error: "Item not found" }, { status: 404 });
    }

    const data = updateItemSchema.parse(await request.json());
    const updated = await prisma.item.update({
      where: { id },
      data: {
        ...(data.nameEn !== undefined ? { nameEn: data.nameEn.trim() } : {}),
        ...(data.nameGu !== undefined ? { nameGu: data.nameGu?.trim() || null } : {}),
        ...(data.nameHi !== undefined ? { nameHi: data.nameHi?.trim() || null } : {}),
        ...(data.defaultRateUnit !== undefined
          ? { defaultRateUnit: data.defaultRateUnit }
          : {}),
        ...(data.defaultBhartiKg !== undefined
          ? { defaultBhartiKg: data.defaultBhartiKg }
          : {}),
        ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
      },
    });

    await writeAuditLog({
      userId: user.id,
      userName: user.name,
      entityType: "Item",
      entityId: id,
      action: "UPDATE",
      summary: `Updated item ${updated.nameEn}`,
      before,
      after: updated,
    });

    return NextResponse.json({ item: updated });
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
    const before = await prisma.item.findUnique({
      where: { id },
      include: { _count: { select: { deals: true } } },
    });
    if (!before) {
      return NextResponse.json({ error: "Item not found" }, { status: 404 });
    }

    if (before._count.deals > 0) {
      await prisma.item.update({ where: { id }, data: { isActive: false } });
    } else {
      await prisma.item.delete({ where: { id } });
    }

    await writeAuditLog({
      userId: user.id,
      userName: user.name,
      entityType: "Item",
      entityId: id,
      action: "SOFT_DELETE",
      summary: `Deleted/deactivated item ${before.nameEn}`,
      before,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}

