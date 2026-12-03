"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  Camera,
  CheckCircle2,
  Edit,
  FileDown,
  IndianRupee,
  Printer,
  Share2,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";
import {
  formatDateDDMMYYYY,
  formatIndianNumber,
  formatINR,
  formatRateUnitLabel,
  toDateInputValue,
} from "@/lib/format";
import { shareDealOnWhatsApp } from "@/lib/share-deal";

interface DealDetail {
  id: string;
  contractNo: string;
  paperContractNo?: string | null;
  financialYear: string;
  date: string;
  bags: number;
  bhartiKg: number;
  totalKg: number;
  totalQuintals: number;
  rateUnit: string;
  sellerRate: number;
  buyerRate: number | null;
  dealValue: number;
  conditionText: string | null;
  noteSentDate: string | null;
  sentToSeller: boolean;
  sentToBuyer: boolean;
  status: string;
  remarks: string | null;
  firm: {
    id: string;
    name: string;
    topHeading?: string | null;
    jurisdiction?: string | null;
    sisterConcern?: string | null;
    address: string;
    phones: string;
    logoPath: string | null;
    gstNumber: string | null;
    panNumber: string | null;
    termsText: string;
    footerTagline?: string | null;
  };
  seller: { id: string; name: string; city: string; phones: string | null; gstNumber: string | null };
  buyer: { id: string; name: string; city: string; phones: string | null; gstNumber: string | null };
  item: { nameEn: string; nameGu: string | null; nameHi: string | null };
  attachments: Array<{
    id: string;
    fileName: string;
    filePath: string;
    mimeType: string;
  }>;
  brokerageEntries: Array<{
    id: string;
    payerRole: string;
    basis: string;
    rateValue: number;
    amountDue: number;
    payerParty: { id: string; name: string; city: string };
    payments: Array<{
      id: string;
      amount: number;
      paymentDate: string;
      mode: string;
      referenceNo: string | null;
      notes: string | null;
    }>;
  }>;
  brokerageSummary: {
    billed: number;
    received: number;
    pending: number;
    status: string;
  };
}

interface AuditEntry {
  id: string;
  userName: string | null;
  action: string;
  summary: string | null;
  createdAt: string;
}

