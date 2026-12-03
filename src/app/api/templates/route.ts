import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";

export async function GET() {
  try {
    await requireAuth();
    const templates = await prisma.conditionTemplate.findMany({
      orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
    });
    return NextResponse.json({ templates });
  } catch (err) {
    return handleApiError(err);
  }
}

const templateSchema = z.object({
  title: z.string().min(1),
  bodyText: z.string().min(1),
  sortOrder: z.number().int().default(0),
});

export async function POST(request: Request) {
  try {
    await requireAuth();
    const data = templateSchema.parse(await request.json());
    const template = await prisma.conditionTemplate.create({
      data: {
        title: data.title.trim(),
        bodyText: data.bodyText.trim(),
        sortOrder: data.sortOrder,
      },
    });
    return NextResponse.json({ template }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

