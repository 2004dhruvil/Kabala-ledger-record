import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { writeAuditLog } from "@/lib/audit";

export async function GET(request: Request) {
  try {
    await requireAuth();
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") || "").trim();
    const type = searchParams.get("type"); // SELLER | BUYER | BOTH

    const parties = await prisma.party.findMany({
      where: {
        deletedAt: null,
        ...(q
          ? {
              OR: [
                { name: { contains: q } },
                { city: { contains: q } },
                { contactPerson: { contains: q } },
                { phones: { contains: q } },
              ],
            }
          : {}),
        ...(type && type !== "ALL"
          ? {
              partyTypeHint: { in: [type, "BOTH"] },
            }
          : {}),
      },
      orderBy: [{ name: "asc" }],
    });

    return NextResponse.json({ parties });
  } catch (err) {
    return handleApiError(err);
  }
}

const partySchema = z.object({
  name: z.string().min(1),
  city: z.string().default(""),
  contactPerson: z.string().optional().nullable(),
  phones: z.string().optional().nullable(),
  gstNumber: z.string().optional().nullable(),
  partyTypeHint: z.enum(["SELLER", "BUYER", "BOTH"]).default("BOTH"),
  notes: z.string().optional().nullable(),
});

export async function POST(request: Request) {
  try {
    const user = await requireAuth();
    const data = partySchema.parse(await request.json());

    const party = await prisma.party.create({
      data: {
        name: data.name.trim(),
        city: data.city.trim(),
        contactPerson: data.contactPerson?.trim() || null,
        phones: data.phones?.trim() || null,
        gstNumber: data.gstNumber?.trim() || null,
        partyTypeHint: data.partyTypeHint,
        notes: data.notes?.trim() || null,
      },
    });

    await writeAuditLog({
      userId: user.id,
      userName: user.name,
      entityType: "Party",
      entityId: party.id,
      action: "CREATE",
      summary: `Added party ${party.name}${party.city ? ` (${party.city})` : ""}`,
      after: party,
    });

    return NextResponse.json({ party }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

