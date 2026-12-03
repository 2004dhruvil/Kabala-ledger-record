import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getSessionUser, requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ user: null }, { status: 401 });
  }
  const firms = await prisma.firm.findMany({
    where: {
      isActive: true,
      ...(user.role === "STAFF" ? { id: { in: user.firmIds } } : {}),
    },
    orderBy: { name: "asc" },
  });
  return NextResponse.json({ user, firms });
}

const patchMeSchema = z.object({
  preferredLang: z.enum(["en", "gu"]),
});

export async function PATCH(request: Request) {
  try {
    const user = await requireAuth();
    const { preferredLang } = patchMeSchema.parse(await request.json());
    await prisma.user.update({
      where: { id: user.id },
      data: { preferredLang },
    });
    return NextResponse.json({ ok: true, preferredLang });
  } catch (err) {
    return handleApiError(err);
  }
}

