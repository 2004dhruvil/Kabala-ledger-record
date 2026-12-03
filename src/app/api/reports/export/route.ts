import { NextResponse } from "next/server";
import { canAccessFirm, requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { generateReportData, ReportType } from "@/lib/reports";
import { buildExcelBuffer } from "@/lib/excel";
import { buildReportHtml, renderHtmlToPdfBuffer } from "@/lib/pdf";

export async function GET(request: Request) {
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(request.url);
    const type = (searchParams.get("type") || "monthly") as ReportType;
    const format = searchParams.get("format") || "excel"; // excel | pdf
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

    if (format === "pdf") {
      const html = buildReportHtml({
        title: report.title,
        subtitle: report.subtitle,
        columns: report.columns,
        rows: report.rows,
        totalsRow: report.totalsRow,
      });
      const pdf = await renderHtmlToPdfBuffer(html, report.columns.length > 7);
      return new NextResponse(new Uint8Array(pdf), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="broker-ledger-${type}.pdf"`,
        },
      });
    }

    const columns = report.columns.map((c, idx) => ({
      header: c,
      key: `c${idx}`,
      width: idx === 0 ? 24 : 16,
    }));
    const allRows = [...report.rows, ...(report.totalsRow ? [report.totalsRow] : [])];
    const mappedRows = allRows.map((r) => {
      const obj: Record<string, unknown> = {};
      r.forEach((val, idx) => {
        obj[`c${idx}`] = val;
      });
      return obj;
    });

    const buf = await buildExcelBuffer({
      sheets: [{ name: report.title, columns, rows: mappedRows }],
    });

    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="broker-ledger-${type}.xlsx"`,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

