"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, Copy, Save, ScanLine, Sparkles, Upload, X } from "lucide-react";
import { useApp } from "./AppContext";
import { SearchableSelect } from "./SearchableSelect";
import {
  BrokerageBasis,
  BrokeragePayer,
  calculateBrokerageAmount,
  calculateDealValue,
  calculateQuantity,
  DealStatus,
  RateUnit,
} from "@/lib/calculations";
import { formatIndianNumber, formatINR, toDateInputValue } from "@/lib/format";

interface PartyRecord {
  id: string;
  name: string;
  city: string;
  partyTypeHint: string;
}

interface ItemRecord {
  id: string;
  nameEn: string;
  nameGu?: string | null;
  nameHi?: string | null;
  defaultRateUnit: RateUnit;
  defaultBhartiKg?: number | null;
}

interface TemplateRecord {
  id: string;
  title: string;
  bodyText: string;
}

interface SettingsRecord {
  defaultRateUnit: RateUnit;
  defaultBrokerageBasis: BrokerageBasis;
  defaultBrokerageRate: number;
  defaultBrokeragePayer: BrokeragePayer;
  roundBrokerage: boolean;
}

export interface InitialDealData {
  id: string;
  firmId: string;
  contractNo: string;
  paperContractNo?: string | null;
  date: string;
  sellerId: string;
  buyerId: string;
  itemId: string;
  bags: number;
  bhartiKg: number;
  rateUnit: RateUnit;
  sellerRate: number;
  buyerRate: number | null;
  conditionText: string | null;
  noteSentDate: string | null;
  sentToSeller: boolean;
  sentToBuyer: boolean;
  status: DealStatus;
  remarks: string | null;
  brokerageEntries: Array<{
    payerRole: "SELLER" | "BUYER";
    basis: BrokerageBasis;
    rateValue: number;
  }>;
}

