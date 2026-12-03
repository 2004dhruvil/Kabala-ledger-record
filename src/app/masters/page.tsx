"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Database, Edit, Plus, Trash2, Upload } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";

interface PartyRow {
  id: string;
  name: string;
  city: string;
  contactPerson: string | null;
  phones: string | null;
  gstNumber: string | null;
  partyTypeHint: "SELLER" | "BUYER" | "BOTH";
  notes: string | null;
}

interface ItemRow {
  id: string;
  nameEn: string;
  nameGu: string | null;
  nameHi: string | null;
  defaultRateUnit: "QUINTAL" | "PER_20KG" | "KG";
  defaultBhartiKg: number | null;
}

interface TemplateRow {
  id: string;
  title: string;
  bodyText: string;
}

interface FirmRow {
  id: string;
  name: string;
  codePrefix: string;
  topHeading: string;
  jurisdiction: string;
  sisterConcern: string;
  address: string;
  phones: string;
  logoPath: string | null;
  gstNumber: string | null;
  panNumber: string | null;
  termsText: string;
  footerTagline: string;
}

function MastersInner() {
  const { user, t, refreshAuth } = useApp();
  const [tab, setTab] = useState<"parties" | "items" | "templates" | "firms">("parties");

  const [parties, setParties] = useState<PartyRow[]>([]);
  const [items, setItems] = useState<ItemRow[]>([]);
  const [templates, setTemplates] = useState<TemplateRow[]>([]);
  const [firms, setFirms] = useState<FirmRow[]>([]);

  // Party form
  const [pName, setPName] = useState("");
  const [pCity, setPCity] = useState("");
  const [pContact, setPContact] = useState("");
  const [pPhones, setPPhones] = useState("");
  const [pGst, setPGst] = useState("");
  const [pType, setPType] = useState<"SELLER" | "BUYER" | "BOTH">("BOTH");

  // Item form
  const [iNameEn, setINameEn] = useState("");
  const [iNameGu, setINameGu] = useState("");
  const [iNameHi, setINameHi] = useState("");
  const [iUnit, setIUnit] = useState<"QUINTAL" | "PER_20KG" | "KG">("QUINTAL");
  const [iBharti, setIBharti] = useState("50");

  // Template form
  const [tTitle, setTTitle] = useState("");
  const [tBody, setTBody] = useState("");

  // Firm editing / adding
  const [editingFirm, setEditingFirm] = useState<FirmRow | null>(null);
  const [creatingFirm, setCreatingFirm] = useState(false);

  // Party / Item / Template editing modals
  const [editingParty, setEditingParty] = useState<PartyRow | null>(null);
  const [editingItem, setEditingItem] = useState<ItemRow | null>(null);
  const [editingTemplate, setEditingTemplate] = useState<TemplateRow | null>(null);

  const loadAll = useCallback(async () => {
    const [pRes, iRes, tRes, fRes] = await Promise.all([
      fetch("/api/parties").then((r) => r.json()),
      fetch("/api/items").then((r) => r.json()),
      fetch("/api/templates").then((r) => r.json()),
      fetch("/api/firms").then((r) => r.json()),
    ]);
    setParties(pRes.parties || []);
    setItems(iRes.items || []);
    setTemplates(tRes.templates || []);
    setFirms(fRes.firms || []);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const addParty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pName.trim()) return;
    await fetch("/api/parties", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: pName,
        city: pCity,
        contactPerson: pContact,
        phones: pPhones,
        gstNumber: pGst,
        partyTypeHint: pType,
      }),
    });
    setPName("");
    setPCity("");
    setPContact("");
    setPPhones("");
    setPGst("");
    await loadAll();
  };

  const saveParty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingParty) return;
    await fetch(`/api/parties/${editingParty.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(editingParty),
    });
    setEditingParty(null);
    await loadAll();
  };

  const deleteParty = async (id: string) => {
    if (!confirm(t.common.confirmDelete)) return;
    await fetch(`/api/parties/${id}`, { method: "DELETE" });
    await loadAll();
  };

  const saveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    await fetch(`/api/items/${editingItem.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(editingItem),
    });
    setEditingItem(null);
    await loadAll();
  };

  const deleteItem = async (id: string) => {
    if (!confirm(t.common.confirmDelete)) return;
    await fetch(`/api/items/${id}`, { method: "DELETE" });
    await loadAll();
  };

  const saveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTemplate) return;
    await fetch(`/api/templates/${editingTemplate.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(editingTemplate),
    });
    setEditingTemplate(null);
    await loadAll();
  };

  const addItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!iNameEn.trim()) return;
    await fetch("/api/items", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nameEn: iNameEn,
        nameGu: iNameGu || null,
        nameHi: iNameHi || null,
        defaultRateUnit: iUnit,
        defaultBhartiKg: iBharti ? Number(iBharti) : null,
      }),
    });
    setINameEn("");
    setINameGu("");
    setINameHi("");
    await loadAll();
  };

  const addTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tTitle.trim() || !tBody.trim()) return;
    await fetch("/api/templates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: tTitle, bodyText: tBody }),
    });
    setTTitle("");
    setTBody("");
    await loadAll();
  };

  const deleteTemplate = async (id: string) => {
    await fetch(`/api/templates/${id}`, { method: "DELETE" });
    await loadAll();
  };

  const saveFirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFirm) return;
    if (creatingFirm) {
      await fetch("/api/firms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editingFirm),
      });
    } else {
      await fetch(`/api/firms/${editingFirm.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editingFirm),
      });
    }
    setEditingFirm(null);
    setCreatingFirm(false);
    await loadAll();
    await refreshAuth();
  };

  const deleteFirm = async (id: string) => {
    if (!confirm(t.common.confirmDelete)) return;
    await fetch(`/api/firms/${id}`, { method: "DELETE" });
    await loadAll();
    await refreshAuth();
  };

  const uploadFirmLogo = async (firmId: string, file: File | undefined) => {
    if (!file) return;
    const fd = new FormData();
    fd.append("logo", file);
    await fetch(`/api/firms/${firmId}`, { method: "PATCH", body: fd });
    await loadAll();
  };

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold text-stone-900 flex items-center gap-2">
        <Database className="w-6 h-6 text-emerald-700" />
        {t.masters.title}
      </h1>

      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: "parties", label: t.masters.parties },
            { id: "items", label: t.masters.items },
            { id: "templates", label: t.masters.templates },
            { id: "firms", label: t.masters.firms },
          ] as const
        ).map((tb) => (
          <button
            key={tb.id}
            type="button"
            onClick={() => setTab(tb.id)}
            className={`px-4 py-2 rounded-xl text-sm font-semibold border ${
              tab === tb.id
                ? "bg-emerald-700 text-white border-emerald-700"
                : "bg-white text-stone-700 border-stone-300"
            }`}
          >
            {tb.label}
          </button>
        ))}
      </div>

      {/* PARTIES TAB */}
      {tab === "parties" && (
        <div className="space-y-4">
          <form
            onSubmit={addParty}
            className="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm grid sm:grid-cols-3 gap-3"
          >
            <input
              type="text"
              required
              placeholder="Party Name (M/s) *"
              value={pName}
              onChange={(e) => setPName(e.target.value)}
              className="min-h-[44px] px-3 border border-stone-300 rounded-xl"
            />
            <input
              type="text"
              placeholder="City / Village"
              value={pCity}
              onChange={(e) => setPCity(e.target.value)}
              className="min-h-[44px] px-3 border border-stone-300 rounded-xl"
            />
            <input
              type="text"
              placeholder="Contact Person"
              value={pContact}
              onChange={(e) => setPContact(e.target.value)}
              className="min-h-[44px] px-3 border border-stone-300 rounded-xl"
            />
            <input
              type="text"
              placeholder="Phone(s)"
              value={pPhones}
              onChange={(e) => setPPhones(e.target.value)}
              className="min-h-[44px] px-3 border border-stone-300 rounded-xl"
            />
            <input
              type="text"
              placeholder="GST No. (optional)"
              value={pGst}
              onChange={(e) => setPGst(e.target.value)}
              className="min-h-[44px] px-3 border border-stone-300 rounded-xl"
            />
            <div className="flex gap-2">
              <select
                value={pType}
                onChange={(e) => setPType(e.target.value as "SELLER" | "BUYER" | "BOTH")}
                className="flex-1 min-h-[44px] px-3 border border-stone-300 rounded-xl bg-white"
              >
                <option value="BOTH">Seller & Buyer</option>
                <option value="SELLER">Seller (Mill)</option>
                <option value="BUYER">Buyer</option>
              </select>
              <button
                type="submit"
                className="px-4 py-2 bg-emerald-700 text-white rounded-xl font-bold flex items-center gap-1"
              >
                <Plus className="w-4 h-4" /> Add
              </button>
            </div>
          </form>

          <div className="bg-white rounded-2xl border border-stone-200 divide-y divide-stone-100 shadow-sm">
            {parties.map((p) => (
              <div key={p.id} className="p-3.5 flex items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-stone-900">
                    {p.name}{" "}
                    <span className="text-xs font-normal text-stone-500">
                      {p.city ? `(${p.city})` : ""} • {p.partyTypeHint}
                    </span>
                  </div>
                  <div className="text-xs text-stone-500">
                    {[p.contactPerson, p.phones, p.gstNumber ? `GST: ${p.gstNumber}` : null]
                      .filter(Boolean)
                      .join(" • ")}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEditingParty(p)}
                    className="p-2 text-stone-500 hover:text-amber-700"
                    title={t.common.edit}
                  >
                    <Edit className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteParty(p.id)}
                    className="p-2 text-stone-400 hover:text-rose-600"
                    title={t.common.delete}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ITEMS TAB */}
      {tab === "items" && (
        <div className="space-y-4">
          <form
            onSubmit={addItem}
            className="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm grid sm:grid-cols-5 gap-3"
          >
            <input
              type="text"
              required
              placeholder="Name (English) *"
              value={iNameEn}
              onChange={(e) => setINameEn(e.target.value)}
              className="min-h-[44px] px-3 border border-stone-300 rounded-xl"
            />
            <input
              type="text"
              placeholder="ગુજરાતી નામ"
              value={iNameGu}
              onChange={(e) => setINameGu(e.target.value)}
              className="min-h-[44px] px-3 border border-stone-300 rounded-xl"
            />
            <input
              type="text"
              placeholder="हिन्दी नाम"
              value={iNameHi}
              onChange={(e) => setINameHi(e.target.value)}
              className="min-h-[44px] px-3 border border-stone-300 rounded-xl"
            />
            <select
              value={iUnit}
              onChange={(e) => setIUnit(e.target.value as "QUINTAL" | "PER_20KG" | "KG")}
              className="min-h-[44px] px-3 border border-stone-300 rounded-xl bg-white"
            >
              <option value="QUINTAL">Per Quintal</option>
              <option value="PER_20KG">Per 20 kg</option>
              <option value="KG">Per kg</option>
            </select>
            <div className="flex gap-2">
              <input
                type="number"
                placeholder="Bharti kg"
                value={iBharti}
                onChange={(e) => setIBharti(e.target.value)}
                className="w-24 min-h-[44px] px-3 border border-stone-300 rounded-xl"
              />
              <button
                type="submit"
                className="flex-1 bg-emerald-700 text-white rounded-xl font-bold px-3"
              >
                + Add
              </button>
            </div>
          </form>

          <div className="bg-white rounded-2xl border border-stone-200 divide-y divide-stone-100 shadow-sm">
            {items.map((it) => (
              <div key={it.id} className="p-3.5 flex items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-stone-900">
                    {it.nameEn}
                    {it.nameGu ? ` • ${it.nameGu}` : ""}
                    {it.nameHi ? ` • ${it.nameHi}` : ""}
                  </div>
                  <div className="text-xs text-stone-500">
                    Default Unit: {it.defaultRateUnit}
                    {it.defaultBhartiKg ? ` • Default Bharti: ${it.defaultBhartiKg} kg` : ""}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEditingItem(it)}
                    className="p-2 text-stone-500 hover:text-amber-700"
                    title={t.common.edit}
                  >
                    <Edit className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteItem(it.id)}
                    className="p-2 text-stone-400 hover:text-rose-600"
                    title={t.common.delete}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TEMPLATES TAB */}
      {tab === "templates" && (
        <div className="space-y-4">
          <form
            onSubmit={addTemplate}
            className="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm space-y-3"
          >
            <input
              type="text"
              required
              placeholder="Short Title (e.g. Ex-Mill 15 Days) *"
              value={tTitle}
              onChange={(e) => setTTitle(e.target.value)}
              className="w-full min-h-[44px] px-3 border border-stone-300 rounded-xl"
            />
            <textarea
              rows={2}
              required
              placeholder="Condition text (English / ગુજરાતી / हिन्दी) *"
              value={tBody}
              onChange={(e) => setTBody(e.target.value)}
              className="w-full px-3 py-2 border border-stone-300 rounded-xl"
            />
            <button
              type="submit"
              className="px-5 py-2.5 bg-emerald-700 text-white rounded-xl font-bold"
            >
              + Save Template
            </button>
          </form>

          <div className="bg-white rounded-2xl border border-stone-200 divide-y divide-stone-100 shadow-sm">
            {templates.map((tpl) => (
              <div key={tpl.id} className="p-3.5 flex items-start justify-between gap-3">
                <div>
                  <div className="font-bold text-stone-900">{tpl.title}</div>
                  <div className="text-sm text-stone-600">{tpl.bodyText}</div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEditingTemplate(tpl)}
                    className="p-2 text-stone-500 hover:text-amber-700"
                    title={t.common.edit}
                  >
                    <Edit className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteTemplate(tpl.id)}
                    className="p-2 text-stone-400 hover:text-rose-600"
                    title={t.common.delete}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* FIRMS TAB */}
      {tab === "firms" && (
        <div className="space-y-4">
          {user?.role === "OWNER" && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setCreatingFirm(true);
                  setEditingFirm({
                    id: "",
                    name: "",
                    codePrefix: "",
                    topHeading: "|| श्री गणेशाय नमः ||",
                    jurisdiction: "",
                    sisterConcern: "",
                    address: "",
                    phones: "",
                    logoPath: null,
                    gstNumber: "",
                    panNumber: "",
                    termsText: "",
                    footerTagline: "",
                  });
                }}
                className="min-h-[42px] px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-bold text-sm flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Add Brokerage Firm</span>
              </button>
            </div>
          )}
          {firms.map((f) => (
            <div key={f.id} className="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  {f.logoPath && (
                    <img
                      src={`/api/uploads/${f.logoPath}`}
                      alt={f.name}
                      className="h-12 w-auto object-contain border rounded p-1"
                    />
                  )}
                  <div>
                    <div className="text-lg font-bold text-emerald-900">
                      {f.name}{" "}
                      <span className="text-xs px-2 py-0.5 bg-stone-100 rounded text-stone-700">
                        Prefix: {f.codePrefix}
                      </span>
                    </div>
                    <div className="text-sm text-stone-600">{f.address}</div>
                    <div className="text-xs text-stone-500">
                      Ph: {f.phones} {f.gstNumber ? `| GST: ${f.gstNumber}` : ""}
                    </div>
                  </div>
                </div>
                {user?.role === "OWNER" && (
                  <div className="flex gap-2">
                    <label className="px-3 py-2 rounded-xl border border-stone-300 bg-stone-50 hover:bg-stone-100 cursor-pointer text-xs font-semibold flex items-center gap-1">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Logo</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => void uploadFirmLogo(f.id, e.target.files?.[0])}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setCreatingFirm(false);
                        setEditingFirm(f);
                      }}
                      className="px-4 py-2 bg-amber-100 hover:bg-amber-200 text-amber-950 rounded-xl text-xs font-bold"
                    >
                      {t.common.edit}
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteFirm(f.id)}
                      className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold"
                    >
                      {t.common.delete}
                    </button>
                  </div>
                )}
              </div>
              {f.termsText && (
                <div className="text-xs bg-stone-50 p-2.5 rounded-lg border border-stone-200 whitespace-pre-line">
                  {f.termsText}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Edit / Add Firm Modal */}
      {editingFirm && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={saveFirm}
            className="bg-white rounded-2xl w-full max-w-lg p-5 space-y-3 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <h3 className="text-lg font-bold">
              {creatingFirm ? "Add Brokerage Firm" : `Edit Firm: ${editingFirm.name}`}
            </h3>
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className="block text-xs font-semibold mb-1">Firm Name</label>
                <input
                  type="text"
                  required
                  value={editingFirm.name}
                  onChange={(e) => setEditingFirm({ ...editingFirm, name: e.target.value })}
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Prefix</label>
                <input
                  type="text"
                  required
                  value={editingFirm.codePrefix}
                  onChange={(e) =>
                    setEditingFirm({ ...editingFirm, codePrefix: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Top Invocation Heading</label>
                <input
                  type="text"
                  value={editingFirm.topHeading || ""}
                  onChange={(e) =>
                    setEditingFirm({ ...editingFirm, topHeading: e.target.value })
                  }
                  placeholder="|| श्री गणेशाय नमः ||"
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Jurisdiction</label>
                <input
                  type="text"
                  value={editingFirm.jurisdiction || ""}
                  onChange={(e) =>
                    setEditingFirm({ ...editingFirm, jurisdiction: e.target.value })
                  }
                  placeholder="Subject to Bavla Jurisdiction"
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Sister Concern</label>
              <input
                type="text"
                value={editingFirm.sisterConcern || ""}
                onChange={(e) =>
                  setEditingFirm({ ...editingFirm, sisterConcern: e.target.value })
                }
                placeholder="Sister Con. : Dalal Rameshkumar & Co."
                className="w-full px-3 py-2 border border-stone-300 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Address</label>
              <input
                type="text"
                value={editingFirm.address}
                onChange={(e) => setEditingFirm({ ...editingFirm, address: e.target.value })}
                className="w-full px-3 py-2 border border-stone-300 rounded-xl"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Phones</label>
                <input
                  type="text"
                  value={editingFirm.phones}
                  onChange={(e) => setEditingFirm({ ...editingFirm, phones: e.target.value })}
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">GST No.</label>
                <input
                  type="text"
                  value={editingFirm.gstNumber || ""}
                  onChange={(e) =>
                    setEditingFirm({ ...editingFirm, gstNumber: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                Contract Terms (Hindi / Gujarati)
              </label>
              <textarea
                rows={5}
                value={editingFirm.termsText}
                onChange={(e) =>
                  setEditingFirm({ ...editingFirm, termsText: e.target.value })
                }
                className="w-full px-3 py-2 border border-stone-300 rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                Footer Tagline / Commodity Line
              </label>
              <textarea
                rows={2}
                value={editingFirm.footerTagline || ""}
                onChange={(e) =>
                  setEditingFirm({ ...editingFirm, footerTagline: e.target.value })
                }
                className="w-full px-3 py-2 border border-stone-300 rounded-xl text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setEditingFirm(null);
                  setCreatingFirm(false);
                }}
                className="px-4 py-2 rounded-xl border border-stone-300 font-semibold"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-emerald-700 text-white font-bold"
              >
                {t.common.save}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Party Modal */}
      {editingParty && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={saveParty}
            className="bg-white rounded-2xl w-full max-w-md p-5 space-y-3 shadow-2xl"
          >
            <h3 className="text-lg font-bold">Edit Party</h3>
            <input
              type="text"
              required
              value={editingParty.name}
              onChange={(e) => setEditingParty({ ...editingParty, name: e.target.value })}
              placeholder="Party Name (M/s) *"
              className="w-full px-3 py-2 border border-stone-300 rounded-xl"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                value={editingParty.city}
                onChange={(e) => setEditingParty({ ...editingParty, city: e.target.value })}
                placeholder="City"
                className="w-full px-3 py-2 border border-stone-300 rounded-xl"
              />
              <select
                value={editingParty.partyTypeHint}
                onChange={(e) =>
                  setEditingParty({
                    ...editingParty,
                    partyTypeHint: e.target.value as "SELLER" | "BUYER" | "BOTH",
                  })
                }
                className="w-full px-3 py-2 border border-stone-300 rounded-xl bg-white"
              >
                <option value="BOTH">Seller & Buyer</option>
                <option value="SELLER">Seller (Mill)</option>
                <option value="BUYER">Buyer</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                value={editingParty.contactPerson || ""}
                onChange={(e) =>
                  setEditingParty({ ...editingParty, contactPerson: e.target.value })
                }
                placeholder="Contact Person"
                className="w-full px-3 py-2 border border-stone-300 rounded-xl"
              />
              <input
                type="text"
                value={editingParty.phones || ""}
                onChange={(e) => setEditingParty({ ...editingParty, phones: e.target.value })}
                placeholder="Phone(s)"
                className="w-full px-3 py-2 border border-stone-300 rounded-xl"
              />
            </div>
            <input
              type="text"
              value={editingParty.gstNumber || ""}
              onChange={(e) => setEditingParty({ ...editingParty, gstNumber: e.target.value })}
              placeholder="GST No. (optional)"
              className="w-full px-3 py-2 border border-stone-300 rounded-xl"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingParty(null)}
                className="px-4 py-2 rounded-xl border border-stone-300 font-semibold"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-emerald-700 text-white font-bold"
              >
                {t.common.save}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Item Modal */}
      {editingItem && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={saveItem}
            className="bg-white rounded-2xl w-full max-w-md p-5 space-y-3 shadow-2xl"
          >
            <h3 className="text-lg font-bold">Edit Item</h3>
            <input
              type="text"
              required
              value={editingItem.nameEn}
              onChange={(e) => setEditingItem({ ...editingItem, nameEn: e.target.value })}
              placeholder="Name (English) *"
              className="w-full px-3 py-2 border border-stone-300 rounded-xl"
            />
            <input
              type="text"
              value={editingItem.nameGu || ""}
              onChange={(e) => setEditingItem({ ...editingItem, nameGu: e.target.value })}
              placeholder="ગુજરાતી નામ"
              className="w-full px-3 py-2 border border-stone-300 rounded-xl"
            />
            <input
              type="text"
              value={editingItem.nameHi || ""}
              onChange={(e) => setEditingItem({ ...editingItem, nameHi: e.target.value })}
              placeholder="हिन्दी नाम"
              className="w-full px-3 py-2 border border-stone-300 rounded-xl"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={editingItem.defaultRateUnit}
                onChange={(e) =>
                  setEditingItem({
                    ...editingItem,
                    defaultRateUnit: e.target.value as "QUINTAL" | "PER_20KG" | "KG",
                  })
                }
                className="w-full px-3 py-2 border border-stone-300 rounded-xl bg-white"
              >
                <option value="QUINTAL">Per Quintal</option>
                <option value="PER_20KG">Per 20 kg</option>
                <option value="KG">Per kg</option>
              </select>
              <input
                type="number"
                step="0.01"
                value={editingItem.defaultBhartiKg ?? ""}
                onChange={(e) =>
                  setEditingItem({
                    ...editingItem,
                    defaultBhartiKg: e.target.value ? Number(e.target.value) : null,
                  })
                }
                placeholder="Default Bharti kg"
                className="w-full px-3 py-2 border border-stone-300 rounded-xl"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="px-4 py-2 rounded-xl border border-stone-300 font-semibold"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-emerald-700 text-white font-bold"
              >
                {t.common.save}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Template Modal */}
      {editingTemplate && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={saveTemplate}
            className="bg-white rounded-2xl w-full max-w-md p-5 space-y-3 shadow-2xl"
          >
            <h3 className="text-lg font-bold">Edit Condition Template</h3>
            <input
              type="text"
              required
              value={editingTemplate.title}
              onChange={(e) =>
                setEditingTemplate({ ...editingTemplate, title: e.target.value })
              }
              className="w-full px-3 py-2 border border-stone-300 rounded-xl"
            />
            <textarea
              rows={3}
              required
              value={editingTemplate.bodyText}
              onChange={(e) =>
                setEditingTemplate({ ...editingTemplate, bodyText: e.target.value })
              }
              className="w-full px-3 py-2 border border-stone-300 rounded-xl"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingTemplate(null)}
                className="px-4 py-2 rounded-xl border border-stone-300 font-semibold"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-emerald-700 text-white font-bold"
              >
                {t.common.save}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default function MastersPage() {
  return (
    <AppShell>
      <MastersInner />
    </AppShell>
  );
}

