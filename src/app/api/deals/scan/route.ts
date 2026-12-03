import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { canAccessFirm, requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { scanKabalaImage } from "@/lib/ocr";

export async function POST(request: Request) {
  try {
    const user = await requireAuth();
    const formData = await request.formData();
    const file = formData.get("image");
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: "Please upload or capture a receipt photo." }, { status: 400 });
    }

    const settings = await prisma.appSettings.findUnique({ where: { id: 1 } });
    const apiKey = (process.env.GEMINI_API_KEY || settings?.ocrApiKey || "").trim();
    if (!apiKey) {
      return NextResponse.json(
        {
          error:
            "OCR Scanner is not configured yet. Ask the Owner to add a Gemini API Key in Settings → Business Rules (or set GEMINI_API_KEY in .env).",
        },
        { status: 400 }
      );
    }

    const [firms, parties, items] = await Promise.all([
      prisma.firm.findMany({
        where: {
          isActive: true,
          ...(user.role === "STAFF" ? { id: { in: user.firmIds } } : {}),
        },
        select: { id: true, name: true, codePrefix: true },
      }),
      prisma.party.findMany({
        where: { deletedAt: null },
        select: { id: true, name: true, city: true },
      }),
      prisma.item.findMany({
        where: { isActive: true },
        select: { id: true, nameEn: true, nameGu: true, nameHi: true },
      }),
    ]);

    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await scanKabalaImage({
      buffer,
      mimeType: file.type || "image/jpeg",
      apiKey,
      firms,
      parties,
      items,
    });

    if (result.matched.firmId && !canAccessFirm(user, result.matched.firmId)) {
      result.matched.firmId = null;
    }

    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}

