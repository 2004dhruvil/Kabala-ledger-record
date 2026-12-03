"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Download, Edit, FileDown, FilePlus2, RotateCcw, Search, Share2, SlidersHorizontal, Trash2, X } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";
import { formatDateDDMMYYYY, formatIndianNumber, formatINR } from "@/lib/format";
import { shareDealOnWhatsApp } from "@/lib/share-deal";

interface DealRow {
  id: string;
  contractNo: string;
  date: string;
  bags: number;
  bhartiKg: number;
  totalQuintals: number;
  sellerRate: number;
  rateUnit: string;
  dealValue: number;
  conditionText?: string | null;
  status: string;
  firm: { id: string; name: string };
  seller: { id: string; name: string; city: string };
  buyer: { id: string; name: string; city: string };
  item: { id: string; nameEn: string; nameGu?: string | null };
  attachments: Array<{ id: string }>;
  brokerageSummary: {
    billed: number;
    received: number;
    pending: number;
    status: "NONE" | "PENDING" | "PARTIAL" | "PAID";
  };
}

function DealsListInner() {
  const { user, firms, t, lang } = useApp();
  const [deals, setDeals] = useState<DealRow[]>([]);
  const [parties, setParties] = useState<Array<{ id: string; name: string; city: string }>>([]);
  const [items, setItems] = useState<Array<{ id: string; nameEn: string; nameGu?: string | null }>>([]);
  const [loading, setLoading] = useState(true);
  const [showFilters, setShowFilters] = useState(false);

  const [q, setQ] = useState("");
  const [firmId, setFirmId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sellerId, setSellerId] = useState("");
  const [buyerId, setBuyerId] = useState("");
  const [itemId, setItemId] = useState("");
  const [status, setStatus] = useState("");
  const [brokerageStatus, setBrokerageStatus] = useState("");
  const [showDeleted, setShowDeleted] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch("/api/parties").then((r) => r.json()),
      fetch("/api/items").then((r) => r.json()),
    ]).then(([pRes, iRes]) => {
      setParties(pRes.parties || []);
      setItems(iRes.items || []);
    });
  }, []);

  const buildQueryString = useCallback(() => {
    const sp = new URLSearchParams();
    if (q.trim()) sp.set("q", q.trim());
    if (firmId) sp.set("firmId", firmId);
    if (from) sp.set("from", from);
    if (to) sp.set("to", to);
    if (sellerId) sp.set("sellerId", sellerId);
    if (buyerId) sp.set("buyerId", buyerId);
    if (itemId) sp.set("itemId", itemId);
    if (status) sp.set("status", status);
    if (brokerageStatus) sp.set("brokerageStatus", brokerageStatus);
    if (showDeleted && user?.role === "OWNER") sp.set("deleted", "1");
    return sp.toString();
  }, [q, firmId, from, to, sellerId, buyerId, itemId, status, brokerageStatus, showDeleted, user?.role]);

  const loadDeals = useCallback(async () => {
    setLoading(true);
    try {
      const qs = buildQueryString();
      const res = await fetch(`/api/deals${qs ? `?${qs}` : ""}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setDeals(data.deals || []);
      }
    } finally {
      setLoading(false);
    }
  }, [buildQueryString]);

  useEffect(() => {
    if (!q.trim()) {
      void loadDeals();
      return;
    }
    const timer = setTimeout(() => {
      void loadDeals();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadDeals, q]);

  const totals = useMemo(() => {
    return deals.reduce(
      (acc, d) => {
        acc.bags += d.bags;
        acc.quintals += d.totalQuintals;
        acc.value += d.dealValue;
        acc.billed += d.brokerageSummary.billed;
        acc.pending += d.brokerageSummary.pending;
        return acc;
      },
      { bags: 0, quintals: 0, value: 0, billed: 0, pending: 0 }
    );
  }, [deals]);

  const resetFilters = () => {
    setQ("");
    setFirmId("");
    setFrom("");
    setTo("");
    setSellerId("");
    setBuyerId("");
    setItemId("");
    setStatus("");
    setBrokerageStatus("");
    setShowDeleted(false);
  };

  const handleDeleteDeal = async (id: string) => {
    if (!confirm(t.common.confirmDelete)) return;
    const res = await fetch(`/api/deals/${id}`, { method: "DELETE" });
    if (res.ok) void loadDeals();
  };

  const handleRestoreDeal = async (id: string) => {
    const res = await fetch(`/api/deals/${id}/restore`, { method: "POST" });
    if (res.ok) void loadDeals();
  };

  const exportUrl = (format: "excel" | "csv") => {
    const qs = buildQueryString();
    return `/api/deals/export?format=${format}${qs ? `&${qs}` : ""}`;
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h1 className="text-2xl font-bold text-stone-900">{t.nav.deals}</h1>
        <div className="flex flex-wrap gap-2">
          <a
            href={exportUrl("excel")}
            className="min-h-[42px] px-3.5 py-2 bg-white border border-stone-300 rounded-xl text-sm font-semibold hover:bg-stone-50 flex items-center gap-1.5"
          >
            <Download className="w-4 h-4 text-emerald-700" />
            <span>{t.common.exportExcel}</span>
          </a>
          <a
            href={exportUrl("csv")}
            className="min-h-[42px] px-3.5 py-2 bg-white border border-stone-300 rounded-xl text-sm font-semibold hover:bg-stone-50 flex items-center gap-1.5"
          >
            <Download className="w-4 h-4 text-stone-600" />
            <span>{t.common.exportCsv}</span>
          </a>
          <Link
            href="/deals/new"
            className="min-h-[42px] px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-sm font-bold flex items-center gap-1.5 shadow"
          >
            <FilePlus2 className="w-4 h-4" />
            <span>{t.nav.newDeal}</span>
          </Link>
        </div>
      </div>

      {/* Search + Quick Firm + Filter Toggle */}
      <div className="bg-white rounded-2xl border border-stone-200 p-3.5 shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-5 h-5 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search contract no., seller, buyer, city, item..."
              className="w-full min-h-[46px] pl-10 pr-4 py-2 border border-stone-300 rounded-xl text-base"
            />
          </div>
          <select
            value={firmId}
            onChange={(e) => setFirmId(e.target.value)}
            className="min-h-[46px] px-3.5 py-2 border border-stone-300 rounded-xl text-base bg-white font-medium"
          >
            <option value="">{t.common.allFirms}</option>
            {firms.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            className="min-h-[46px] px-4 py-2 border border-stone-300 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 bg-stone-50 hover:bg-stone-100"
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>{t.common.filter}</span>
          </button>
          {user?.role === "OWNER" && (
            <button
              type="button"
              onClick={() => setShowDeleted((v) => !v)}
              className={`min-h-[46px] px-3.5 py-2 border rounded-xl font-semibold text-sm flex items-center justify-center gap-1.5 ${
                showDeleted
                  ? "bg-rose-50 border-rose-300 text-rose-800"
                  : "bg-white border-stone-300 text-stone-700"
              }`}
            >
              <Trash2 className="w-4 h-4" />
              <span>{showDeleted ? "Viewing Trash" : "Trash"}</span>
            </button>
          )}
        </div>

        {showFilters && (
          <div className="pt-3 border-t border-stone-200 grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-stone-500 mb-1">From Date</label>
              <input
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                className="w-full min-h-[42px] px-3 border border-stone-300 rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-500 mb-1">To Date</label>
              <input
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className="w-full min-h-[42px] px-3 border border-stone-300 rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-500 mb-1">{t.deal.seller}</label>
              <select
                value={sellerId}
                onChange={(e) => setSellerId(e.target.value)}
                className="w-full min-h-[42px] px-3 border border-stone-300 rounded-xl text-sm bg-white"
              >
                <option value="">All Sellers</option>
                {parties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.city})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-500 mb-1">{t.deal.buyer}</label>
              <select
                value={buyerId}
                onChange={(e) => setBuyerId(e.target.value)}
                className="w-full min-h-[42px] px-3 border border-stone-300 rounded-xl text-sm bg-white"
              >
                <option value="">All Buyers</option>
                {parties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.city})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-500 mb-1">{t.deal.item}</label>
              <select
                value={itemId}
                onChange={(e) => setItemId(e.target.value)}
                className="w-full min-h-[42px] px-3 border border-stone-300 rounded-xl text-sm bg-white"
              >
                <option value="">All Items</option>
                {items.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.nameEn}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-500 mb-1">{t.common.status}</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full min-h-[42px] px-3 border border-stone-300 rounded-xl text-sm bg-white"
              >
                <option value="">All Statuses</option>
                {(["OPEN", "DELIVERED", "SETTLED", "CANCELLED", "REJECTED"] as const).map((s) => (
                  <option key={s} value={s}>
                    {t.deal.statuses[s]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-500 mb-1">
                Brokerage Status
              </label>
              <select
                value={brokerageStatus}
                onChange={(e) => setBrokerageStatus(e.target.value)}
                className="w-full min-h-[42px] px-3 border border-stone-300 rounded-xl text-sm bg-white"
              >
                <option value="">All</option>
                <option value="PENDING">Pending</option>
                <option value="PARTIAL">Partial</option>
                <option value="PAID">Paid</option>
              </select>
            </div>
            <div className="flex items-end">
              <button
                type="button"
                onClick={resetFilters}
                className="w-full min-h-[42px] px-3 border border-stone-300 rounded-xl text-sm font-semibold text-stone-700 hover:bg-stone-100 flex items-center justify-center gap-1"
              >
                <X className="w-4 h-4" />
                <span>{t.common.reset}</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Totals Summary Strip */}
      <div className="bg-emerald-900 text-white rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-4 text-sm">
        <div>
          <span className="text-emerald-200">Deals:</span>{" "}
          <strong className="text-base">{deals.length}</strong>
        </div>
        <div>
          <span className="text-emerald-200">{t.deal.bags}:</span>{" "}
          <strong className="text-base">{formatIndianNumber(totals.bags, 0)}</strong>
        </div>
        <div>
          <span className="text-emerald-200">{t.dashboard.quintals}:</span>{" "}
          <strong className="text-base">{formatIndianNumber(totals.quintals, 2)}</strong>
        </div>
        <div>
          <span className="text-emerald-200">{t.deal.dealValue}:</span>{" "}
          <strong className="text-base text-amber-300">{formatINR(totals.value, 0)}</strong>
        </div>
        <div>
          <span className="text-emerald-200">{t.brokerage.pending}:</span>{" "}
          <strong className="text-base text-amber-300">{formatINR(totals.pending, 0)}</strong>
        </div>
      </div>

      {/* Deals List (Cards on Mobile, Table on Desktop) */}
      {loading ? (
        <div className="py-12 text-center text-stone-500">{t.common.loading}</div>
      ) : deals.length === 0 ? (
        <div className="bg-white rounded-2xl border border-stone-200 p-10 text-center text-stone-500">
          {t.common.noData}
        </div>
      ) : (
        <>
          <div className="md:hidden space-y-3">
            {deals.map((d) => (
              <div
                key={d.id}
                className="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm space-y-2.5"
              >
                <Link href={`/deals/${d.id}`} className="block space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-emerald-800">{d.contractNo}</span>
                    <span className="text-xs text-stone-500">{formatDateDDMMYYYY(d.date)}</span>
                  </div>
                  <div className="text-xs font-semibold text-stone-500">{d.firm.name}</div>
                  <div className="text-sm">
                    <div>
                      <span className="text-stone-400">S:</span>{" "}
                      <span className="font-semibold">{d.seller.name}</span>{" "}
                      <span className="text-stone-500 text-xs">({d.seller.city})</span>
                    </div>
                    <div>
                      <span className="text-stone-400">B:</span>{" "}
                      <span className="font-semibold">{d.buyer.name}</span>{" "}
                      <span className="text-stone-500 text-xs">({d.buyer.city})</span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-stone-100 text-sm">
                    <span>
                      {lang === "gu" && d.item.nameGu ? d.item.nameGu : d.item.nameEn} •{" "}
                      <strong>{d.bags}</strong> bags
                    </span>
                    <span className="font-bold text-stone-900">{formatINR(d.dealValue, 0)}</span>
                  </div>
                </Link>

                {!showDeleted ? (
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-stone-100">
                    <a
                      href={`/api/deals/${d.id}/pdf`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 min-h-[38px] px-3 py-1.5 bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <FileDown className="w-3.5 h-3.5" />
                      <span>PDF</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => void shareDealOnWhatsApp(d, lang)}
                      className="flex-1 min-h-[38px] px-3 py-1.5 bg-green-600 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>WhatsApp</span>
                    </button>
                    <Link
                      href={`/deals/${d.id}/edit`}
                      className="min-h-[38px] px-3 py-1.5 bg-amber-100 text-amber-950 rounded-xl text-xs font-bold flex items-center justify-center"
                    >
                      <Edit className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleRestoreDeal(d.id)}
                    className="w-full min-h-[38px] px-3 py-1.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold flex items-center justify-center gap-1"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> {t.common.restore}
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="hidden md:block bg-white rounded-2xl border border-stone-200 shadow-sm overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-stone-50 border-b border-stone-200 text-left text-stone-600">
                  <th className="py-3 px-4">{t.deal.contractNo}</th>
                  <th className="py-3 px-3">{t.common.date}</th>
                  <th className="py-3 px-3">{t.deal.firm}</th>
                  <th className="py-3 px-3">{t.deal.seller}</th>
                  <th className="py-3 px-3">{t.deal.buyer}</th>
                  <th className="py-3 px-3">{t.deal.item}</th>
                  <th className="py-3 px-3 text-right">Qty</th>
                  <th className="py-3 px-3 text-right">Value</th>
                  <th className="py-3 px-3 text-right">Brokerage</th>
                  <th className="py-3 px-3 text-right">{t.common.status}</th>
                  <th className="py-3 px-4 text-right">{t.common.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {deals.map((d) => (
                  <tr key={d.id} className="hover:bg-emerald-50/40">
                    <td className="py-3 px-4 font-bold text-emerald-800 whitespace-nowrap">
                      <Link href={`/deals/${d.id}`} className="hover:underline">
                        {d.contractNo}
                      </Link>
                      {d.attachments.length > 0 && (
                        <span className="ml-1.5 text-[10px] px-1.5 py-0.5 bg-stone-100 rounded text-stone-600">
                          📷 {d.attachments.length}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">{formatDateDDMMYYYY(d.date)}</td>
                    <td className="py-3 px-3 text-xs font-medium text-stone-600">{d.firm.name}</td>
                    <td className="py-3 px-3">
                      <div className="font-medium text-stone-900">{d.seller.name}</div>
                      <div className="text-xs text-stone-500">{d.seller.city}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-medium text-stone-900">{d.buyer.name}</div>
                      <div className="text-xs text-stone-500">{d.buyer.city}</div>
                    </td>
                    <td className="py-3 px-3">
                      {lang === "gu" && d.item.nameGu ? d.item.nameGu : d.item.nameEn}
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <div>{formatIndianNumber(d.bags, 0)} bags</div>
                      <div className="text-xs text-stone-500">
                        {formatIndianNumber(d.totalQuintals, 2)} qtl
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-semibold whitespace-nowrap">
                      {formatINR(d.dealValue, 0)}
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <div className="font-semibold">{formatINR(d.brokerageSummary.billed, 0)}</div>
                      {d.brokerageSummary.pending > 0 && (
                        <div className="text-xs text-amber-700 font-semibold">
                          Due: {formatINR(d.brokerageSummary.pending, 0)}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <span className="inline-block px-2.5 py-1 rounded-full text-xs font-semibold bg-stone-100 text-stone-700">
                        {t.deal.statuses[d.status as keyof typeof t.deal.statuses] ?? d.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {showDeleted ? (
                        <button
                          type="button"
                          onClick={() => void handleRestoreDeal(d.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold"
                        >
                          <RotateCcw className="w-3.5 h-3.5" /> {t.common.restore}
                        </button>
                      ) : (
                        <div className="inline-flex items-center gap-1">
                          <a
                            href={`/api/deals/${d.id}/pdf`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-50"
                            title={t.deal.contractPdf}
                          >
                            <FileDown className="w-4 h-4" />
                          </a>
                          <button
                            type="button"
                            onClick={() => void shareDealOnWhatsApp(d, lang)}
                            className="p-1.5 rounded-lg text-green-600 hover:bg-green-50"
                            title={t.common.shareWhatsApp}
                          >
                            <Share2 className="w-4 h-4" />
                          </button>
                          <Link
                            href={`/deals/${d.id}/edit`}
                            className="p-1.5 rounded-lg text-stone-500 hover:bg-amber-50 hover:text-amber-800"
                            title={t.common.edit}
                          >
                            <Edit className="w-4 h-4" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => void handleDeleteDeal(d.id)}
                            className="p-1.5 rounded-lg text-stone-400 hover:bg-rose-50 hover:text-rose-600"
                            title={t.common.delete}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

export default function DealsListPage() {
  return (
    <AppShell>
      <DealsListInner />
    </AppShell>
  );
}

