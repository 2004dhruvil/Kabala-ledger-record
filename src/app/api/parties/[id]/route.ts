import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { writeAuditLog } from "@/lib/audit";

const updatePartySchema = z.object({
  name: z.string().min(1).optional(),
  city: z.string().optional(),
  contactPerson: z.string().optional().nullable(),
  phones: z.string().optional().nullable(),
  gstNumber: z.string().optional().nullable(),
  partyTypeHint: z.enum(["SELLER", "BUYER", "BOTH"]).optional(),
  notes: z.string().optional().nullable(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;
    const before = await prisma.party.findUnique({ where: { id } });
    if (!before || before.deletedAt) {
      return NextResponse.json({ error: "Party not found" }, { status: 404 });
    }

    const data = updatePartySchema.parse(await request.json());
    const updated = await prisma.party.update({
      where: { id },
      data: {
        ...(data.name !== undefined ? { name: data.name.trim() } : {}),
        ...(data.city !== undefined ? { city: data.city.trim() } : {}),
        ...(data.contactPerson !== undefined
          ? { contactPerson: data.contactPerson?.trim() || null }
          : {}),
        ...(data.phones !== undefined ? { phones: data.phones?.trim() || null } : {}),
        ...(data.gstNumber !== undefined ? { gstNumber: data.gstNumber?.trim() || null } : {}),
        ...(data.partyTypeHint !== undefined ? { partyTypeHint: data.partyTypeHint } : {}),
        ...(data.notes !== undefined ? { notes: data.notes?.trim() || null } : {}),
      },
    });

    await writeAuditLog({
      userId: user.id,
      userName: user.name,
      entityType: "Party",
      entityId: id,
      action: "UPDATE",
      summary: `Updated party ${updated.name}`,
      before,
      after: updated,
    });

    return NextResponse.json({ party: updated });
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
    const before = await prisma.party.findUnique({ where: { id } });
    if (!before || before.deletedAt) {
      return NextResponse.json({ error: "Party not found" }, { status: 404 });
    }

    const updated = await prisma.party.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    await writeAuditLog({
      userId: user.id,
      userName: user.name,
      entityType: "Party",
      entityId: id,
      action: "SOFT_DELETE",
      summary: `Soft-deleted party ${before.name}`,
      before,
      after: updated,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}

