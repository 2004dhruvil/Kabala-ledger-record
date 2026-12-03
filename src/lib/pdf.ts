import fs from "node:fs";
import path from "node:path";
import puppeteer, { type Browser } from "puppeteer-core";
import { formatDateDDMMYYYY, formatIndianNumber, formatINR, formatRateUnitLabel } from "./format";

const CHROME_CANDIDATES = [
  process.env.PDF_CHROME_PATH,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].filter((p): p is string => Boolean(p));

function findChromeExecutable(): string {
  for (const candidate of CHROME_CANDIDATES) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(
    "No Chromium/Chrome/Edge binary found for server-side PDF. Set PDF_CHROME_PATH in .env."
  );
}

let cachedFontCss: string | null = null;

function getEmbeddedFontCss(): string {
  if (cachedFontCss !== null) return cachedFontCss;

  const fonts: Array<{ family: string; file: string; weight: number }> = [
    {
      family: "Noto Sans",
      file: "@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff2",
      weight: 400,
    },
    {
      family: "Noto Sans",
      file: "@fontsource/noto-sans/files/noto-sans-latin-700-normal.woff2",
      weight: 700,
    },
    {
      family: "Noto Sans Gujarati",
      file: "@fontsource/noto-sans-gujarati/files/noto-sans-gujarati-gujarati-400-normal.woff2",
      weight: 400,
    },
    {
      family: "Noto Sans Gujarati",
      file: "@fontsource/noto-sans-gujarati/files/noto-sans-gujarati-gujarati-700-normal.woff2",
      weight: 700,
    },
    {
      family: "Noto Sans Devanagari",
      file: "@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-400-normal.woff2",
      weight: 400,
    },
    {
      family: "Noto Sans Devanagari",
      file: "@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-700-normal.woff2",
      weight: 700,
    },
  ];

  const rules: string[] = [];
  for (const f of fonts) {
    const full = path.resolve(process.cwd(), "node_modules", f.file);
    if (fs.existsSync(full)) {
      const b64 = fs.readFileSync(full).toString("base64");
      rules.push(
        `@font-face { font-family: '${f.family}'; font-style: normal; font-weight: ${f.weight}; src: url(data:font/woff2;base64,${b64}) format('woff2'); }`
      );
    }
  }

  cachedFontCss = rules.join("\n");
  return cachedFontCss;
}

const globalForPdf = globalThis as unknown as {
  pdfBrowserPromise?: Promise<Browser>;
};

async function getPdfBrowser(): Promise<Browser> {
  if (globalForPdf.pdfBrowserPromise) {
    try {
      const existing = await globalForPdf.pdfBrowserPromise;
      if (existing.connected) return existing;
    } catch {
      globalForPdf.pdfBrowserPromise = undefined;
    }
  }

  const executablePath = findChromeExecutable();
  const launchPromise = puppeteer.launch({
    executablePath,
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
  });
  globalForPdf.pdfBrowserPromise = launchPromise;

  const browser = await launchPromise;
  browser.once("disconnected", () => {
    if (globalForPdf.pdfBrowserPromise === launchPromise) {
      globalForPdf.pdfBrowserPromise = undefined;
    }
  });
  return browser;
}

export async function renderHtmlToPdfBuffer(html: string, landscape = false): Promise<Buffer> {
  const browser = await getPdfBrowser();
  const page = await browser.newPage();

  try {
    await page.setContent(html, { waitUntil: "load" });
    const pdfUint8 = await page.pdf({
      format: "A4",
      landscape,
      printBackground: true,
      margin: { top: "12mm", right: "12mm", bottom: "12mm", left: "12mm" },
    });
    return Buffer.from(pdfUint8);
  } finally {
    await page.close().catch(() => {});
  }
}

