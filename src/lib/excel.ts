import ExcelJS from "exceljs";

export async function buildExcelBuffer(params: {
  sheets: Array<{
    name: string;
    columns: Array<{ header: string; key: string; width?: number }>;
    rows: Array<Record<string, unknown>>;
  }>;
}): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Broker Ledger";
  workbook.created = new Date();

  for (const sheetDef of params.sheets) {
    const safeName = sheetDef.name.replace(/[*?:\\/\[\]]/g, "").slice(0, 31) || "Sheet";
    const sheet = workbook.addWorksheet(safeName);
    sheet.columns = sheetDef.columns.map((c) => ({
      header: c.header,
      key: c.key,
      width: c.width ?? 18,
    }));

    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
    headerRow.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF065F46" },
    };

    for (const row of sheetDef.rows) {
      sheet.addRow(row);
    }
  }

  const buf = await workbook.xlsx.writeBuffer();
  return Buffer.from(buf);
}

