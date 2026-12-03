"use client";

import React, { useCallback, useEffect, useState } from "react";
import { BarChart3, Download, FileDown, Printer } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";

type ReportTab =
  | "daily"
  | "monthly"
  | "yearly"
  | "party"
  | "item"
  | "firm"
  | "brokerage"
  | "yearEnd";

interface ReportPayload {
  title: string;
  subtitle: string;
  columns: string[];
  rows: Array<Array<string | number>>;
  totalsRow?: Array<string | number>;
  availableFys: string[];
}

function ReportsInner() {
  const { firms, t } = useApp();
  const [tab, setTab] = useState<ReportTab>("yearEnd");
  const [firmId, setFirmId] = useState("");
  const [partyId, setPartyId] = useState("");
  const [fy, setFy] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [parties, setParties] = useState<Array<{ id: string; name: string; city: string }>>([]);
  const [report, setReport] = useState<ReportPayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/parties")
      .then((r) => r.json())
      .then((d) => setParties(d.parties || []));
  }, []);

  const buildQuery = useCallback(() => {
    const sp = new URLSearchParams();
    sp.set("type", tab);
    if (firmId) sp.set("firmId", firmId);
    if (partyId) sp.set("partyId", partyId);
    if (fy) sp.set("fy", fy);
    if (from) sp.set("from", from);
    if (to) sp.set("to", to);
    return sp.toString();
  }, [tab, firmId, partyId, fy, from, to]);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/reports?${buildQuery()}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setReport(data.report);
        if (!fy && data.report?.availableFys?.length) {
          setFy(data.report.availableFys[0]);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [buildQuery, fy]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const tabs: Array<{ id: ReportTab; label: string }> = [
    { id: "daily", label: t.reports.tabs.daily },
    { id: "monthly", label: t.reports.tabs.monthly },
    { id: "yearly", label: t.reports.tabs.yearly },
    { id: "party", label: t.reports.tabs.party },
    { id: "item", label: t.reports.tabs.item },
    { id: "firm", label: t.reports.tabs.firm },
    { id: "brokerage", label: t.reports.tabs.brokerage },
    { id: "yearEnd", label: t.reports.tabs.yearEnd },
  ];

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h1 className="text-2xl font-bold text-stone-900 flex items-center gap-2">
          <BarChart3 className="w-6 h-6 text-emerald-700" />
          {t.reports.title}
        </h1>
        <div className="flex flex-wrap gap-2">
          <a
            href={`/api/reports/export?format=excel&${buildQuery()}`}
            className="min-h-[42px] px-4 py-2 bg-white border border-stone-300 rounded-xl text-sm font-semibold hover:bg-stone-50 flex items-center gap-1.5"
          >
            <Download className="w-4 h-4 text-emerald-700" />
            <span>{t.common.exportExcel}</span>
          </a>
          <a
            href={`/api/reports/export?format=pdf&${buildQuery()}`}
            className="min-h-[42px] px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-sm font-bold flex items-center gap-1.5"
          >
            <FileDown className="w-4 h-4" />
            <span>{t.common.exportPdf}</span>
          </a>
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[42px] px-4 py-2 bg-white border border-stone-300 rounded-xl text-sm font-semibold flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4" />
            <span>{t.common.print}</span>
          </button>
        </div>
      </div>

      {/* Report Tabs */}
      <div className="no-print flex flex-wrap gap-2">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-3.5 py-2 rounded-xl text-sm font-semibold border transition ${
              tab === item.id
                ? "bg-emerald-700 text-white border-emerald-700 shadow-sm"
                : "bg-white text-stone-700 border-stone-300 hover:bg-stone-50"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Report Filters */}
      <div className="no-print bg-white rounded-2xl border border-stone-200 p-3.5 shadow-sm grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div>
          <label className="block text-xs font-semibold text-stone-500 mb-1">{t.deal.firm}</label>
          <select
            value={firmId}
            onChange={(e) => setFirmId(e.target.value)}
            className="w-full min-h-[42px] px-3 border border-stone-300 rounded-xl text-sm bg-white"
          >
            <option value="">{t.common.allFirms}</option>
            {firms.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-stone-500 mb-1">
            {t.reports.financialYear}
          </label>
          <select
            value={fy}
            onChange={(e) => setFy(e.target.value)}
            className="w-full min-h-[42px] px-3 border border-stone-300 rounded-xl text-sm bg-white"
          >
            {(report?.availableFys || ["2026-27"]).map((f) => (
              <option key={f} value={f}>
                FY {f}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-stone-500 mb-1">Party</label>
          <select
            value={partyId}
            onChange={(e) => setPartyId(e.target.value)}
            className="w-full min-h-[42px] px-3 border border-stone-300 rounded-xl text-sm bg-white"
          >
            <option value="">All Parties</option>
            {parties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.city})
              </option>
            ))}
          </select>
        </div>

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
      </div>

      {/* Report Table */}
      <div className="bg-white rounded-2xl border border-stone-200 p-4 md:p-5 shadow-sm">
        {loading || !report ? (
          <div className="py-12 text-center text-stone-500">{t.common.loading}</div>
        ) : (
          <>
            <div className="mb-4">
              <h2 className="text-xl font-bold text-emerald-900">{report.title}</h2>
              <div className="text-xs text-stone-500">{report.subtitle}</div>
            </div>

            {report.rows.length === 0 ? (
              <div className="py-10 text-center text-stone-400">{t.common.noData}</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="bg-emerald-900 text-white">
                      {report.columns.map((c, idx) => (
                        <th key={idx} className="py-2.5 px-3 text-left font-semibold">
                          {c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {report.rows.map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-stone-50">
                        {row.map((cell, cIdx) => (
                          <td key={cIdx} className="py-2.5 px-3 whitespace-nowrap">
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                    {report.totalsRow && (
                      <tr className="bg-emerald-50 font-bold border-t-2 border-emerald-700">
                        {report.totalsRow.map((cell, cIdx) => (
                          <td key={cIdx} className="py-3 px-3 whitespace-nowrap">
                            {cell}
                          </td>
                        ))}
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default function ReportsPage() {
  return (
    <AppShell>
      <ReportsInner />
    </AppShell>
  );
}

