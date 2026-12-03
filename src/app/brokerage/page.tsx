"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Edit, IndianRupee, Trash2, X } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";
import { formatDateDDMMYYYY, formatINR, toDateInputValue } from "@/lib/format";

interface BrokerageEntryRow {
  id: string;
  payerRole: string;
  basis: string;
  rateValue: number;
  amountDue: number;
  received: number;
  pending: number;
  entryStatus: "PENDING" | "PARTIAL" | "PAID";
  payerParty: { id: string; name: string; city: string; phones: string | null };
  deal: {
    id: string;
    contractNo: string;
    date: string;
    firm: { id: string; name: string };
    item: { nameEn: string; nameGu?: string | null };
  };
  payments: Array<{
    id: string;
    amount: number;
    paymentDate: string;
    mode: string;
    referenceNo: string | null;
    notes?: string | null;
  }>;
}

function BrokerageLedgerInner() {
  const { firms, t } = useApp();
  const [entries, setEntries] = useState<BrokerageEntryRow[]>([]);
  const [totals, setTotals] = useState({ billed: 0, received: 0, pending: 0 });
  const [parties, setParties] = useState<Array<{ id: string; name: string; city: string }>>([]);
  const [firmId, setFirmId] = useState("");
  const [partyId, setPartyId] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [paymentModes, setPaymentModes] = useState<string[]>(["CASH", "UPI", "BANK_TRANSFER", "CHEQUE"]);

  const [payModal, setPayModal] = useState<BrokerageEntryRow | null>(null);
  const [editingPaymentId, setEditingPaymentId] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payDate, setPayDate] = useState(toDateInputValue(new Date()));
  const [payMode, setPayMode] = useState("UPI");
  const [payRef, setPayRef] = useState("");
  const [payNotes, setPayNotes] = useState("");
  const [savingPay, setSavingPay] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch("/api/parties").then((r) => r.json()),
      fetch("/api/settings").then((r) => r.json()),
    ]).then(([pRes, sRes]) => {
      setParties(pRes.parties || []);
      if (sRes.settings?.paymentModesJson) {
        try {
          setPaymentModes(JSON.parse(sRes.settings.paymentModesJson));
        } catch {
          // ignore
        }
      }
    });
  }, []);

  const loadEntries = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams();
      if (firmId) sp.set("firmId", firmId);
      if (partyId) sp.set("partyId", partyId);
      if (status) sp.set("status", status);
      const res = await fetch(`/api/brokerage?${sp.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setEntries(data.entries || []);
        setTotals(data.totals || { billed: 0, received: 0, pending: 0 });
      }
    } finally {
      setLoading(false);
    }
  }, [firmId, partyId, status]);

  useEffect(() => {
    void loadEntries();
  }, [loadEntries]);

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!payModal && !editingPaymentId) || Number(payAmount) <= 0) return;
    setSavingPay(true);
    try {
      const url = editingPaymentId
        ? `/api/brokerage/payments/${editingPaymentId}`
        : `/api/brokerage/${payModal!.id}/payments`;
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
        setPayModal(null);
        setEditingPaymentId(null);
        setPayAmount("");
        setPayRef("");
        setPayNotes("");
        await loadEntries();
      }
    } finally {
      setSavingPay(false);
    }
  };

  const handleDeletePayment = async (paymentId: string) => {
    if (!confirm(t.common.confirmDelete)) return;
    await fetch(`/api/brokerage/payments/${paymentId}`, { method: "DELETE" });
    await loadEntries();
  };

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold text-stone-900 flex items-center gap-2">
        <IndianRupee className="w-6 h-6 text-emerald-700" />
        {t.brokerage.title}
      </h1>

      {/* Totals Strip */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm">
          <div className="text-xs font-semibold text-stone-500 uppercase">{t.brokerage.billed}</div>
          <div className="text-xl md:text-2xl font-bold text-stone-900 mt-1">
            {formatINR(totals.billed, 0)}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm">
          <div className="text-xs font-semibold text-stone-500 uppercase">{t.brokerage.received}</div>
          <div className="text-xl md:text-2xl font-bold text-emerald-700 mt-1">
            {formatINR(totals.received, 0)}
          </div>
        </div>
        <div className="bg-amber-50 rounded-2xl border border-amber-300 p-4 shadow-sm">
          <div className="text-xs font-semibold text-amber-800 uppercase">{t.brokerage.pending}</div>
          <div className="text-xl md:text-2xl font-bold text-amber-900 mt-1">
            {formatINR(totals.pending, 0)}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-stone-200 p-3.5 shadow-sm grid sm:grid-cols-3 gap-3">
        <select
          value={firmId}
          onChange={(e) => setFirmId(e.target.value)}
          className="min-h-[44px] px-3.5 py-2 border border-stone-300 rounded-xl bg-white"
        >
          <option value="">{t.common.allFirms}</option>
          {firms.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>

        <select
          value={partyId}
          onChange={(e) => setPartyId(e.target.value)}
          className="min-h-[44px] px-3.5 py-2 border border-stone-300 rounded-xl bg-white"
        >
          <option value="">All Payer Parties</option>
          {parties.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.city})
            </option>
          ))}
        </select>

        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="min-h-[44px] px-3.5 py-2 border border-stone-300 rounded-xl bg-white"
        >
          <option value="">All Statuses</option>
          <option value="PENDING">{t.brokerage.statusLabels.PENDING}</option>
          <option value="PARTIAL">{t.brokerage.statusLabels.PARTIAL}</option>
          <option value="PAID">{t.brokerage.statusLabels.PAID}</option>
        </select>
      </div>

      {/* Entries */}
      {loading ? (
        <div className="py-12 text-center text-stone-500">{t.common.loading}</div>
      ) : entries.length === 0 ? (
        <div className="bg-white rounded-2xl border border-stone-200 p-10 text-center text-stone-500">
          {t.common.noData}
        </div>
      ) : (
        <div className="space-y-3">
          {entries.map((entry) => (
            <div
              key={entry.id}
              className="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/deals/${entry.deal.id}`}
                      className="font-bold text-emerald-800 hover:underline"
                    >
                      {entry.deal.contractNo}
                    </Link>
                    <span className="text-xs text-stone-500">
                      {formatDateDDMMYYYY(entry.deal.date)} • {entry.deal.firm.name}
                    </span>
                    <span
                      className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                        entry.entryStatus === "PAID"
                          ? "bg-emerald-100 text-emerald-800"
                          : entry.entryStatus === "PARTIAL"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-rose-100 text-rose-800"
                      }`}
                    >
                      {t.brokerage.statusLabels[entry.entryStatus]}
                    </span>
                  </div>
                  <div className="text-base font-bold text-stone-900 mt-1">
                    {entry.payerParty.name}{" "}
                    <span className="text-xs font-normal text-stone-500">
                      ({entry.payerRole} • {entry.payerParty.city})
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  <div className="text-sm">
                    <span className="text-stone-500">{t.brokerage.billed}:</span>{" "}
                    <strong>{formatINR(entry.amountDue, 0)}</strong>
                  </div>
                  <div className="text-sm">
                    <span className="text-stone-500">{t.brokerage.received}:</span>{" "}
                    <strong className="text-emerald-700">{formatINR(entry.received, 0)}</strong>
                  </div>
                  <div className="text-sm">
                    <span className="text-stone-500">{t.brokerage.pending}:</span>{" "}
                    <strong className="text-amber-700">{formatINR(entry.pending, 0)}</strong>
                  </div>
                  {entry.pending > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingPaymentId(null);
                        setPayModal(entry);
                        setPayAmount(String(entry.pending));
                        setPayDate(toDateInputValue(new Date()));
                        setPayRef("");
                        setPayNotes("");
                      }}
                      className="min-h-[40px] px-4 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-sm font-bold"
                    >
                      + {t.brokerage.recordPayment}
                    </button>
                  )}
                </div>
              </div>

              {entry.payments.length > 0 && (
                <div className="bg-stone-50 rounded-xl p-2.5 text-xs space-y-1 border border-stone-100">
                  {entry.payments.map((p) => (
                    <div key={p.id} className="flex items-center justify-between">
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
                            setPayModal(entry);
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
                          title="Delete payment"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {payModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleRecordPayment}
            className="bg-white rounded-2xl w-full max-w-md p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold">
                  {editingPaymentId ? `${t.common.edit} Payment` : t.brokerage.recordPayment}
                </h3>
                <div className="text-xs text-stone-500">
                  {payModal.payerParty.name} • {payModal.deal.contractNo}
                </div>
              </div>
              <button type="button" onClick={() => setPayModal(null)}>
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
                onClick={() => setPayModal(null)}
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

export default function BrokeragePage() {
  return (
    <AppShell>
      <BrokerageLedgerInner />
    </AppShell>
  );
}

