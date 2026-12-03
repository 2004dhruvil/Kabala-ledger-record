import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAuth, requireOwner } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { writeAuditLog } from "@/lib/audit";

export async function GET(request: Request) {
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(request.url);
    const includeInactive = searchParams.get("all") === "1" && user.role === "OWNER";

    const firms = await prisma.firm.findMany({
      where: {
        ...(includeInactive ? {} : { isActive: true }),
        ...(user.role === "STAFF" ? { id: { in: user.firmIds } } : {}),
      },
      orderBy: { name: "asc" },
    });
    return NextResponse.json({ firms });
  } catch (err) {
    return handleApiError(err);
  }
}

const firmSchema = z.object({
  name: z.string().min(1),
  codePrefix: z.string().min(1).max(16),
  topHeading: z.string().default("|| श्री गणेशाय नमः ||"),
  jurisdiction: z.string().default(""),
  sisterConcern: z.string().default(""),
  address: z.string().default(""),
  phones: z.string().default(""),
  gstNumber: z.string().optional().nullable(),
  panNumber: z.string().optional().nullable(),
  termsText: z.string().default(""),
  footerTagline: z.string().default(""),
  isActive: z.boolean().default(true),
});

export async function POST(request: Request) {
  try {
    const user = await requireOwner();
    const data = firmSchema.parse(await request.json());

    const firm = await prisma.firm.create({
      data: {
        name: data.name.trim(),
        codePrefix: data.codePrefix.trim().toUpperCase(),
        topHeading: data.topHeading.trim(),
        jurisdiction: data.jurisdiction.trim(),
        sisterConcern: data.sisterConcern.trim(),
        address: data.address.trim(),
        phones: data.phones.trim(),
        gstNumber: data.gstNumber?.trim() || null,
        panNumber: data.panNumber?.trim() || null,
        termsText: data.termsText,
        footerTagline: data.footerTagline,
        isActive: data.isActive,
      },
    });

    await writeAuditLog({
      userId: user.id,
      userName: user.name,
      entityType: "Firm",
      entityId: firm.id,
      action: "CREATE",
      summary: `Created firm ${firm.name}`,
      after: firm,
    });

    return NextResponse.json({ firm }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

