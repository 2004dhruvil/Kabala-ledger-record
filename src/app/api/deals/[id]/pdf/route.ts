import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { canAccessFirm, requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { resolveUploadPath } from "@/lib/storage";
import { buildContractHtml, renderHtmlToPdfBuffer } from "@/lib/pdf";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;

    const deal = await prisma.deal.findUnique({
      where: { id },
      include: {
        firm: true,
        seller: true,
        buyer: true,
        item: true,
      },
    });

    if (!deal || deal.deletedAt) {
      return NextResponse.json({ error: "Deal not found" }, { status: 404 });
    }
    if (!canAccessFirm(user, deal.firmId)) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    let logoDataUri: string | null = null;
    if (deal.firm.logoPath) {
      try {
        const logoFile = resolveUploadPath(deal.firm.logoPath);
        const buf = await fs.readFile(logoFile);
        const ext = path.extname(logoFile).toLowerCase().replace(".", "") || "png";
        const mime = ext === "svg" ? "image/svg+xml" : `image/${ext === "jpg" ? "jpeg" : ext}`;
        logoDataUri = `data:${mime};base64,${buf.toString("base64")}`;
      } catch {
        logoDataUri = null;
      }
    }

    const html = buildContractHtml({
      firm: {
        name: deal.firm.name,
        topHeading: deal.firm.topHeading,
        jurisdiction: deal.firm.jurisdiction,
        sisterConcern: deal.firm.sisterConcern,
        address: deal.firm.address,
        phones: deal.firm.phones,
        gstNumber: deal.firm.gstNumber,
        panNumber: deal.firm.panNumber,
        termsText: deal.firm.termsText,
        footerTagline: deal.firm.footerTagline,
        logoDataUri,
      },
      contractNo: deal.contractNo,
      paperContractNo: deal.paperContractNo,
      financialYear: deal.financialYear,
      date: deal.date,
      noteSentDate: deal.noteSentDate,
      seller: deal.seller,
      buyer: deal.buyer,
      item: deal.item,
      bags: deal.bags,
      bhartiKg: deal.bhartiKg,
      totalKg: deal.totalKg,
      totalQuintals: deal.totalQuintals,
      rateUnit: deal.rateUnit,
      sellerRate: deal.sellerRate,
      buyerRate: deal.buyerRate,
      dealValue: deal.dealValue,
      conditionText: deal.conditionText,
      remarks: deal.remarks,
      status: deal.status,
    });

    const pdf = await renderHtmlToPdfBuffer(html, false);
    const safeFileName = `Contract-${deal.contractNo.replace(/[^a-zA-Z0-9_-]/g, "_")}.pdf`;

    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${safeFileName}"`,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