function DealDetailInner() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { t, lang } = useApp();

  const [deal, setDeal] = useState<DealDetail | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
  const [paymentModes, setPaymentModes] = useState<string[]>(["CASH", "UPI", "BANK_TRANSFER", "CHEQUE"]);

  // Payment modal (create or edit)
  const [payEntryId, setPayEntryId] = useState<string | null>(null);
  const [editingPaymentId, setEditingPaymentId] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payDate, setPayDate] = useState(toDateInputValue(new Date()));
  const [payMode, setPayMode] = useState("UPI");
  const [payRef, setPayRef] = useState("");
  const [payNotes, setPayNotes] = useState("");
  const [savingPay, setSavingPay] = useState(false);

  const loadDeal = useCallback(async () => {
    setLoading(true);
    try {
      const [dRes, sRes] = await Promise.all([
        fetch(`/api/deals/${params.id}`, { cache: "no-store" }),
        fetch("/api/settings"),
      ]);
      if (dRes.ok) {
        const data = await dRes.json();
        setDeal(data.deal);
        setAuditLogs(data.auditLogs || []);
      }
      if (sRes.ok) {
        const sData = await sRes.json();
        if (sData.settings?.paymentModesJson) {
          try {
            setPaymentModes(JSON.parse(sData.settings.paymentModesJson));
          } catch {
            // keep default
          }
        }
      }
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    void loadDeal();
  }, [loadDeal]);

  const handleUploadPhotos = async (files: FileList | null) => {
    if (!files || files.length === 0 || !deal) return;
    const fd = new FormData();
    Array.from(files).forEach((f) => fd.append("files", f));
    await fetch(`/api/deals/${deal.id}/attachments`, { method: "POST", body: fd });
    await loadDeal();
  };

  const handleDeletePhoto = async (attId: string) => {
    if (!confirm(t.common.confirmDelete)) return;
    await fetch(`/api/attachments/${attId}`, { method: "DELETE" });
    await loadDeal();
  };

  const handleSoftDeleteDeal = async () => {
    if (!deal || !confirm(t.common.confirmDelete)) return;
    const res = await fetch(`/api/deals/${deal.id}`, { method: "DELETE" });
    if (res.ok) {
      router.replace("/deals");
    }
  };

  const handleShareWhatsApp = async () => {
    if (!deal) return;
    await shareDealOnWhatsApp(deal, lang);
  };

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!payEntryId && !editingPaymentId) || Number(payAmount) <= 0) return;
    setSavingPay(true);
    try {
      const url = editingPaymentId
        ? `/api/brokerage/payments/${editingPaymentId}`
        : `/api/brokerage/${payEntryId}/payments`;
      const method = editingPaymentId ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: Number(payAmount),
          paymentDate: payDate,
          mode: payMode,
          referenceNo: payRef || null,
          notes: payNotes || null,
        }),
      });
      if (res.ok) {
        setPayEntryId(null);
        setEditingPaymentId(null);
        setPayAmount("");
        setPayRef("");
        setPayNotes("");
        await loadDeal();
      }
    } finally {
      setSavingPay(false);
    }
  };

  const handleDeletePayment = async (paymentId: string) => {
    if (!confirm(t.common.confirmDelete)) return;
    await fetch(`/api/brokerage/payments/${paymentId}`, { method: "DELETE" });
    await loadDeal();
  };

  if (loading) {
    return <div className="py-12 text-center text-stone-500">{t.common.loading}</div>;
  }
  if (!deal) {
    return <div className="py-12 text-center text-rose-600">Deal not found</div>;
  }

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      {/* Top Action Bar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/deals" className="text-sm font-semibold text-emerald-700 hover:underline">
            ← {t.nav.deals}
          </Link>
          <h1 className="text-2xl font-bold text-stone-900 mt-0.5">{deal.contractNo}</h1>
        </div>

        <div className="flex flex-wrap gap-2">
          <a
            href={`/api/deals/${deal.id}/pdf`}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-bold text-sm flex items-center gap-2 shadow"
          >
            <FileDown className="w-4 h-4" />
            <span>{t.deal.contractPdf}</span>
          </a>
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[44px] px-4 py-2 bg-white border border-stone-300 rounded-xl font-semibold text-sm flex items-center gap-2"
          >
            <Printer className="w-4 h-4" />
            <span>{t.common.print}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleShareWhatsApp()}
            className="min-h-[44px] px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-xl font-bold text-sm flex items-center gap-2 shadow"
          >
            <Share2 className="w-4 h-4" />
            <span>{t.common.shareWhatsApp}</span>
          </button>
          <Link
            href={`/deals/${deal.id}/edit`}
            className="min-h-[44px] px-4 py-2 bg-amber-100 hover:bg-amber-200 text-amber-950 rounded-xl font-semibold text-sm flex items-center gap-1.5"
          >
            <Edit className="w-4 h-4" />
            <span>{t.common.edit}</span>
          </Link>
          <button
            type="button"
            onClick={handleSoftDeleteDeal}
            className="min-h-[44px] px-3.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl font-semibold text-sm flex items-center gap-1.5"
          >
            <Trash2 className="w-4 h-4" />
            <span>{t.common.delete}</span>
          </button>
        </div>
      </div>

      {/* Paper Contract Note Preview (also prints cleanly!) */}
      <div className="bg-white border-2 border-red-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="px-5 pt-3 pb-2 text-center">
          {deal.firm.topHeading && (
            <div className="text-xs font-bold text-red-900">{deal.firm.topHeading}</div>
          )}
          {deal.firm.jurisdiction && (
            <div className="text-[11px] text-stone-600">{deal.firm.jurisdiction}</div>
          )}
          {deal.firm.phones && (
            <div className="text-xs font-semibold text-stone-700 mt-1">
              Mob.: {deal.firm.phones}
            </div>
          )}
        </div>

        <div className="bg-red-700 text-white px-5 py-2.5 flex items-center justify-center gap-3">
          {deal.firm.logoPath && (
            <img
              src={`/api/uploads/${deal.firm.logoPath}`}
              alt={deal.firm.name}
              className="h-10 w-auto object-contain bg-white rounded p-0.5"
            />
          )}
          <h2 className="text-xl md:text-2xl font-bold uppercase tracking-wide">
            {deal.firm.name}
          </h2>
        </div>

        <div className="px-5 py-2 text-center border-b border-red-700">
          {deal.firm.address && (
            <div className="text-xs font-semibold text-stone-700">{deal.firm.address}</div>
          )}
          {deal.firm.sisterConcern && (
            <div className="text-xs font-bold text-red-800 mt-0.5">{deal.firm.sisterConcern}</div>
          )}
        </div>

        <div className="p-5 md:p-6 space-y-4">
          <div className="text-center text-sm font-bold text-red-800 tracking-widest">
            CONTRACT FORM
          </div>

          <div className="flex flex-wrap justify-between gap-2 text-sm border-b border-stone-200 pb-2">
            <div>
              <strong className="text-red-800">NO. :</strong>{" "}
              <span className="font-bold">
                {deal.contractNo}
                {deal.paperContractNo ? ` (Paper Ref: ${deal.paperContractNo})` : ""}
              </span>
            </div>
            <div>
              <strong className="text-red-800">DATE :</strong>{" "}
              <span className="font-bold">{formatDateDDMMYYYY(deal.date)}</span>
            </div>
          </div>

          {deal.firm.termsText && (
            <div className="space-y-1">
              <div className="text-center">
                <span className="inline-block bg-red-700 text-white text-xs font-bold px-3.5 py-0.5 rounded-full">
                  शर्त
                </span>
              </div>
              <div className="text-xs text-stone-700 whitespace-pre-line leading-relaxed">
                {deal.firm.termsText}
              </div>
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-3">
            <div className="border border-stone-200 rounded-xl p-3.5">
              <div className="text-xs font-bold uppercase text-red-800 mb-1">
                {t.deal.seller}
              </div>
              <div className="text-base font-bold">M/s. {deal.seller.name}</div>
              <div className="text-xs text-stone-600">
                {deal.seller.city}
                {deal.seller.phones ? ` • ${deal.seller.phones}` : ""}
              </div>
              {deal.sentToSeller && (
                <div className="mt-1.5 inline-flex items-center gap-1 text-xs text-emerald-700 font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5" /> {t.deal.sentToSeller}
                </div>
              )}
            </div>

            <div className="border border-stone-200 rounded-xl p-3.5">
              <div className="text-xs font-bold uppercase text-red-800 mb-1">
                {t.deal.buyer}
              </div>
              <div className="text-base font-bold">M/s. {deal.buyer.name}</div>
              <div className="text-xs text-stone-600">
                {deal.buyer.city}
                {deal.buyer.phones ? ` • ${deal.buyer.phones}` : ""}
              </div>
              {deal.sentToBuyer && (
                <div className="mt-1.5 inline-flex items-center gap-1 text-xs text-emerald-700 font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5" /> {t.deal.sentToBuyer}
                </div>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm border border-stone-300">
              <tbody>
                <tr className="border-b border-stone-200">
                  <th className="bg-red-50 text-red-950 p-2.5 text-left w-1/3">
                    मालकी जात ({t.deal.item})
                  </th>
                  <td className="p-2.5 font-bold">
                    {[deal.item.nameEn, deal.item.nameGu, deal.item.nameHi]
                      .filter(Boolean)
                      .join(" / ")}
                  </td>
                </tr>
                <tr className="border-b border-stone-200">
                  <th className="bg-red-50 text-red-950 p-2.5 text-left">
                    दागीना &amp; भरती
                  </th>
                  <td className="p-2.5">
                    <strong>{formatIndianNumber(deal.bags, 0)} Bags</strong> ×{" "}
                    {formatIndianNumber(deal.bhartiKg, 2)} kg (
                    {formatIndianNumber(deal.totalQuintals, 3)} Quintals)
                  </td>
                </tr>
                <tr className="border-b border-stone-200">
                  <th className="bg-red-50 text-red-950 p-2.5 text-left">
                    भाव ({t.deal.sellerRate})
                  </th>
                  <td className="p-2.5 font-bold">
                    {formatINR(deal.sellerRate, 2)}
                    {deal.buyerRate && deal.buyerRate !== deal.sellerRate
                      ? ` | Buyer: ${formatINR(deal.buyerRate, 2)}`
                      : ""}{" "}
                    <span className="font-normal text-stone-600">
                      ({formatRateUnitLabel(deal.rateUnit, lang)})
                    </span>
                  </td>
                </tr>
                <tr className="border-b border-stone-200">
                  <th className="bg-red-50 text-red-950 p-2.5 text-left">
                    कन्डीशन ({t.deal.condition})
                  </th>
                  <td className="p-2.5 whitespace-pre-line">{deal.conditionText || "-"}</td>
                </tr>
                <tr>
                  <th className="bg-red-50 text-red-950 p-2.5 text-left">
                    {t.deal.dealValue}
                  </th>
                  <td className="p-2.5 font-bold text-base">
                    {formatINR(deal.dealValue, 2)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="text-center text-sm font-bold text-red-800">
            सोदे की नोंध दोनो पार्टीयोको भेजी है ।
            {deal.noteSentDate && (
              <div className="text-xs font-semibold text-stone-700 mt-0.5">
                ता. {formatDateDDMMYYYY(deal.noteSentDate)}
              </div>
            )}
          </div>
          {deal.remarks && (
            <div className="text-center text-xs text-stone-600">
              <strong>{t.deal.remarks}:</strong> {deal.remarks}
            </div>
          )}
        </div>

        {deal.firm.footerTagline && (
          <div className="bg-red-700 text-white text-center px-4 py-2 text-xs font-semibold whitespace-pre-line">
            {deal.firm.footerTagline}
          </div>
        )}
      </div>

      {/* Brokerage & Payments Section */}
      <div className="no-print bg-white rounded-2xl border border-stone-200 p-4 md:p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-stone-900 flex items-center gap-2">
            <IndianRupee className="w-5 h-5 text-emerald-700" />
            {t.deal.brokerageSection}
          </h2>
          <div className="text-sm font-semibold">
            {t.brokerage.billed}: {formatINR(deal.brokerageSummary.billed, 0)} |{" "}
            {t.brokerage.received}: {formatINR(deal.brokerageSummary.received, 0)} |{" "}
            <span className="text-amber-700">
              {t.brokerage.pending}: {formatINR(deal.brokerageSummary.pending, 0)}
            </span>
          </div>
        </div>

        {deal.brokerageEntries.length === 0 ? (
          <div className="text-sm text-stone-500">No brokerage configured on this deal.</div>
        ) : (
          <div className="space-y-3">
            {deal.brokerageEntries.map((entry) => {
              const rec = entry.payments.reduce((a, p) => a + p.amount, 0);
              const pend = Math.max(0, entry.amountDue - rec);
              return (
                <div key={entry.id} className="border border-stone-200 rounded-xl p-3.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-bold px-2 py-0.5 rounded bg-stone-100 mr-2">
                        {entry.payerRole}
                      </span>
                      <span className="font-bold text-stone-900">{entry.payerParty.name}</span>
                      <span className="text-xs text-stone-500 ml-2">
                        ({entry.basis} @ {entry.rateValue})
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right text-sm">
                        <div>
                          Due: <strong>{formatINR(entry.amountDue, 0)}</strong>
                        </div>
                        <div className="text-xs text-amber-700 font-semibold">
                          Pending: {formatINR(pend, 0)}
                        </div>
                      </div>
                      {pend > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPaymentId(null);
                            setPayEntryId(entry.id);
                            setPayAmount(String(pend));
                            setPayDate(toDateInputValue(new Date()));
                            setPayRef("");
                            setPayNotes("");
                          }}
                          className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold"
                        >
                          + {t.brokerage.recordPayment}
                        </button>
                      )}
                    </div>
                  </div>

                  {entry.payments.length > 0 && (
                    <div className="bg-stone-50 rounded-lg p-2.5 text-xs space-y-1">
                      {entry.payments.map((p) => (
                        <div key={p.id} className="flex items-center justify-between gap-2">
                          <span>
                            {formatDateDDMMYYYY(p.paymentDate)} • <strong>{p.mode}</strong>
                            {p.referenceNo ? ` (${p.referenceNo})` : ""}
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-emerald-700">
                              +{formatINR(p.amount, 0)}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPaymentId(p.id);
                                setPayEntryId(entry.id);
                                setPayAmount(String(p.amount));
                                setPayDate(toDateInputValue(p.paymentDate));
                                setPayMode(p.mode);
                                setPayRef(p.referenceNo || "");
                                setPayNotes(p.notes || "");
                              }}
                              className="text-stone-400 hover:text-amber-700"
                              title={t.common.edit}
                            >
                              <Edit className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeletePayment(p.id)}
                              className="text-stone-400 hover:text-rose-600"
                              title={t.common.delete}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Paper Contract Photos + Viewer */}
      <div className="no-print bg-white rounded-2xl border border-stone-200 p-4 md:p-5 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-stone-900">{t.deal.photos}</h2>
          <div className="flex gap-2">
            <label className="px-3.5 py-2 rounded-xl border border-stone-300 bg-stone-50 hover:bg-stone-100 cursor-pointer text-xs font-semibold flex items-center gap-1.5">
              <Upload className="w-4 h-4" />
              <span>Upload</span>
              <input
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => void handleUploadPhotos(e.target.files)}
              />
            </label>
            <label className="px-3.5 py-2 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 cursor-pointer text-xs font-semibold text-emerald-900 flex items-center gap-1.5">
              <Camera className="w-4 h-4" />
              <span>Camera</span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => void handleUploadPhotos(e.target.files)}
              />
            </label>
          </div>
        </div>

        {deal.attachments.length === 0 ? (
          <div className="text-sm text-stone-400 py-3">No photos attached yet.</div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {deal.attachments.map((att) => (
              <div
                key={att.id}
                className="relative group border border-stone-200 rounded-xl overflow-hidden bg-stone-100"
              >
                <img
                  src={`/api/uploads/${att.filePath}`}
                  alt={att.fileName}
                  onClick={() => setLightboxSrc(`/api/uploads/${att.filePath}`)}
                  className="w-full h-36 object-cover cursor-pointer hover:opacity-90"
                />
                <button
                  type="button"
                  onClick={() => void handleDeletePhoto(att.id)}
                  className="absolute top-1.5 right-1.5 p-1.5 rounded-full bg-black/60 text-white hover:bg-rose-600"
                  title="Delete photo"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Audit History */}
      <div className="no-print bg-white rounded-2xl border border-stone-200 p-4 md:p-5 shadow-sm space-y-2">
        <h2 className="text-base font-bold text-stone-800">{t.deal.auditHistory}</h2>
        {auditLogs.length === 0 ? (
          <div className="text-xs text-stone-400">No audit entries</div>
        ) : (
          <div className="divide-y divide-stone-100 text-xs">
            {auditLogs.map((log) => (
              <div key={log.id} className="py-2 flex flex-wrap justify-between gap-2">
                <div>
                  <span className="font-bold text-stone-700 mr-1.5">[{log.action}]</span>
                  <span>{log.summary}</span>
                </div>
                <div className="text-stone-500">
                  {log.userName} • {formatDateDDMMYYYY(log.createdAt)}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Lightbox Modal */}
      {lightboxSrc && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
          onClick={() => setLightboxSrc(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxSrc(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-white text-stone-900"
          >
            <X className="w-6 h-6" />
          </button>
          <img
            src={lightboxSrc}
            alt="Contract attachment"
            className="max-h-[90vh] max-w-[95vw] object-contain rounded-lg"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {/* Record / Edit Payment Modal */}
      {(payEntryId || editingPaymentId) && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSavePayment}
            className="bg-white rounded-2xl w-full max-w-md p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">
                {editingPaymentId ? `${t.common.edit} Payment` : t.brokerage.recordPayment}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setPayEntryId(null);
                  setEditingPaymentId(null);
                }}
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1">
                {t.brokerage.paymentAmount} *
              </label>
              <input
                type="number"
                step="0.01"
                min={0.01}
                required
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="w-full min-h-[46px] px-3.5 py-2 border border-stone-300 rounded-xl text-lg font-bold"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-semibold mb-1">
                  {t.brokerage.paymentDate}
                </label>
                <input
                  type="date"
                  required
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="w-full min-h-[46px] px-3 py-2 border border-stone-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold mb-1">
                  {t.brokerage.paymentMode}
                </label>
                <select
                  value={payMode}
                  onChange={(e) => setPayMode(e.target.value)}
                  className="w-full min-h-[46px] px-3 py-2 border border-stone-300 rounded-xl bg-white"
                >
                  {paymentModes.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1">
                {t.brokerage.referenceNo}
              </label>
              <input
                type="text"
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                placeholder="UTR / Cheque No."
                className="w-full min-h-[46px] px-3.5 py-2 border border-stone-300 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1">{t.common.notes}</label>
              <input
                type="text"
                value={payNotes}
                onChange={(e) => setPayNotes(e.target.value)}
                className="w-full min-h-[46px] px-3.5 py-2 border border-stone-300 rounded-xl"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setPayEntryId(null);
                  setEditingPaymentId(null);
                }}
                className="px-4 py-2.5 rounded-xl border border-stone-300 font-semibold"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                disabled={savingPay}
                className="px-5 py-2.5 rounded-xl bg-emerald-700 text-white font-bold"
              >
                {savingPay ? t.common.saving : t.common.save}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default function DealDetailPage() {
  return (
    <AppShell>
      <DealDetailInner />
    </AppShell>
  );
}

