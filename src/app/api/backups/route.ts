import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { requireOwner } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import {
  createDatabaseBackup,
  exportFullJsonSnapshot,
  getBackupsDir,
  listBackups,
} from "@/lib/storage";
import { buildExcelBuffer } from "@/lib/excel";
import { formatDateDDMMYYYY } from "@/lib/format";

export async function GET(request: Request) {
  try {
    await requireOwner();
    const { searchParams } = new URL(request.url);
    const download = searchParams.get("download");
    const exportFormat = searchParams.get("export");

    if (download) {
      const safeName = path.basename(download);
      const fullPath = path.join(getBackupsDir(), safeName);
      const data = await fs.readFile(fullPath);
      return new NextResponse(data, {
        headers: {
          "Content-Type": "application/octet-stream",
          "Content-Disposition": `attachment; filename="${safeName}"`,
        },
      });
    }

    if (exportFormat === "json") {
      const snapshot = await exportFullJsonSnapshot();
      return new NextResponse(JSON.stringify(snapshot, null, 2), {
        headers: {
          "Content-Type": "application/json",
          "Content-Disposition": `attachment; filename="broker-ledger-full-${new Date().toISOString().slice(0, 10)}.json"`,
        },
      });
    }

    if (exportFormat === "excel") {
      const snapshot = await exportFullJsonSnapshot();
      const buf = await buildExcelBuffer({
        sheets: [
          {
            name: "Firms",
            columns: [
              { header: "ID", key: "id", width: 22 },
              { header: "Name", key: "name", width: 24 },
              { header: "Prefix", key: "codePrefix", width: 10 },
              { header: "Address", key: "address", width: 32 },
              { header: "Phones", key: "phones", width: 20 },
              { header: "GST", key: "gstNumber", width: 18 },
            ],
            rows: snapshot.data.firms,
          },
          {
            name: "Parties",
            columns: [
              { header: "Name", key: "name", width: 28 },
              { header: "City", key: "city", width: 16 },
              { header: "Type", key: "partyTypeHint", width: 12 },
              { header: "Contact", key: "contactPerson", width: 20 },
              { header: "Phones", key: "phones", width: 18 },
              { header: "GST", key: "gstNumber", width: 18 },
            ],
            rows: snapshot.data.parties.filter((p) => !p.deletedAt),
          },
          {
            name: "Deals",
            columns: [
              { header: "Contract No", key: "contractNo", width: 18 },
              { header: "FY", key: "financialYear", width: 10 },
              { header: "Date", key: "dateStr", width: 13 },
              { header: "Bags", key: "bags", width: 10 },
              { header: "Bharti", key: "bhartiKg", width: 10 },
              { header: "Total kg", key: "totalKg", width: 12 },
              { header: "Quintals", key: "totalQuintals", width: 12 },
              { header: "Rate", key: "sellerRate", width: 12 },
              { header: "Unit", key: "rateUnit", width: 12 },
              { header: "Deal Value", key: "dealValue", width: 15 },
              { header: "Status", key: "status", width: 12 },
            ],
            rows: snapshot.data.deals
              .filter((d) => !d.deletedAt)
              .map((d) => ({ ...d, dateStr: formatDateDDMMYYYY(d.date) })),
          },
          {
            name: "BrokerageEntries",
            columns: [
              { header: "Deal ID", key: "dealId", width: 24 },
              { header: "Role", key: "payerRole", width: 10 },
              { header: "Basis", key: "basis", width: 14 },
              { header: "Rate", key: "rateValue", width: 12 },
              { header: "Amount Due", key: "amountDue", width: 14 },
            ],
            rows: snapshot.data.brokerageEntries,
          },
          {
            name: "BrokeragePayments",
            columns: [
              { header: "Entry ID", key: "entryId", width: 24 },
              { header: "Amount", key: "amount", width: 14 },
              { header: "Date", key: "dateStr", width: 13 },
              { header: "Mode", key: "mode", width: 14 },
              { header: "Ref No", key: "referenceNo", width: 18 },
            ],
            rows: snapshot.data.brokeragePayments
              .filter((p) => !p.deletedAt)
              .map((p) => ({ ...p, dateStr: formatDateDDMMYYYY(p.paymentDate) })),
          },
        ],
      });

      return new NextResponse(new Uint8Array(buf), {
        headers: {
          "Content-Type":
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="broker-ledger-full-${new Date().toISOString().slice(0, 10)}.xlsx"`,
        },
      });
    }

    const backups = await listBackups();
    return NextResponse.json({ backups });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST() {
  try {
    await requireOwner();
    const result = await createDatabaseBackup();
    const backups = await listBackups();
    return NextResponse.json({ created: result, backups }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