export function DealForm({ initialDeal }: { initialDeal?: InitialDealData }) {
  const { firms, t, lang } = useApp();
  const router = useRouter();
  const isEdit = Boolean(initialDeal);

  const [parties, setParties] = useState<PartyRecord[]>([]);
  const [items, setItems] = useState<ItemRecord[]>([]);
  const [templates, setTemplates] = useState<TemplateRecord[]>([]);
  const [settings, setSettings] = useState<SettingsRecord | null>(null);
  const [loadingMaster, setLoadingMaster] = useState(true);

  const [firmId, setFirmId] = useState(initialDeal?.firmId || "");
  const [paperContractNo, setPaperContractNo] = useState(initialDeal?.paperContractNo || "");
  const [date, setDate] = useState(
    initialDeal ? toDateInputValue(initialDeal.date) : toDateInputValue(new Date())
  );
  const [sellerId, setSellerId] = useState(initialDeal?.sellerId || "");
  const [buyerId, setBuyerId] = useState(initialDeal?.buyerId || "");
  const [itemId, setItemId] = useState(initialDeal?.itemId || "");
  const [bags, setBags] = useState(initialDeal ? String(initialDeal.bags) : "");
  const [bhartiKg, setBhartiKg] = useState(initialDeal ? String(initialDeal.bhartiKg) : "50");
  const [rateUnit, setRateUnit] = useState<RateUnit>(initialDeal?.rateUnit || "QUINTAL");
  const [sellerRate, setSellerRate] = useState(
    initialDeal ? String(initialDeal.sellerRate) : ""
  );
  const [buyerRate, setBuyerRate] = useState(
    initialDeal?.buyerRate ? String(initialDeal.buyerRate) : ""
  );
  const [conditionText, setConditionText] = useState(initialDeal?.conditionText || "");
  const [noteSentDate, setNoteSentDate] = useState(
    initialDeal?.noteSentDate ? toDateInputValue(initialDeal.noteSentDate) : ""
  );
  const [sentToSeller, setSentToSeller] = useState(initialDeal?.sentToSeller ?? false);
  const [sentToBuyer, setSentToBuyer] = useState(initialDeal?.sentToBuyer ?? false);
  const [status, setStatus] = useState<DealStatus>(initialDeal?.status || "OPEN");
  const [remarks, setRemarks] = useState(initialDeal?.remarks || "");

  // Brokerage state
  const deriveInitialPayer = (): BrokeragePayer | "NONE" => {
    if (!initialDeal) return "SELLER";
    const roles = initialDeal.brokerageEntries.map((e) => e.payerRole);
    if (roles.includes("SELLER") && roles.includes("BUYER")) return "BOTH";
    if (roles.includes("SELLER")) return "SELLER";
    if (roles.includes("BUYER")) return "BUYER";
    return "NONE";
  };

  const [brokPayer, setBrokPayer] = useState<BrokeragePayer | "NONE">(deriveInitialPayer);
  const [brokBasis, setBrokBasis] = useState<BrokerageBasis>(
    initialDeal?.brokerageEntries[0]?.basis || "PERCENT"
  );
  const [sellerBrokRate, setSellerBrokRate] = useState(
    initialDeal?.brokerageEntries.find((e) => e.payerRole === "SELLER")?.rateValue !==
      undefined
      ? String(initialDeal.brokerageEntries.find((e) => e.payerRole === "SELLER")!.rateValue)
      : initialDeal?.brokerageEntries[0]?.rateValue !== undefined
      ? String(initialDeal.brokerageEntries[0].rateValue)
      : "1"
  );
  const [buyerBrokRate, setBuyerBrokRate] = useState(
    initialDeal?.brokerageEntries.find((e) => e.payerRole === "BUYER")?.rateValue !==
      undefined
      ? String(initialDeal.brokerageEntries.find((e) => e.payerRole === "BUYER")!.rateValue)
      : "1"
  );

  // Photo files queued for upload
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // OCR Scanner state
  const [scanning, setScanning] = useState(false);
  const [scanPreviewUrl, setScanPreviewUrl] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<{
    extracted: {
      firmName: string | null;
      paperContractNo: string | null;
      date: string | null;
      sellerName: string | null;
      sellerCity: string | null;
      buyerName: string | null;
      buyerCity: string | null;
      itemName: string | null;
      bags: number | null;
      bhartiKg: number | null;
      rate: number | null;
      rateUnit: RateUnit | null;
      conditionText: string | null;
      noteSentDate: string | null;
      remarks: string | null;
      notes: string | null;
    };
    matched: {
      firmId: string | null;
      sellerId: string | null;
      buyerId: string | null;
      itemId: string | null;
    };
  } | null>(null);

  // Inline Add New Party Modal
  const [partyModalRole, setPartyModalRole] = useState<"SELLER" | "BUYER" | null>(null);
  const [newPartyName, setNewPartyName] = useState("");
  const [newPartyCity, setNewPartyCity] = useState("");
  const [newPartyPhone, setNewPartyPhone] = useState("");
  const [newPartyGst, setNewPartyGst] = useState("");
  const [savingParty, setSavingParty] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch("/api/parties").then((r) => r.json()),
      fetch("/api/items").then((r) => r.json()),
      fetch("/api/templates").then((r) => r.json()),
      fetch("/api/settings").then((r) => r.json()),
    ])
      .then(([pRes, iRes, tRes, sRes]) => {
        setParties(pRes.parties || []);
        setItems(iRes.items || []);
        setTemplates(tRes.templates || []);
        if (sRes.settings) {
          setSettings(sRes.settings);
          if (!isEdit) {
            setRateUnit(sRes.settings.defaultRateUnit || "QUINTAL");
            setBrokBasis(sRes.settings.defaultBrokerageBasis || "PERCENT");
            setBrokPayer(sRes.settings.defaultBrokeragePayer || "SELLER");
            setSellerBrokRate(String(sRes.settings.defaultBrokerageRate ?? 1));
            setBuyerBrokRate(String(sRes.settings.defaultBrokerageRate ?? 1));
          }
        }
      })
      .finally(() => setLoadingMaster(false));
  }, [isEdit]);

  useEffect(() => {
    if (!firmId && firms.length > 0) {
      setFirmId(firms[0].id);
    }
  }, [firmId, firms]);

  const qty = useMemo(
    () => calculateQuantity(Number(bags || 0), Number(bhartiKg || 0)),
    [bags, bhartiKg]
  );

  const primaryDealValue = useMemo(
    () => calculateDealValue(qty.totalKg, Number(sellerRate || 0), rateUnit),
    [qty.totalKg, sellerRate, rateUnit]
  );

  const secondaryBuyerValue = useMemo(
    () =>
      buyerRate && Number(buyerRate) > 0
        ? calculateDealValue(qty.totalKg, Number(buyerRate), rateUnit)
        : primaryDealValue,
    [qty.totalKg, buyerRate, rateUnit, primaryDealValue]
  );

  const estimatedBrokerage = useMemo(() => {
    const roundToRupee = settings?.roundBrokerage ?? true;
    let sellerAmt = 0;
    let buyerAmt = 0;
    if (brokPayer === "SELLER" || brokPayer === "BOTH") {
      sellerAmt = calculateBrokerageAmount({
        basis: brokBasis,
        rateValue: Number(sellerBrokRate || 0),
        dealValue: primaryDealValue,
        bags: Number(bags || 0),
        totalQuintals: qty.totalQuintals,
        roundToRupee,
      });
    }
    if (brokPayer === "BUYER" || brokPayer === "BOTH") {
      const rate = brokPayer === "BUYER" ? Number(sellerBrokRate || 0) : Number(buyerBrokRate || 0);
      buyerAmt = calculateBrokerageAmount({
        basis: brokBasis,
        rateValue: rate,
        dealValue: secondaryBuyerValue,
        bags: Number(bags || 0),
        totalQuintals: qty.totalQuintals,
        roundToRupee,
      });
    }
    return { sellerAmt, buyerAmt, total: sellerAmt + buyerAmt };
  }, [
    brokPayer,
    brokBasis,
    sellerBrokRate,
    buyerBrokRate,
    primaryDealValue,
    secondaryBuyerValue,
    bags,
    qty.totalQuintals,
    settings,
  ]);

  const handleScanKabala = async (file: File | undefined) => {
    if (!file) return;
    setError("");
    setScanning(true);
    setScanResult(null);
    if (scanPreviewUrl) URL.revokeObjectURL(scanPreviewUrl);
    setScanPreviewUrl(URL.createObjectURL(file));

    try {
      const fd = new FormData();
      fd.append("image", file);
      const res = await fetch("/api/deals/scan", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not scan receipt.");
        return;
      }

      setScanResult(data);
      const ex = data.extracted;
      const m = data.matched;

      if (m.firmId) setFirmId(m.firmId);
      if (ex.paperContractNo) setPaperContractNo(ex.paperContractNo);
      if (ex.date) setDate(ex.date);
      if (m.sellerId) setSellerId(m.sellerId);
      if (m.buyerId) setBuyerId(m.buyerId);
      if (m.itemId) {
        setItemId(m.itemId);
        const foundItem = items.find((it) => it.id === m.itemId);
        if (foundItem) {
          setRateUnit(ex.rateUnit || foundItem.defaultRateUnit);
          if (!ex.bhartiKg && foundItem.defaultBhartiKg) {
            setBhartiKg(String(foundItem.defaultBhartiKg));
          }
        }
      } else if (ex.rateUnit) {
        setRateUnit(ex.rateUnit);
      }
      if (ex.bags) setBags(String(ex.bags));
      if (ex.bhartiKg) setBhartiKg(String(ex.bhartiKg));
      if (ex.rate) setSellerRate(String(ex.rate));
      if (ex.conditionText) setConditionText(ex.conditionText);
      if (ex.noteSentDate) {
        setNoteSentDate(ex.noteSentDate);
        setSentToSeller(true);
        setSentToBuyer(true);
      }
      if (ex.remarks) setRemarks(ex.remarks);

      // Automatically queue scanned receipt photo as attachment
      setPendingFiles((prev) => [...prev, file]);
    } catch {
      setError("Network error while scanning Kabala receipt.");
    } finally {
      setScanning(false);
    }
  };

  const handleDuplicateLastDeal = async () => {
    setError("");
    const res = await fetch("/api/deals?limit=1");
    if (!res.ok) return;
    const data = await res.json();
    const last = data.deals?.[0];
    if (!last) {
      setError("No previous deal found to duplicate.");
      return;
    }
    setFirmId(last.firmId);
    setSellerId(last.sellerId);
    setBuyerId(last.buyerId);
    setItemId(last.itemId);
    setBags(String(last.bags));
    setBhartiKg(String(last.bhartiKg));
    setRateUnit(last.rateUnit);
    setSellerRate(String(last.sellerRate));
    setBuyerRate(last.buyerRate ? String(last.buyerRate) : "");
    setConditionText(last.conditionText || "");
    setRemarks(last.remarks || "");
    if (last.brokerageEntries?.length) {
      const roles = last.brokerageEntries.map((e: { payerRole: string }) => e.payerRole);
      if (roles.includes("SELLER") && roles.includes("BUYER")) setBrokPayer("BOTH");
      else if (roles.includes("BUYER")) setBrokPayer("BUYER");
      else setBrokPayer("SELLER");
      setBrokBasis(last.brokerageEntries[0].basis);
      const sEntry = last.brokerageEntries.find((e: { payerRole: string }) => e.payerRole === "SELLER");
      const bEntry = last.brokerageEntries.find((e: { payerRole: string }) => e.payerRole === "BUYER");
      setSellerBrokRate(String((sEntry ?? bEntry).rateValue));
      if (bEntry) setBuyerBrokRate(String(bEntry.rateValue));
    }
  };

  const handleSaveInlineParty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPartyName.trim() || !partyModalRole) return;
    setSavingParty(true);
    try {
      const res = await fetch("/api/parties", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newPartyName,
          city: newPartyCity,
          phones: newPartyPhone,
          gstNumber: newPartyGst,
          partyTypeHint: partyModalRole,
        }),
      });
      if (!res.ok) return;
      const { party } = await res.json();
      setParties((prev) => [...prev, party].sort((a, b) => a.name.localeCompare(b.name)));
      if (partyModalRole === "SELLER") setSellerId(party.id);
      else setBuyerId(party.id);
      setPartyModalRole(null);
      setNewPartyName("");
      setNewPartyCity("");
      setNewPartyPhone("");
      setNewPartyGst("");
    } finally {
      setSavingParty(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!firmId || !sellerId || !buyerId || !itemId) {
      setError("Please select Firm, Seller, Buyer, and Item.");
      return;
    }
    if (Number(bags) <= 0 || Number(bhartiKg) <= 0 || Number(sellerRate) <= 0) {
      setError("Bags, Bharti, and Rate must be greater than zero.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        firmId,
        paperContractNo: paperContractNo.trim() || null,
        date,
        sellerId,
        buyerId,
        itemId,
        bags: Number(bags),
        bhartiKg: Number(bhartiKg),
        rateUnit,
        sellerRate: Number(sellerRate),
        buyerRate: buyerRate && Number(buyerRate) > 0 ? Number(buyerRate) : null,
        conditionText: conditionText || null,
        noteSentDate: noteSentDate || null,
        sentToSeller,
        sentToBuyer,
        status,
        remarks: remarks || null,
        brokerage: {
          payer: brokPayer,
          basis: brokBasis,
          sellerRateValue: Number(sellerBrokRate || 0),
          buyerRateValue:
            brokPayer === "BOTH"
              ? Number(buyerBrokRate || 0)
              : brokPayer === "BUYER"
              ? Number(sellerBrokRate || 0)
              : 0,
        },
      };

      const url = isEdit ? `/api/deals/${initialDeal!.id}` : "/api/deals";
      const method = isEdit ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const resData = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(resData.error || "Failed to save deal.");
        return;
      }

      const savedDealId = resData.deal.id;

      if (pendingFiles.length > 0) {
        const fd = new FormData();
        for (const f of pendingFiles) {
          fd.append("files", f);
        }
        await fetch(`/api/deals/${savedDealId}/attachments`, {
          method: "POST",
          body: fd,
        });
      }

      router.push(`/deals/${savedDealId}`);
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  if (loadingMaster) {
    return <div className="py-12 text-center text-stone-500">{t.common.loading}</div>;
  }

  const partyOptions = parties.map((p) => ({
    id: p.id,
    label: p.name,
    sublabel: p.city || undefined,
  }));

  const itemOptions = items.map((i) => ({
    id: i.id,
    label: lang === "gu" && i.nameGu ? i.nameGu : i.nameEn,
    sublabel: lang === "gu" ? i.nameEn : i.nameGu || undefined,
  }));

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">
            {isEdit ? `${t.deal.editTitle} (${initialDeal!.contractNo})` : t.deal.newTitle}
          </h1>
        </div>
        {!isEdit && (
          <button
            type="button"
            onClick={handleDuplicateLastDeal}
            className="min-h-[44px] px-4 py-2 bg-amber-100 hover:bg-amber-200 text-amber-950 font-semibold rounded-xl border border-amber-300 flex items-center gap-2 text-sm"
          >
            <Copy className="w-4 h-4" />
            <span>{t.deal.duplicateLast}</span>
          </button>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {!isEdit && (
          <div className="bg-gradient-to-r from-emerald-50 to-amber-50 border-2 border-emerald-300 rounded-2xl p-4 shadow-sm space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <div className="font-bold text-emerald-950 text-base flex items-center gap-2">
                  <ScanLine className="w-5 h-5 text-emerald-700" />
                  <span>Scan Paper Kabala (Auto-Fill)</span>
                </div>
                <div className="text-xs text-stone-600 mt-0.5">
                  Take a photo of your handwritten receipt to auto-fill Firm, Date, Seller, Buyer, Item, Bags &amp; Rate.
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <label className="min-h-[44px] px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-bold text-sm cursor-pointer flex items-center gap-2 shadow">
                  <Camera className="w-4 h-4" />
                  <span>{scanning ? "Scanning..." : "Scan with Camera"}</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    disabled={scanning}
                    className="hidden"
                    onChange={(e) => void handleScanKabala(e.target.files?.[0])}
                  />
                </label>
                <label className="min-h-[44px] px-4 py-2 bg-white hover:bg-stone-50 text-stone-800 border border-stone-300 rounded-xl font-semibold text-sm cursor-pointer flex items-center gap-2">
                  <Upload className="w-4 h-4 text-emerald-700" />
                  <span>Upload Photo</span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={scanning}
                    className="hidden"
                    onChange={(e) => void handleScanKabala(e.target.files?.[0])}
                  />
                </label>
              </div>
            </div>

            {scanning && (
              <div className="text-sm font-semibold text-emerald-800 flex items-center gap-2">
                <Sparkles className="w-4 h-4 animate-pulse" />
                <span>Reading Kabala receipt (Gujarati / Hindi / numbers)...</span>
              </div>
            )}

            {scanResult && (
              <div className="bg-white/90 border border-emerald-200 rounded-xl p-3 text-xs space-y-2">
                <div className="flex flex-wrap items-start gap-3">
                  {scanPreviewUrl && (
                    <img
                      src={scanPreviewUrl}
                      alt="Scanned Kabala"
                      className="h-16 w-16 object-cover rounded-lg border border-stone-300 shrink-0"
                    />
                  )}
                  <div className="flex-1 space-y-1">
                    <div className="font-bold text-emerald-900">
                      Receipt scanned! Please verify fields below before saving.
                    </div>
                    {scanResult.extracted.notes && (
                      <div className="text-amber-800">Note: {scanResult.extracted.notes}</div>
                    )}
                    <div className="flex flex-wrap gap-2 pt-1">
                      {!scanResult.matched.sellerId && scanResult.extracted.sellerName && (
                        <button
                          type="button"
                          onClick={() => {
                            setNewPartyName(scanResult.extracted.sellerName || "");
                            setNewPartyCity(scanResult.extracted.sellerCity || "");
                            setPartyModalRole("SELLER");
                          }}
                          className="px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-950 font-semibold border border-amber-300"
                        >
                          + Add Scanned Seller: {scanResult.extracted.sellerName}
                          {scanResult.extracted.sellerCity ? ` (${scanResult.extracted.sellerCity})` : ""}
                        </button>
                      )}
                      {!scanResult.matched.buyerId && scanResult.extracted.buyerName && (
                        <button
                          type="button"
                          onClick={() => {
                            setNewPartyName(scanResult.extracted.buyerName || "");
                            setNewPartyCity(scanResult.extracted.buyerCity || "");
                            setPartyModalRole("BUYER");
                          }}
                          className="px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-950 font-semibold border border-amber-300"
                        >
                          + Add Scanned Buyer: {scanResult.extracted.buyerName}
                          {scanResult.extracted.buyerCity ? ` (${scanResult.extracted.buyerCity})` : ""}
                        </button>
                      )}
                      {!scanResult.matched.itemId && scanResult.extracted.itemName && (
                        <span className="px-2.5 py-1 rounded-lg bg-stone-100 text-stone-700 border border-stone-300">
                          Scanned Item: <strong>{scanResult.extracted.itemName}</strong> (please pick item below)
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {error && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-800 font-medium text-sm">
            {error}
          </div>
        )}

        {/* Section 1: Firm, Contract No, Date, Status */}
        <div className="bg-white rounded-2xl border border-stone-200 p-4 md:p-5 shadow-sm grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-sm font-semibold text-stone-700 mb-1.5">
              {t.deal.firm} <span className="text-rose-600">*</span>
            </label>
            <select
              value={firmId}
              disabled={isEdit}
              onChange={(e) => setFirmId(e.target.value)}
              className="w-full min-h-[48px] px-3.5 py-2.5 bg-white border border-stone-300 rounded-xl text-base font-semibold disabled:bg-stone-100"
            >
              {firms.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} ({f.codePrefix})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-semibold text-stone-700 mb-1.5">
              {t.deal.date} <span className="text-rose-600">*</span>
            </label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full min-h-[48px] px-3.5 py-2.5 bg-white border border-stone-300 rounded-xl text-base"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-stone-700 mb-1.5">
              {t.common.status}
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as DealStatus)}
              className="w-full min-h-[48px] px-3.5 py-2.5 bg-white border border-stone-300 rounded-xl text-base font-medium"
            >
              {(["OPEN", "DELIVERED", "SETTLED", "CANCELLED", "REJECTED"] as DealStatus[]).map(
                (st) => (
                  <option key={st} value={st}>
                    {t.deal.statuses[st]}
                  </option>
                )
              )}
            </select>
          </div>

          <div className="sm:col-span-2 text-xs text-stone-500 flex items-center">
            <div>
              <strong>{t.deal.contractNo}:</strong>{" "}
              {isEdit ? initialDeal!.contractNo : t.deal.autoGenerated}
            </div>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-stone-600 mb-1">
              Paper / Ref Contract No. (if from paper book)
            </label>
            <input
              type="text"
              value={paperContractNo}
              onChange={(e) => setPaperContractNo(e.target.value)}
              placeholder="e.g. 497"
              className="w-full min-h-[42px] px-3 py-1.5 border border-stone-300 rounded-xl text-sm"
            />
          </div>
        </div>

        {/* Section 2: Seller, Buyer, Item */}
        <div className="bg-white rounded-2xl border border-stone-200 p-4 md:p-5 shadow-sm grid md:grid-cols-2 gap-4">
          <SearchableSelect
            label={t.deal.seller}
            required
            placeholder="Search Seller / Mill..."
            options={partyOptions}
            value={sellerId}
            onChange={setSellerId}
            onAddNew={() => setPartyModalRole("SELLER")}
            addNewLabel={t.deal.addNewParty}
          />

          <SearchableSelect
            label={t.deal.buyer}
            required
            placeholder="Search Buyer..."
            options={partyOptions}
            value={buyerId}
            onChange={setBuyerId}
            onAddNew={() => setPartyModalRole("BUYER")}
            addNewLabel={t.deal.addNewParty}
          />

          <div className="md:col-span-2">
            <SearchableSelect
              label={t.deal.item}
              required
              placeholder="Select Rice / Paddy Quality..."
              options={itemOptions}
              value={itemId}
              onChange={(id) => {
                setItemId(id);
                const found = items.find((it) => it.id === id);
                if (found && !isEdit) {
                  setRateUnit(found.defaultRateUnit);
                  if (found.defaultBhartiKg) {
                    setBhartiKg(String(found.defaultBhartiKg));
                  }
                }
              }}
            />
          </div>
        </div>

        {/* Section 3: Quantity & Rate */}
        <div className="bg-white rounded-2xl border border-stone-200 p-4 md:p-5 shadow-sm space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-semibold text-stone-700 mb-1.5">
                {t.deal.bags} <span className="text-rose-600">*</span>
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                required
                value={bags}
                onChange={(e) => setBags(e.target.value)}
                placeholder="e.g. 400"
                className="w-full min-h-[48px] px-3.5 py-2.5 border border-stone-300 rounded-xl text-lg font-bold"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-stone-700 mb-1.5">
                {t.deal.bharti} <span className="text-rose-600">*</span>
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min={0.1}
                required
                value={bhartiKg}
                onChange={(e) => setBhartiKg(e.target.value)}
                className="w-full min-h-[48px] px-3.5 py-2.5 border border-stone-300 rounded-xl text-lg font-bold"
              />
            </div>

            <div className="col-span-2 sm:col-span-1 bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex flex-col justify-center">
              <div className="text-xs font-semibold text-emerald-800">{t.deal.totalKg}</div>
              <div className="text-lg font-bold text-emerald-950">
                {formatIndianNumber(qty.totalKg, 2)} kg
              </div>
              <div className="text-xs font-semibold text-emerald-700">
                = {formatIndianNumber(qty.totalQuintals, 3)} {t.dashboard.quintals}
              </div>
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-4 pt-2 border-t border-stone-100">
            <div>
              <label className="block text-sm font-semibold text-stone-700 mb-1.5">
                {t.deal.rateUnit}
              </label>
              <select
                value={rateUnit}
                onChange={(e) => setRateUnit(e.target.value as RateUnit)}
                className="w-full min-h-[48px] px-3.5 py-2.5 bg-white border border-stone-300 rounded-xl text-base font-medium"
              >
                <option value="QUINTAL">Per Quintal (100 kg)</option>
                <option value="PER_20KG">Per 20 kg (Mann)</option>
                <option value="KG">Per kg</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-semibold text-stone-700 mb-1.5">
                {t.deal.sellerRate} <span className="text-rose-600">*</span>
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min={0.01}
                required
                value={sellerRate}
                onChange={(e) => setSellerRate(e.target.value)}
                placeholder="₹ Rate"
                className="w-full min-h-[48px] px-3.5 py-2.5 border border-stone-300 rounded-xl text-lg font-bold"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-stone-700 mb-1.5">
                {t.deal.buyerRate}
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min={0.01}
                value={buyerRate}
                onChange={(e) => setBuyerRate(e.target.value)}
                placeholder={t.deal.sameAsSellerRate}
                className="w-full min-h-[48px] px-3.5 py-2.5 border border-stone-300 rounded-xl text-base"
              />
            </div>
          </div>

          <div className="bg-stone-900 text-white rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-medium text-stone-300">{t.deal.dealValue}</span>
            <span className="text-xl font-bold text-amber-300">
              {formatINR(primaryDealValue, 2)}
            </span>
          </div>
        </div>

        {/* Section 4: Brokerage */}
        <div className="bg-white rounded-2xl border border-stone-200 p-4 md:p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-stone-800">{t.deal.brokerageSection}</h2>
            <div className="text-base font-bold text-emerald-700">
              {t.deal.estimatedBrokerage}: {formatINR(estimatedBrokerage.total, 0)}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-sm font-semibold text-stone-700 mb-1.5">
                {t.deal.whoPays}
              </label>
              <select
                value={brokPayer}
                onChange={(e) => setBrokPayer(e.target.value as BrokeragePayer | "NONE")}
                className="w-full min-h-[48px] px-3.5 py-2.5 bg-white border border-stone-300 rounded-xl text-base font-medium"
              >
                <option value="SELLER">{t.deal.payerSeller}</option>
                <option value="BUYER">{t.deal.payerBuyer}</option>
                <option value="BOTH">{t.deal.payerBoth}</option>
                <option value="NONE">None (₹0)</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-semibold text-stone-700 mb-1.5">
                {t.deal.basis}
              </label>
              <select
                value={brokBasis}
                onChange={(e) => setBrokBasis(e.target.value as BrokerageBasis)}
                className="w-full min-h-[48px] px-3.5 py-2.5 bg-white border border-stone-300 rounded-xl text-base font-medium"
              >
                <option value="PERCENT">{t.deal.basisPercent}</option>
                <option value="PER_BAG">{t.deal.basisPerBag}</option>
                <option value="PER_QUINTAL">{t.deal.basisPerQuintal}</option>
              </select>
            </div>

            {brokPayer !== "NONE" && (
              <div>
                <label className="block text-sm font-semibold text-stone-700 mb-1.5">
                  {brokPayer === "BUYER"
                    ? t.deal.buyerBrokerageRate
                    : t.deal.sellerBrokerageRate}
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min={0}
                  value={sellerBrokRate}
                  onChange={(e) => setSellerBrokRate(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 py-2.5 border border-stone-300 rounded-xl text-base font-bold"
                />
              </div>
            )}

            {brokPayer === "BOTH" && (
              <div>
                <label className="block text-sm font-semibold text-stone-700 mb-1.5">
                  {t.deal.buyerBrokerageRate}
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min={0}
                  value={buyerBrokRate}
                  onChange={(e) => setBuyerBrokRate(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 py-2.5 border border-stone-300 rounded-xl text-base font-bold"
                />
              </div>
            )}
          </div>
        </div>

        {/* Section 5: Conditions, Sent Tracking, Remarks, Photos */}
        <div className="bg-white rounded-2xl border border-stone-200 p-4 md:p-5 shadow-sm space-y-4">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <label className="text-sm font-semibold text-stone-700">{t.deal.condition}</label>
              <div className="flex flex-wrap gap-1.5">
                {templates.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() =>
                      setConditionText((prev) =>
                        prev ? `${prev}\n${tpl.bodyText}` : tpl.bodyText
                      )
                    }
                    className="px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-emerald-50 border border-stone-300 text-xs font-medium text-stone-700"
                  >
                    + {tpl.title}
                  </button>
                ))}
              </div>
            </div>
            <textarea
              rows={3}
              value={conditionText}
              onChange={(e) => setConditionText(e.target.value)}
              placeholder="Payment terms, ex-mill, delivery conditions (English / ગુજરાતી / हिन्दी)..."
              className="w-full px-3.5 py-2.5 border border-stone-300 rounded-xl text-base"
            />
          </div>

          <div className="grid sm:grid-cols-3 gap-4 items-center">
            <div>
              <label className="block text-sm font-semibold text-stone-700 mb-1.5">
                {t.deal.noteSentDate}
              </label>
              <input
                type="date"
                value={noteSentDate}
                onChange={(e) => setNoteSentDate(e.target.value)}
                className="w-full min-h-[48px] px-3.5 py-2.5 border border-stone-300 rounded-xl text-base"
              />
            </div>

            <label className="flex items-center gap-3 p-3 rounded-xl border border-stone-200 bg-stone-50 cursor-pointer min-h-[48px]">
              <input
                type="checkbox"
                checked={sentToSeller}
                onChange={(e) => setSentToSeller(e.target.checked)}
                className="w-5 h-5 accent-emerald-700"
              />
              <span className="font-semibold text-sm">{t.deal.sentToSeller}</span>
            </label>

            <label className="flex items-center gap-3 p-3 rounded-xl border border-stone-200 bg-stone-50 cursor-pointer min-h-[48px]">
              <input
                type="checkbox"
                checked={sentToBuyer}
                onChange={(e) => setSentToBuyer(e.target.checked)}
                className="w-5 h-5 accent-emerald-700"
              />
              <span className="font-semibold text-sm">{t.deal.sentToBuyer}</span>
            </label>
          </div>

          <div>
            <label className="block text-sm font-semibold text-stone-700 mb-1.5">
              {t.deal.remarks}
            </label>
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Broker signature / internal remarks"
              className="w-full min-h-[48px] px-3.5 py-2.5 border border-stone-300 rounded-xl text-base"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-stone-700 mb-2">
              {t.deal.photos}
            </label>
            <div className="flex flex-wrap gap-3">
              <label className="min-h-[48px] px-4 py-2.5 rounded-xl border border-stone-300 bg-stone-50 hover:bg-stone-100 cursor-pointer flex items-center gap-2 text-sm font-semibold">
                <Upload className="w-4 h-4 text-emerald-700" />
                <span>Choose Photo(s)</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    const files = Array.from(e.target.files || []);
                    setPendingFiles((prev) => [...prev, ...files]);
                  }}
                />
              </label>

              <label className="min-h-[48px] px-4 py-2.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 cursor-pointer flex items-center gap-2 text-sm font-semibold text-emerald-900">
                <Camera className="w-4 h-4" />
                <span>Camera Capture</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => {
                    const files = Array.from(e.target.files || []);
                    setPendingFiles((prev) => [...prev, ...files]);
                  }}
                />
              </label>
            </div>
            {pendingFiles.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {pendingFiles.map((f, idx) => (
                  <div
                    key={`${f.name}-${idx}`}
                    className="px-3 py-1.5 bg-stone-100 border border-stone-300 rounded-lg text-xs flex items-center gap-2"
                  >
                    <span className="truncate max-w-[180px]">{f.name}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setPendingFiles((prev) => prev.filter((_, i) => i !== idx))
                      }
                    >
                      <X className="w-3.5 h-3.5 text-rose-600" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Sticky Submit Bar */}
        <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={() => router.back()}
            className="min-h-[50px] px-6 py-2.5 rounded-xl border border-stone-300 bg-white font-semibold text-base"
          >
            {t.common.cancel}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[50px] px-8 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-lg shadow-lg flex items-center gap-2 disabled:opacity-60"
          >
            <Save className="w-5 h-5" />
            <span>{saving ? t.common.saving : t.common.save}</span>
          </button>
        </div>
      </form>

      {/* Inline Add Party Modal */}
      {partyModalRole && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveInlineParty}
            className="bg-white rounded-2xl w-full max-w-md p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-stone-900">
                {t.deal.addNewParty} ({partyModalRole})
              </h3>
              <button type="button" onClick={() => setPartyModalRole(null)}>
                <X className="w-5 h-5 text-stone-500" />
              </button>
            </div>

            <div>
              <label className="block text-sm font-semibold mb-1">Party Name (M/s) *</label>
              <input
                type="text"
                required
                autoFocus
                value={newPartyName}
                onChange={(e) => setNewPartyName(e.target.value)}
                placeholder="English or ગુજરાતી"
                className="w-full min-h-[46px] px-3.5 py-2 border border-stone-300 rounded-xl"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold mb-1">{t.common.city}</label>
              <input
                type="text"
                value={newPartyCity}
                onChange={(e) => setNewPartyCity(e.target.value)}
                className="w-full min-h-[46px] px-3.5 py-2 border border-stone-300 rounded-xl"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-semibold mb-1">{t.common.phone}</label>
                <input
                  type="text"
                  value={newPartyPhone}
                  onChange={(e) => setNewPartyPhone(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 py-2 border border-stone-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold mb-1">{t.common.gst}</label>
                <input
                  type="text"
                  value={newPartyGst}
                  onChange={(e) => setNewPartyGst(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 py-2 border border-stone-300 rounded-xl"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPartyModalRole(null)}
                className="px-4 py-2.5 rounded-xl border border-stone-300 font-semibold"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                disabled={savingParty}
                className="px-5 py-2.5 rounded-xl bg-emerald-700 text-white font-bold"
              >
                {savingParty ? t.common.saving : t.common.save}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

