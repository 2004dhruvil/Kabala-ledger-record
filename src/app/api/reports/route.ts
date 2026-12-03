import { NextResponse } from "next/server";
import { canAccessFirm, requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { generateReportData, ReportType } from "@/lib/reports";

export async function GET(request: Request) {
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(request.url);
    const type = (searchParams.get("type") || "monthly") as ReportType;
    const firmId = searchParams.get("firmId") || undefined;
    const partyId = searchParams.get("partyId") || undefined;
    const fy = searchParams.get("fy") || undefined;
    const from = searchParams.get("from") || undefined;
    const to = searchParams.get("to") || undefined;

    if (firmId && !canAccessFirm(user, firmId)) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    const report = await generateReportData({
      type,
      firmId,
      partyId,
      fy,
      from,
      to,
      accessibleFirmIds: user.firmIds,
      isOwner: user.role === "OWNER",
    });

    return NextResponse.json({ report });
  } catch (err) {
    return handleApiError(err);
  }
}

