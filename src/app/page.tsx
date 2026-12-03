"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, FileDown, FilePlus2, IndianRupee, Package, TrendingUp } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";
import { formatDateDDMMYYYY, formatIndianNumber, formatINR } from "@/lib/format";

interface DashboardData {
  todayCount: number;
  todayQuintals: number;
  monthStats: {
    dealsCount: number;
    totalBags: number;
    totalQuintals: number;
    totalValue: number;
    brokerageBilled: number;
  };
  brokerageTotals: {
    billed: number;
    received: number;
    pending: number;
  };
  topBuyers: Array<{ id: string; name: string; city: string; deals: number; quintals: number; value: number }>;
  topSellers: Array<{ id: string; name: string; city: string; deals: number; quintals: number; value: number }>;
  recentDeals: Array<{
    id: string;
    contractNo: string;
    date: string;
    bags: number;
    totalQuintals: number;
    dealValue: number;
    status: string;
    firm: { name: string };
    seller: { name: string; city: string };
    buyer: { name: string; city: string };
    item: { nameEn: string; nameGu?: string | null };
    brokerageSummary: { billed: number; pending: number; status: string };
  }>;
}

function DashboardContent() {
  const { firms, t, lang } = useApp();
  const [selectedFirmId, setSelectedFirmId] = useState("");
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const qs = selectedFirmId ? `?firmId=${encodeURIComponent(selectedFirmId)}` : "";
    fetch(`/api/dashboard${qs}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((res) => {
        if (active) setData(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedFirmId]);

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-stone-900">{t.dashboard.title}</h1>
          <p className="text-sm text-stone-500">{t.appSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedFirmId}
            onChange={(e) => setSelectedFirmId(e.target.value)}
            className="min-h-[46px] px-4 py-2 bg-white border border-stone-300 rounded-xl text-base font-medium shadow-sm"
          >
            <option value="">{t.common.allFirms}</option>
            {firms.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>

          <Link
            href="/deals/new"
            className="min-h-[46px] px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-bold text-base flex items-center gap-2 shadow"
          >
            <FilePlus2 className="w-5 h-5" />
            <span>{t.dashboard.quickEntry}</span>
          </Link>
        </div>
      </div>

      {loading || !data ? (
        <div className="py-16 text-center text-stone-500 text-lg">{t.common.loading}</div>
      ) : (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 md:gap-4">
            <div className="bg-white rounded-2xl p-4 border border-stone-200 shadow-sm">
              <div className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                {t.dashboard.todayDeals}
              </div>
              <div className="text-3xl font-bold text-emerald-800 mt-1">{data.todayCount}</div>
              <div className="text-xs text-stone-500 mt-1">
                {formatIndianNumber(data.todayQuintals, 1)} {t.dashboard.quintals}
              </div>
            </div>

            <div className="bg-white rounded-2xl p-4 border border-stone-200 shadow-sm">
              <div className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                {t.dashboard.monthQuantity}
              </div>
              <div className="text-2xl md:text-3xl font-bold text-stone-900 mt-1">
                {formatIndianNumber(data.monthStats.totalQuintals, 1)}
              </div>
              <div className="text-xs text-stone-500 mt-1">
                {t.dashboard.quintals} ({formatIndianNumber(data.monthStats.totalBags, 0)}{" "}
                {t.dashboard.bags})
              </div>
            </div>

            <div className="bg-white rounded-2xl p-4 border border-stone-200 shadow-sm">
              <div className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                {t.dashboard.monthValue}
              </div>
              <div className="text-xl md:text-2xl font-bold text-stone-900 mt-1">
                {formatINR(data.monthStats.totalValue, 0)}
              </div>
              <div className="text-xs text-stone-500 mt-1">
                {data.monthStats.dealsCount} {t.dashboard.dealsCount}
              </div>
            </div>

            <div className="bg-white rounded-2xl p-4 border border-stone-200 shadow-sm">
              <div className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                {t.dashboard.monthBrokerage}
              </div>
              <div className="text-xl md:text-2xl font-bold text-emerald-700 mt-1">
                {formatINR(data.monthStats.brokerageBilled, 0)}
              </div>
              <div className="text-xs text-stone-500 mt-1">Billed this month</div>
            </div>

            <Link
              href="/brokerage?status=PENDING"
              className="col-span-2 lg:col-span-1 bg-amber-50 rounded-2xl p-4 border border-amber-300 shadow-sm hover:bg-amber-100 transition"
            >
              <div className="text-xs font-semibold uppercase tracking-wide text-amber-800 flex items-center gap-1">
                <IndianRupee className="w-3.5 h-3.5" />
                {t.dashboard.pendingBrokerage}
              </div>
              <div className="text-2xl font-bold text-amber-900 mt-1">
                {formatINR(data.brokerageTotals.pending, 0)}
              </div>
              <div className="text-xs text-amber-700 mt-1">
                {t.brokerage.received}: {formatINR(data.brokerageTotals.received, 0)}
              </div>
            </Link>
          </div>

          {/* Top Sellers & Top Buyers */}
          <div className="grid md:grid-cols-2 gap-4">
            <div className="bg-white rounded-2xl border border-stone-200 p-4 md:p-5 shadow-sm">
              <h2 className="text-lg font-bold text-stone-800 mb-3 flex items-center gap-2">
                <Package className="w-5 h-5 text-emerald-700" />
                {t.dashboard.topSellers}
              </h2>
              {data.topSellers.length === 0 ? (
                <div className="text-sm text-stone-400 py-4">{t.common.noData}</div>
              ) : (
                <div className="divide-y divide-stone-100">
                  {data.topSellers.map((s) => (
                    <div key={s.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold text-stone-900">{s.name}</div>
                        <div className="text-xs text-stone-500">
                          {s.city} • {s.deals} {t.dashboard.dealsCount} •{" "}
                          {formatIndianNumber(s.quintals, 1)} qtl
                        </div>
                      </div>
                      <div className="font-bold text-stone-800">{formatINR(s.value, 0)}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-stone-200 p-4 md:p-5 shadow-sm">
              <h2 className="text-lg font-bold text-stone-800 mb-3 flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-amber-600" />
                {t.dashboard.topBuyers}
              </h2>
              {data.topBuyers.length === 0 ? (
                <div className="text-sm text-stone-400 py-4">{t.common.noData}</div>
              ) : (
                <div className="divide-y divide-stone-100">
                  {data.topBuyers.map((b) => (
                    <div key={b.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold text-stone-900">{b.name}</div>
                        <div className="text-xs text-stone-500">
                          {b.city} • {b.deals} {t.dashboard.dealsCount} •{" "}
                          {formatIndianNumber(b.quintals, 1)} qtl
                        </div>
                      </div>
                      <div className="font-bold text-stone-800">{formatINR(b.value, 0)}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Recent Deals */}
          <div className="bg-white rounded-2xl border border-stone-200 p-4 md:p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-lg font-bold text-stone-800">{t.dashboard.recentDeals}</h2>
              <Link
                href="/deals"
                className="text-sm font-semibold text-emerald-700 hover:text-emerald-800 flex items-center gap-1"
              >
                <span>{t.nav.deals}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            {data.recentDeals.length === 0 ? (
              <div className="text-sm text-stone-400 py-6 text-center">{t.common.noData}</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-stone-200 text-left text-stone-500">
                      <th className="py-2 pr-3">{t.deal.contractNo}</th>
                      <th className="py-2 pr-3">{t.common.date}</th>
                      <th className="py-2 pr-3">{t.deal.seller}</th>
                      <th className="py-2 pr-3">{t.deal.buyer}</th>
                      <th className="py-2 pr-3">{t.deal.item}</th>
                      <th className="py-2 pr-3 text-right">{t.deal.bags}</th>
                      <th className="py-2 pr-3 text-right">{t.deal.dealValue}</th>
                      <th className="py-2 pr-3 text-right">{t.common.status}</th>
                      <th className="py-2 text-right">PDF</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {data.recentDeals.map((d) => (
                      <tr key={d.id} className="hover:bg-stone-50">
                        <td className="py-2.5 pr-3 font-bold text-emerald-800">
                          <Link href={`/deals/${d.id}`} className="hover:underline">
                            {d.contractNo}
                          </Link>
                        </td>
                        <td className="py-2.5 pr-3 whitespace-nowrap">
                          {formatDateDDMMYYYY(d.date)}
                        </td>
                        <td className="py-2.5 pr-3">
                          <div className="font-medium text-stone-900">{d.seller.name}</div>
                          <div className="text-xs text-stone-500">{d.seller.city}</div>
                        </td>
                        <td className="py-2.5 pr-3">
                          <div className="font-medium text-stone-900">{d.buyer.name}</div>
                          <div className="text-xs text-stone-500">{d.buyer.city}</div>
                        </td>
                        <td className="py-2.5 pr-3">
                          {lang === "gu" && d.item.nameGu ? d.item.nameGu : d.item.nameEn}
                        </td>
                        <td className="py-2.5 pr-3 text-right whitespace-nowrap">
                          {formatIndianNumber(d.bags, 0)} ({formatIndianNumber(d.totalQuintals, 1)} q)
                        </td>
                        <td className="py-2.5 pr-3 text-right font-semibold whitespace-nowrap">
                          {formatINR(d.dealValue, 0)}
                        </td>
                        <td className="py-2.5 pr-3 text-right">
                          <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold bg-stone-100 text-stone-700">
                            {t.deal.statuses[d.status as keyof typeof t.deal.statuses] ?? d.status}
                          </span>
                        </td>
                        <td className="py-2.5 text-right">
                          <a
                            href={`/api/deals/${d.id}/pdf`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold"
                          >
                            <FileDown className="w-3.5 h-3.5" /> PDF
                          </a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export default function HomePage() {
  return (
    <AppShell>
      <DashboardContent />
    </AppShell>
  );
}

