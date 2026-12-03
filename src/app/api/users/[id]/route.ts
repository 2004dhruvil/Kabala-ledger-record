import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireOwner } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { writeAuditLog } from "@/lib/audit";

const updateUserSchema = z.object({
  name: z.string().min(1).optional(),
  password: z.string().min(4).optional(),
  role: z.enum(["OWNER", "STAFF"]).optional(),
  preferredLang: z.enum(["en", "gu"]).optional(),
  isActive: z.boolean().optional(),
  firmIds: z.array(z.string()).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const owner = await requireOwner();
    const { id } = await context.params;
    const before = await prisma.user.findUnique({
      where: { id },
      include: { firmAccess: true },
    });
    if (!before) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const data = updateUserSchema.parse(await request.json());

    const updated = await prisma.$transaction(async (tx) => {
      if (data.firmIds !== undefined) {
        await tx.userFirmAccess.deleteMany({ where: { userId: id } });
        if ((data.role ?? before.role) === "STAFF" && data.firmIds.length > 0) {
          await tx.userFirmAccess.createMany({
            data: data.firmIds.map((firmId) => ({ userId: id, firmId })),
          });
        }
      }

      const passwordHash = data.password
        ? await bcrypt.hash(data.password, 10)
        : undefined;

      return tx.user.update({
        where: { id },
        data: {
          ...(data.name !== undefined ? { name: data.name.trim() } : {}),
          ...(passwordHash ? { passwordHash } : {}),
          ...(data.role !== undefined ? { role: data.role } : {}),
          ...(data.preferredLang !== undefined
            ? { preferredLang: data.preferredLang }
            : {}),
          ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
        },
        select: {
          id: true,
          name: true,
          username: true,
          role: true,
          preferredLang: true,
          isActive: true,
          firmAccess: { select: { firmId: true } },
        },
      });
    });

    await writeAuditLog({
      userId: owner.id,
      userName: owner.name,
      entityType: "User",
      entityId: id,
      action: "UPDATE",
      summary: `Updated user ${updated.username}`,
      before: { role: before.role, isActive: before.isActive },
      after: updated,
    });

    return NextResponse.json({ user: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const owner = await requireOwner();
    const { id } = await context.params;
    if (id === owner.id) {
      return NextResponse.json(
        { error: "Cannot delete your own logged-in account" },
        { status: 400 }
      );
    }

    const target = await prisma.user.findUnique({ where: { id } });
    if (!target) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    if (target.role === "OWNER" && target.isActive) {
      const otherOwners = await prisma.user.count({
        where: { role: "OWNER", isActive: true, id: { not: id } },
      });
      if (otherOwners === 0) {
        return NextResponse.json(
          { error: "Cannot delete the last active Owner" },
          { status: 400 }
        );
      }
    }

    await prisma.user.delete({ where: { id } });

    await writeAuditLog({
      userId: owner.id,
      userName: owner.name,
      entityType: "User",
      entityId: id,
      action: "SOFT_DELETE",
      summary: `Deleted user ${target.username}`,
      before: { username: target.username, role: target.role },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}