export function escapeHtml(str: string | null | undefined): string {
  if (!str) return "";
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export interface ContractPdfData {
  firm: {
    name: string;
    topHeading?: string | null;
    jurisdiction?: string | null;
    sisterConcern?: string | null;
    address: string;
    phones: string;
    gstNumber?: string | null;
    panNumber?: string | null;
    termsText: string;
    footerTagline?: string | null;
    logoDataUri?: string | null;
  };
  contractNo: string;
  paperContractNo?: string | null;
  financialYear: string;
  date: Date;
  noteSentDate?: Date | null;
  seller: { name: string; city: string; phones?: string | null; gstNumber?: string | null };
  buyer: { name: string; city: string; phones?: string | null; gstNumber?: string | null };
  item: { nameEn: string; nameGu?: string | null; nameHi?: string | null };
  bags: number;
  bhartiKg: number;
  totalKg: number;
  totalQuintals: number;
  rateUnit: string;
  sellerRate: number;
  buyerRate?: number | null;
  dealValue: number;
  conditionText?: string | null;
  remarks?: string | null;
  status: string;
}

export function buildContractHtml(data: ContractPdfData): string {
  const fontCss = getEmbeddedFontCss();
  const itemDisplay = [data.item.nameEn, data.item.nameGu, data.item.nameHi]
    .filter(Boolean)
    .join(" / ");

  const rateText =
    data.buyerRate && data.buyerRate !== data.sellerRate
      ? `Seller: ${formatINR(data.sellerRate, 2)} | Buyer: ${formatINR(data.buyerRate, 2)} (${formatRateUnitLabel(data.rateUnit)})`
      : `${formatINR(data.sellerRate, 2)} (${formatRateUnitLabel(data.rateUnit)})`;

  const displayNo = data.paperContractNo
    ? `${data.contractNo} (Ref: ${data.paperContractNo})`
    : data.contractNo;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<style>
${fontCss}
* { box-sizing: border-box; }
body {
  font-family: "Noto Sans", "Noto Sans Gujarati", "Noto Sans Devanagari", sans-serif;
  color: #1c1917;
  margin: 0;
  padding: 0;
  font-size: 13px;
  line-height: 1.45;
}
.sheet {
  border: 2px solid #991b1b;
  border-radius: 6px;
  overflow: hidden;
  background: #ffffff;
}
.top-meta {
  padding: 12px 20px 8px 20px;
  text-align: center;
}
.invocation {
  font-size: 12px;
  font-weight: 700;
  color: #7f1d1d;
}
.jurisdiction {
  font-size: 11px;
  color: #44403c;
}
.phones-row {
  margin-top: 6px;
  font-size: 11.5px;
  color: #292524;
  font-weight: 600;
}
.firm-band {
  background: #b91c1c;
  color: #ffffff;
  padding: 8px 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 14px;
}
.firm-logo {
  max-height: 46px;
  max-width: 72px;
  background: #ffffff;
  border-radius: 4px;
  padding: 2px;
  object-fit: contain;
}
.firm-name {
  font-size: 24px;
  font-weight: 700;
  margin: 0;
  text-transform: uppercase;
  letter-spacing: 1px;
}
.sub-header {
  text-align: center;
  padding: 6px 20px 8px 20px;
  border-bottom: 1.5px solid #b91c1c;
}
.address-line {
  font-size: 11.5px;
  color: #292524;
  font-weight: 600;
}
.sister-line {
  font-size: 12.5px;
  font-weight: 700;
  color: #991b1b;
  margin-top: 2px;
}
.body-pad {
  padding: 12px 22px 16px 22px;
}
.title-center {
  text-align: center;
  font-size: 16px;
  font-weight: 700;
  color: #991b1b;
  letter-spacing: 2px;
  margin-bottom: 6px;
}
.no-date-row {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  font-size: 14px;
  margin-bottom: 10px;
}
.underline-val {
  border-bottom: 1px solid #44403c;
  padding: 0 8px 2px 8px;
  font-weight: 700;
  color: #1c1917;
}
.terms-pill-wrap {
  text-align: center;
  margin: 8px 0 6px 0;
}
.terms-pill {
  display: inline-block;
  background: #b91c1c;
  color: #ffffff;
  font-size: 12px;
  font-weight: 700;
  padding: 2px 14px;
  border-radius: 999px;
}
.terms-box {
  font-size: 11.5px;
  white-space: pre-line;
  color: #292524;
  margin-bottom: 12px;
  line-height: 1.5;
}
.parties-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
  margin-bottom: 14px;
}
.party-box {
  border-bottom: 1px solid #57534e;
  padding-bottom: 6px;
}
.party-title {
  text-align: center;
  font-size: 12px;
  font-weight: 700;
  color: #991b1b;
  text-transform: uppercase;
  margin-bottom: 4px;
}
.party-name {
  font-size: 14.5px;
  font-weight: 700;
  color: #1c1917;
}
.party-city {
  font-size: 12.5px;
  color: #44403c;
  margin-top: 2px;
}
table.details {
  width: 100%;
  border-collapse: collapse;
  margin-bottom: 12px;
}
table.details th, table.details td {
  border: 1px solid #d6d3d1;
  padding: 7px 10px;
  text-align: left;
}
table.details th {
  background: #fef2f2;
  color: #7f1d1d;
  font-weight: 700;
  width: 24%;
}
.sent-note {
  text-align: center;
  margin-top: 10px;
  font-size: 13px;
  font-weight: 700;
  color: #7f1d1d;
}
.sent-date {
  text-align: center;
  font-size: 13px;
  margin-top: 3px;
  font-weight: 600;
}
.sig-row {
  display: grid;
  grid-template-columns: 1fr 1fr 1fr;
  gap: 18px;
  margin-top: 34px;
  text-align: center;
  font-size: 12px;
}
.sig-line {
  border-top: 1px solid #44403c;
  padding-top: 4px;
  font-weight: 700;
}
.footer-band {
  background: #b91c1c;
  color: #ffffff;
  text-align: center;
  padding: 8px 16px;
  font-size: 12px;
  font-weight: 600;
  white-space: pre-line;
}
</style>
</head>
<body>
  <div class="sheet">
    <div class="top-meta">
      ${data.firm.topHeading ? `<div class="invocation">${escapeHtml(data.firm.topHeading)}</div>` : ""}
      ${data.firm.jurisdiction ? `<div class="jurisdiction">${escapeHtml(data.firm.jurisdiction)}</div>` : ""}
      ${data.firm.phones ? `<div class="phones-row">Mob.: ${escapeHtml(data.firm.phones)}</div>` : ""}
    </div>

    <div class="firm-band">
      ${data.firm.logoDataUri ? `<img class="firm-logo" src="${data.firm.logoDataUri}" alt="Logo" />` : ""}
      <h1 class="firm-name">${escapeHtml(data.firm.name)}</h1>
    </div>

    <div class="sub-header">
      ${data.firm.address ? `<div class="address-line">${escapeHtml(data.firm.address)}</div>` : ""}
      ${data.firm.sisterConcern ? `<div class="sister-line">${escapeHtml(data.firm.sisterConcern)}</div>` : ""}
      ${
        data.firm.gstNumber || data.firm.panNumber
          ? `<div style="font-size:11px;color:#57534e;margin-top:2px;">${
              data.firm.gstNumber ? `GST: ${escapeHtml(data.firm.gstNumber)}` : ""
            }${
              data.firm.gstNumber && data.firm.panNumber ? " | " : ""
            }${data.firm.panNumber ? `PAN: ${escapeHtml(data.firm.panNumber)}` : ""}</div>`
          : ""
      }
    </div>

    <div class="body-pad">
      <div class="title-center">CONTRACT FORM</div>
      <div class="no-date-row">
        <div><strong style="color:#991b1b;">NO. :</strong> <span class="underline-val">${escapeHtml(displayNo)}</span></div>
        <div><strong style="color:#991b1b;">DATE :</strong> <span class="underline-val">${formatDateDDMMYYYY(data.date)}</span></div>
      </div>

      ${
        data.firm.termsText
          ? `<div class="terms-pill-wrap"><span class="terms-pill">शर्त</span></div>
             <div class="terms-box">${escapeHtml(data.firm.termsText)}</div>`
          : ""
      }

      <div class="parties-grid">
        <div class="party-box">
          <div class="party-title">SELLER</div>
          <div class="party-name">M/s. ${escapeHtml(data.seller.name)}</div>
          <div class="party-city">${escapeHtml(data.seller.city)}${data.seller.phones ? ` • ${escapeHtml(data.seller.phones)}` : ""}</div>
        </div>
        <div class="party-box">
          <div class="party-title">BUYER</div>
          <div class="party-name">M/s. ${escapeHtml(data.buyer.name)}</div>
          <div class="party-city">${escapeHtml(data.buyer.city)}${data.buyer.phones ? ` • ${escapeHtml(data.buyer.phones)}` : ""}</div>
        </div>
      </div>

      <table class="details">
        <tr>
          <th>मालकी जात (Item)</th>
          <td><strong>${escapeHtml(itemDisplay)}</strong></td>
          <th>दागीना (Bags)</th>
          <td><strong>${formatIndianNumber(data.bags, 0)}</strong></td>
        </tr>
        <tr>
          <th>भरती (Bharti)</th>
          <td>${formatIndianNumber(data.bhartiKg, 2)} kg/bag &nbsp;(Total: <strong>${formatIndianNumber(data.totalQuintals, 3)} Qtl</strong>)</td>
          <th>भाव (Rate)</th>
          <td><strong>${escapeHtml(rateText)}</strong></td>
        </tr>
        <tr>
          <th>कन्डीशन (Condition)</th>
          <td colspan="3">${escapeHtml(data.conditionText || "-")}</td>
        </tr>
        <tr>
          <th>अंदाजित रकम (Value)</th>
          <td><strong>${formatINR(data.dealValue, 2)}</strong></td>
          <th>स्थिति (Status)</th>
          <td>${escapeHtml(data.status)}</td>
        </tr>
      </table>

      <div class="sent-note">सोदे की नोंध दोनो पार्टीयोको भेजी है ।</div>
      <div class="sent-date">${data.noteSentDate ? `ता. ${formatDateDDMMYYYY(data.noteSentDate)}` : ""}</div>
      ${data.remarks ? `<div style="text-align:center;font-size:12px;color:#44403c;margin-top:4px;">Remarks: ${escapeHtml(data.remarks)}</div>` : ""}

      <div class="sig-row">
        <div class="sig-line">Seller Signature</div>
        <div class="sig-line">Buyer Signature</div>
        <div class="sig-line">दलाल की सही (${escapeHtml(data.firm.name)})</div>
      </div>
    </div>

    ${data.firm.footerTagline ? `<div class="footer-band">${escapeHtml(data.firm.footerTagline)}</div>` : ""}
  </div>
</body>
</html>`;
}

export function buildReportHtml(params: {
  title: string;
  subtitle: string;
  columns: string[];
  rows: Array<Array<string | number>>;
  totalsRow?: Array<string | number>;
}): string {
  const fontCss = getEmbeddedFontCss();
  const { title, subtitle, columns, rows, totalsRow } = params;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<style>
${fontCss}
* { box-sizing: border-box; }
body {
  font-family: "Noto Sans", "Noto Sans Gujarati", "Noto Sans Devanagari", sans-serif;
  color: #1c1917;
  font-size: 11px;
  margin: 0;
}
h1 { font-size: 18px; color: #065f46; margin: 0 0 4px 0; }
.sub { color: #57534e; font-size: 11.5px; margin-bottom: 12px; }
table { width: 100%; border-collapse: collapse; }
th, td { border: 1px solid #d6d3d1; padding: 6px 7px; text-align: left; }
th { background: #065f46; color: #ffffff; font-weight: 700; }
tr:nth-child(even) td { background: #fafaf9; }
tr.totals td { background: #ecfdf5; font-weight: 700; border-top: 2px solid #065f46; }
</style>
</head>
<body>
  <h1>${escapeHtml(title)}</h1>
  <div class="sub">${escapeHtml(subtitle)} • Generated ${formatDateDDMMYYYY(new Date())}</div>
  <table>
    <thead>
      <tr>${columns.map((c) => `<th>${escapeHtml(c)}</th>`).join("")}</tr>
    </thead>
    <tbody>
      ${rows
        .map(
          (r) =>
            `<tr>${r.map((cell) => `<td>${escapeHtml(String(cell ?? ""))}</td>`).join("")}</tr>`
        )
        .join("")}
      ${
        totalsRow
          ? `<tr class="totals">${totalsRow
              .map((cell) => `<td>${escapeHtml(String(cell ?? ""))}</td>`)
              .join("")}</tr>`
          : ""
      }
    </tbody>
  </table>
</body>
</html>`;
}
