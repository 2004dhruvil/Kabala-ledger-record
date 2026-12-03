import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";

export async function GET(request: Request) {
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(request.url);
    const entityType = searchParams.get("entityType") || undefined;
    const entityId = searchParams.get("entityId") || undefined;
    const limit = Math.min(200, Math.max(10, Number(searchParams.get("limit") || 100)));

    // Staff can only query audit logs for a specific entity (e.g. a deal they can view)
    if (user.role !== "OWNER" && !entityId) {
      return NextResponse.json({ error: "Owner access required" }, { status: 403 });
    }

    const logs = await prisma.auditLog.findMany({
      where: {
        ...(entityType ? { entityType } : {}),
        ...(entityId ? { entityId } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: limit,
    });

    return NextResponse.json({ logs });
  } catch (err) {
    return handleApiError(err);
  }
}

