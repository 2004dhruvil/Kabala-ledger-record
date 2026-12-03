/**
 * Format INR currency with Indian lakh/crore grouping (en-IN).
 */
export function formatINR(amount: number | null | undefined, decimals = 0): string {
  const val = Number(amount ?? 0);
  if (!Number.isFinite(val)) return "₹0";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(val);
}

/**
 * Format plain number with Indian grouping (1,23,456.78).
 */
export function formatIndianNumber(value: number | null | undefined, maxDecimals = 2): string {
  const val = Number(value ?? 0);
  if (!Number.isFinite(val)) return "0";
  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: maxDecimals,
  }).format(val);
}

/**
 * Format Date as DD/MM/YYYY.
 */
export function formatDateDDMMYYYY(dateInput: Date | string | null | undefined): string {
  if (!dateInput) return "-";
  const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(d.getTime())) return "-";
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}

/**
 * Convert Date or ISO string to YYYY-MM-DD for HTML <input type="date">.
 */
export function toDateInputValue(dateInput: Date | string | null | undefined): string {
  if (!dateInput) return "";
  const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(d.getTime())) return "";
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function formatRateUnitLabel(unit: string, lang: "en" | "gu" = "en"): string {
  if (lang === "gu") {
    switch (unit) {
      case "QUINTAL":
        return "ક્વિન્ટલ દીઠ (100 kg)";
      case "PER_20KG":
        return "૨૦ કિલો દીઠ (મણ)";
      case "KG":
        return "કિલો દીઠ";
      default:
        return unit;
    }
  }
  switch (unit) {
    case "QUINTAL":
      return "Per Quintal (100 kg)";
    case "PER_20KG":
      return "Per 20 kg (Mann)";
    case "KG":
      return "Per kg";
    default:
      return unit;
  }
}

