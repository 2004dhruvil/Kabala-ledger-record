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
    const includeInactive = searchParams.get("all") === "1";

    const items = await prisma.item.findMany({
      where: includeInactive ? {} : { isActive: true },
      orderBy: { nameEn: "asc" },
    });
    return NextResponse.json({ items });
  } catch (err) {
    return handleApiError(err);
  }
}

const itemSchema = z.object({
  nameEn: z.string().min(1),
  nameGu: z.string().optional().nullable(),
  nameHi: z.string().optional().nullable(),
  defaultRateUnit: z.enum(["QUINTAL", "PER_20KG", "KG"]).default("QUINTAL"),
  defaultBhartiKg: z.number().positive().optional().nullable(),
  isActive: z.boolean().default(true),
});

export async function POST(request: Request) {
  try {
    const user = await requireAuth();
    const data = itemSchema.parse(await request.json());

    const item = await prisma.item.create({
      data: {
        nameEn: data.nameEn.trim(),
        nameGu: data.nameGu?.trim() || null,
        nameHi: data.nameHi?.trim() || null,
        defaultRateUnit: data.defaultRateUnit,
        defaultBhartiKg: data.defaultBhartiKg ?? null,
        isActive: data.isActive,
      },
    });

    await writeAuditLog({
      userId: user.id,
      userName: user.name,
      entityType: "Item",
      entityId: item.id,
      action: "CREATE",
      summary: `Created item ${item.nameEn}`,
      after: item,
    });

    return NextResponse.json({ item }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

