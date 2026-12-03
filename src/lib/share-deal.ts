import { formatDateDDMMYYYY, formatINR, formatRateUnitLabel } from "./format";

export interface ShareableDeal {
  id: string;
  contractNo: string;
  date: string;
  bags: number;
  bhartiKg: number;
  totalQuintals: number;
  sellerRate: number;
  rateUnit: string;
  conditionText?: string | null;
  firm: { name: string };
  seller: { name: string; city: string };
  buyer: { name: string; city: string };
  item: { nameEn: string };
}

/**
 * Share a contract PDF + summary to WhatsApp.
 * - On HTTPS mobile browsers supporting Web Share files, opens native share sheet with the PDF attached.
 * - Otherwise downloads the Contract PDF automatically and opens WhatsApp with the contract summary.
 */
export async function shareDealOnWhatsApp(
  deal: ShareableDeal,
  lang: "en" | "gu" = "en"
): Promise<void> {
  const summaryText =
    `*${deal.firm.name}* — Contract *${deal.contractNo}*\n` +
    `Date: ${formatDateDDMMYYYY(deal.date)}\n` +
    `Seller: M/s ${deal.seller.name}${deal.seller.city ? ` (${deal.seller.city})` : ""}\n` +
    `Buyer: M/s ${deal.buyer.name}${deal.buyer.city ? ` (${deal.buyer.city})` : ""}\n` +
    `Item: ${deal.item.nameEn}\n` +
    `Qty: ${deal.bags} Bags x ${deal.bhartiKg} kg = ${deal.totalQuintals} Qtl\n` +
    `Rate: ${formatINR(deal.sellerRate, 2)} (${formatRateUnitLabel(deal.rateUnit, lang)})\n` +
    (deal.conditionText ? `Condition: ${deal.conditionText}\n` : "");

  const fileName = `Contract-${deal.contractNo.replace(/[^a-zA-Z0-9_-]/g, "_")}.pdf`;

  try {
    const pdfRes = await fetch(`/api/deals/${deal.id}/pdf`);
    if (pdfRes.ok) {
      const blob = await pdfRes.blob();
      const file = new File([blob], fileName, { type: "application/pdf" });

      if (
        typeof navigator !== "undefined" &&
        navigator.share &&
        navigator.canShare &&
        navigator.canShare({ files: [file] })
      ) {
        try {
          await navigator.share({
            title: `Contract ${deal.contractNo}`,
            text: summaryText,
            files: [file],
          });
          return;
        } catch (err) {
          if (err instanceof Error && err.name === "AbortError") {
            return;
          }
        }
      }

      // Download PDF automatically so user can attach it directly in WhatsApp
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
    }
  } catch {
    // Proceed to WhatsApp summary link even if PDF download fails
  }

  const waUrl = `https://wa.me/?text=${encodeURIComponent(summaryText)}`;
  window.open(waUrl, "_blank", "noopener,noreferrer");
}

