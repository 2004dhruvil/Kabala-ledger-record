"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Download, Edit, HardDrive, Save, Settings as SettingsIcon, Shield, Trash2, UserPlus } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";
import { formatDateDDMMYYYY } from "@/lib/format";

interface UserRow {
  id: string;
  name: string;
  username: string;
  role: "OWNER" | "STAFF";
  preferredLang: "en" | "gu";
  isActive: boolean;
  firmAccess: Array<{ firmId: string; firm: { id: string; name: string } }>;
}

interface BackupFile {
  name: string;
  sizeBytes: number;
  createdAt: string;
}

interface AuditRow {
  id: string;
  userName: string | null;
  entityType: string;
  entityId: string;
  action: string;
  summary: string | null;
  createdAt: string;
}

function SettingsInner() {
  const { user, firms, t } = useApp();
  const [tab, setTab] = useState<"rules" | "users" | "audit" | "backups">("rules");

  // Business Rules state
  const [fyStartMonth, setFyStartMonth] = useState("4");
  const [defaultRateUnit, setDefaultRateUnit] = useState<"QUINTAL" | "PER_20KG" | "KG">("QUINTAL");
  const [defaultBrokerageBasis, setDefaultBrokerageBasis] = useState<"PERCENT" | "PER_BAG" | "PER_QUINTAL">("PERCENT");
  const [defaultBrokerageRate, setDefaultBrokerageRate] = useState("1");
  const [defaultBrokeragePayer, setDefaultBrokeragePayer] = useState<"SELLER" | "BUYER" | "BOTH">("SELLER");
  const [contractNoPattern, setContractNoPattern] = useState("{PREFIX}/{FY}/{SEQ}");
  const [seqPadding, setSeqPadding] = useState("4");
  const [roundBrokerage, setRoundBrokerage] = useState(true);
  const [paymentModesStr, setPaymentModesStr] = useState("CASH, UPI, BANK_TRANSFER, CHEQUE");
  const [ocrApiKey, setOcrApiKey] = useState("");
  const [hasOcrKey, setHasOcrKey] = useState(false);
  const [autoBackupEnabled, setAutoBackupEnabled] = useState(true);
  const [savedMsg, setSavedMsg] = useState("");

  // Users state
  const [users, setUsers] = useState<UserRow[]>([]);
  const [newUserName, setNewUserName] = useState("");
  const [newUsername, setNewUsername] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<"OWNER" | "STAFF">("STAFF");
  const [newFirmIds, setNewFirmIds] = useState<string[]>([]);
  const [editingUser, setEditingUser] = useState<{
    id: string;
    name: string;
    username: string;
    password: string;
    role: "OWNER" | "STAFF";
    firmIds: string[];
    isActive: boolean;
  } | null>(null);

  // Backups & Audit
  const [backups, setBackups] = useState<BackupFile[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditRow[]>([]);

  const loadData = useCallback(async () => {
    const [sRes, uRes, bRes, aRes] = await Promise.all([
      fetch("/api/settings").then((r) => r.json()),
      fetch("/api/users").then((r) => r.json()),
      fetch("/api/backups").then((r) => r.json()),
      fetch("/api/audit?limit=100").then((r) => r.json()),
    ]);

    if (sRes.settings) {
      const s = sRes.settings;
      setFyStartMonth(String(s.fyStartMonth));
      setDefaultRateUnit(s.defaultRateUnit);
      setDefaultBrokerageBasis(s.defaultBrokerageBasis);
      setDefaultBrokerageRate(String(s.defaultBrokerageRate));
      setDefaultBrokeragePayer(s.defaultBrokeragePayer);
      setContractNoPattern(s.contractNoPattern);
      setSeqPadding(String(s.seqPadding));
      setRoundBrokerage(s.roundBrokerage);
      setAutoBackupEnabled(s.autoBackupEnabled);
      setHasOcrKey(Boolean(s.hasOcrApiKey));
      try {
        setPaymentModesStr(JSON.parse(s.paymentModesJson).join(", "));
      } catch {
        // keep default
      }
    }
    setUsers(uRes.users || []);
    setBackups(bRes.backups || []);
    setAuditLogs(aRes.logs || []);
  }, []);

  useEffect(() => {
    if (user?.role === "OWNER") {
      void loadData();
    }
  }, [user, loadData]);

  if (user?.role !== "OWNER") {
    return (
      <div className="bg-white rounded-2xl border border-stone-200 p-8 text-center text-rose-700 font-semibold">
        Owner access required.
      </div>
    );
  }

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedMsg("");
    const modes = paymentModesStr
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fyStartMonth: Number(fyStartMonth),
        defaultRateUnit,
        defaultBrokerageBasis,
        defaultBrokerageRate: Number(defaultBrokerageRate),
        defaultBrokeragePayer,
        contractNoPattern,
        seqPadding: Number(seqPadding),
        roundBrokerage,
        paymentModes: modes.length ? modes : ["CASH"],
        ...(ocrApiKey.trim() ? { ocrApiKey: ocrApiKey.trim() } : {}),
        autoBackupEnabled,
      }),
    });
    if (res.ok) {
      setSavedMsg("Settings saved successfully!");
      if (ocrApiKey.trim()) {
        setHasOcrKey(true);
        setOcrApiKey("");
      }
    }
  };

  const createUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newUserName,
        username: newUsername,
        password: newPassword,
        role: newRole,
        firmIds: newFirmIds,
      }),
    });
    if (res.ok) {
      setNewUserName("");
      setNewUsername("");
      setNewPassword("");
      setNewFirmIds([]);
      await loadData();
    }
  };

  const toggleUserActive = async (u: UserRow) => {
    await fetch(`/api/users/${u.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !u.isActive }),
    });
    await loadData();
  };

  const saveEditUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    await fetch(`/api/users/${editingUser.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: editingUser.name,
        ...(editingUser.password.trim() ? { password: editingUser.password.trim() } : {}),
        role: editingUser.role,
        firmIds: editingUser.firmIds,
        isActive: editingUser.isActive,
      }),
    });
    setEditingUser(null);
    await loadData();
  };

  const deleteUser = async (u: UserRow) => {
    if (!confirm(`Delete user ${u.username}?`)) return;
    const res = await fetch(`/api/users/${u.id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      alert(data.error || "Could not delete user");
      return;
    }
    await loadData();
  };

  const triggerBackup = async () => {
    const res = await fetch("/api/backups", { method: "POST" });
    if (res.ok) {
      const data = await res.json();
      setBackups(data.backups || []);
    }
  };

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold text-stone-900 flex items-center gap-2">
        <SettingsIcon className="w-6 h-6 text-emerald-700" />
        {t.settings.title}
      </h1>

      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: "rules", label: t.settings.businessRules },
            { id: "users", label: t.settings.usersAccess },
            { id: "backups", label: t.settings.backups },
            { id: "audit", label: t.settings.auditLog },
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

      {tab === "rules" && (
        <form
          onSubmit={saveSettings}
          className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm space-y-4 max-w-3xl"
        >
          {savedMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-800 text-sm font-semibold">
              {savedMsg}
            </div>
          )}
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold mb-1">Financial Year Start Month</label>
              <select
                value={fyStartMonth}
                onChange={(e) => setFyStartMonth(e.target.value)}
                className="w-full min-h-[44px] px-3 border border-stone-300 rounded-xl bg-white"
              >
                <option value="4">April (Indian FY Apr–Mar)</option>
                <option value="1">January (Calendar Year)</option>
                <option value="11">November (Samvat / Diwali)</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1">Default Rate Unit</label>
              <select
                value={defaultRateUnit}
                onChange={(e) => setDefaultRateUnit(e.target.value as "QUINTAL" | "PER_20KG" | "KG")}
                className="w-full min-h-[44px] px-3 border border-stone-300 rounded-xl bg-white"
              >
                <option value="QUINTAL">Per Quintal (100 kg)</option>
                <option value="PER_20KG">Per 20 kg (Mann)</option>
                <option value="KG">Per kg</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1">Default Brokerage Basis</label>
              <select
                value={defaultBrokerageBasis}
                onChange={(e) =>
                  setDefaultBrokerageBasis(e.target.value as "PERCENT" | "PER_BAG" | "PER_QUINTAL")
                }
                className="w-full min-h-[44px] px-3 border border-stone-300 rounded-xl bg-white"
              >
                <option value="PERCENT">% of Deal Value</option>
                <option value="PER_BAG">Fixed ₹ per Bag</option>
                <option value="PER_QUINTAL">Fixed ₹ per Quintal</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1">Default Brokerage Rate</label>
              <input
                type="number"
                step="0.01"
                value={defaultBrokerageRate}
                onChange={(e) => setDefaultBrokerageRate(e.target.value)}
                className="w-full min-h-[44px] px-3 border border-stone-300 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1">Default Payer</label>
              <select
                value={defaultBrokeragePayer}
                onChange={(e) =>
                  setDefaultBrokeragePayer(e.target.value as "SELLER" | "BUYER" | "BOTH")
                }
                className="w-full min-h-[44px] px-3 border border-stone-300 rounded-xl bg-white"
              >
                <option value="SELLER">Seller Only</option>
                <option value="BUYER">Buyer Only</option>
                <option value="BOTH">Both Parties</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1">
                Contract No. Pattern (tokens: {"{PREFIX}"}, {"{FY}"}, {"{SEQ}"})
              </label>
              <input
                type="text"
                value={contractNoPattern}
                onChange={(e) => setContractNoPattern(e.target.value)}
                className="w-full min-h-[44px] px-3 border border-stone-300 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1">Sequence Zero-Padding</label>
              <input
                type="number"
                min={1}
                max={8}
                value={seqPadding}
                onChange={(e) => setSeqPadding(e.target.value)}
                className="w-full min-h-[44px] px-3 border border-stone-300 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1">Payment Modes (comma-separated)</label>
              <input
                type="text"
                value={paymentModesStr}
                onChange={(e) => setPaymentModesStr(e.target.value)}
                className="w-full min-h-[44px] px-3 border border-stone-300 rounded-xl"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-semibold mb-1">
                Gemini API Key (for Mobile Kabala Scanner OCR){" "}
                <span
                  className={`ml-2 text-xs px-2 py-0.5 rounded-full ${
                    hasOcrKey
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-amber-100 text-amber-800"
                  }`}
                >
                  {hasOcrKey ? "Configured" : "Not configured"}
                </span>
              </label>
              <input
                type="password"
                value={ocrApiKey}
                onChange={(e) => setOcrApiKey(e.target.value)}
                placeholder={
                  hasOcrKey
                    ? "Leave blank to keep existing key, or paste new Gemini API key"
                    : "Paste Google Gemini API key (AIza...)"
                }
                className="w-full min-h-[44px] px-3 border border-stone-300 rounded-xl"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-6 pt-2">
            <label className="flex items-center gap-2 font-medium text-sm">
              <input
                type="checkbox"
                checked={roundBrokerage}
                onChange={(e) => setRoundBrokerage(e.target.checked)}
                className="w-4 h-4 accent-emerald-700"
              />
              Round brokerage to nearest ₹1
            </label>
            <label className="flex items-center gap-2 font-medium text-sm">
              <input
                type="checkbox"
                checked={autoBackupEnabled}
                onChange={(e) => setAutoBackupEnabled(e.target.checked)}
                className="w-4 h-4 accent-emerald-700"
              />
              Enable automatic daily database backup
            </label>
          </div>

          <button
            type="submit"
            className="min-h-[46px] px-6 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-bold flex items-center gap-2"
          >
            <Save className="w-4 h-4" />
            <span>{t.common.save}</span>
          </button>
        </form>
      )}

      {tab === "users" && (
        <div className="space-y-4">
          <form
            onSubmit={createUser}
            className="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm space-y-3"
          >
            <div className="font-bold text-stone-800 flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-emerald-700" /> Add Staff / Owner User
            </div>
            <div className="grid sm:grid-cols-4 gap-3">
              <input
                type="text"
                required
                placeholder="Full Name"
                value={newUserName}
                onChange={(e) => setNewUserName(e.target.value)}
                className="min-h-[44px] px-3 border border-stone-300 rounded-xl"
              />
              <input
                type="text"
                required
                placeholder="Username"
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                className="min-h-[44px] px-3 border border-stone-300 rounded-xl"
              />
              <input
                type="password"
                required
                placeholder="Password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="min-h-[44px] px-3 border border-stone-300 rounded-xl"
              />
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as "OWNER" | "STAFF")}
                className="min-h-[44px] px-3 border border-stone-300 rounded-xl bg-white"
              >
                <option value="STAFF">Staff (Assigned Firms)</option>
                <option value="OWNER">Owner (All Firms)</option>
              </select>
            </div>
            {newRole === "STAFF" && (
              <div className="flex flex-wrap gap-3 text-sm">
                <span className="font-semibold text-stone-600">Assign Firms:</span>
                {firms.map((f) => (
                  <label key={f.id} className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={newFirmIds.includes(f.id)}
                      onChange={(e) =>
                        setNewFirmIds((prev) =>
                          e.target.checked ? [...prev, f.id] : prev.filter((x) => x !== f.id)
                        )
                      }
                      className="accent-emerald-700"
                    />
                    {f.name}
                  </label>
                ))}
              </div>
            )}
            <button
              type="submit"
              className="px-5 py-2 bg-emerald-700 text-white rounded-xl font-bold text-sm"
            >
              Create User
            </button>
          </form>

          <div className="bg-white rounded-2xl border border-stone-200 divide-y divide-stone-100 shadow-sm">
            {users.map((u) => (
              <div key={u.id} className="p-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-stone-900">
                    {u.name}{" "}
                    <span className="text-xs font-normal text-stone-500">(@{u.username})</span>
                    <span className="ml-2 text-xs px-2 py-0.5 rounded bg-stone-100 font-semibold">
                      {u.role}
                    </span>
                  </div>
                  <div className="text-xs text-stone-500 mt-0.5">
                    {u.role === "OWNER"
                      ? "Access: All Firms"
                      : `Firms: ${u.firmAccess.map((a) => a.firm.name).join(", ") || "None"}`}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setEditingUser({
                        id: u.id,
                        name: u.name,
                        username: u.username,
                        password: "",
                        role: u.role,
                        firmIds: u.firmAccess.map((a) => a.firmId),
                        isActive: u.isActive,
                      })
                    }
                    className="px-3 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-950 text-xs font-bold flex items-center gap-1"
                  >
                    <Edit className="w-3.5 h-3.5" /> {t.common.edit}
                  </button>
                  <button
                    type="button"
                    onClick={() => void toggleUserActive(u)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                      u.isActive
                        ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                        : "bg-rose-50 text-rose-700 border border-rose-200"
                    }`}
                  >
                    {u.isActive ? "Active" : "Disabled"}
                  </button>
                  {u.id !== user.id && (
                    <button
                      type="button"
                      onClick={() => void deleteUser(u)}
                      className="p-1.5 rounded-lg text-stone-400 hover:bg-rose-50 hover:text-rose-600"
                      title={t.common.delete}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {editingUser && (
            <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
              <form
                onSubmit={saveEditUser}
                className="bg-white rounded-2xl w-full max-w-md p-5 space-y-3 shadow-2xl"
              >
                <h3 className="text-lg font-bold">Edit User (@{editingUser.username})</h3>
                <div>
                  <label className="block text-xs font-semibold mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={editingUser.name}
                    onChange={(e) => setEditingUser({ ...editingUser, name: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    New Password (leave blank to keep unchanged)
                  </label>
                  <input
                    type="password"
                    value={editingUser.password}
                    onChange={(e) =>
                      setEditingUser({ ...editingUser, password: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Role</label>
                  <select
                    value={editingUser.role}
                    onChange={(e) =>
                      setEditingUser({
                        ...editingUser,
                        role: e.target.value as "OWNER" | "STAFF",
                      })
                    }
                    className="w-full px-3 py-2 border border-stone-300 rounded-xl bg-white"
                  >
                    <option value="STAFF">Staff (Assigned Firms)</option>
                    <option value="OWNER">Owner (All Firms)</option>
                  </select>
                </div>
                {editingUser.role === "STAFF" && (
                  <div className="space-y-1.5 text-sm">
                    <div className="text-xs font-semibold text-stone-600">Assigned Firms:</div>
                    <div className="flex flex-wrap gap-3">
                      {firms.map((f) => (
                        <label key={f.id} className="flex items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={editingUser.firmIds.includes(f.id)}
                            onChange={(e) =>
                              setEditingUser({
                                ...editingUser,
                                firmIds: e.target.checked
                                  ? [...editingUser.firmIds, f.id]
                                  : editingUser.firmIds.filter((x) => x !== f.id),
                              })
                            }
                            className="accent-emerald-700"
                          />
                          {f.name}
                        </label>
                      ))}
                    </div>
                  </div>
                )}
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditingUser(null)}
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
      )}

      {tab === "backups" && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => void triggerBackup()}
              className="min-h-[44px] px-5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-bold text-sm flex items-center gap-2"
            >
              <HardDrive className="w-4 h-4" />
              <span>{t.settings.createBackupNow}</span>
            </button>
            <a
              href="/api/backups?export=excel"
              className="min-h-[44px] px-4 py-2 bg-white border border-stone-300 rounded-xl font-semibold text-sm flex items-center gap-2"
            >
              <Download className="w-4 h-4 text-emerald-700" />
              <span>{t.settings.exportAllExcel}</span>
            </a>
            <a
              href="/api/backups?export=json"
              className="min-h-[44px] px-4 py-2 bg-white border border-stone-300 rounded-xl font-semibold text-sm flex items-center gap-2"
            >
              <Download className="w-4 h-4 text-stone-600" />
              <span>{t.settings.exportAllJson}</span>
            </a>
          </div>

          <div className="bg-white rounded-2xl border border-stone-200 divide-y divide-stone-100 shadow-sm">
            {backups.length === 0 ? (
              <div className="p-6 text-center text-stone-400 text-sm">No backups stored yet.</div>
            ) : (
              backups.map((b) => (
                <div key={b.name} className="p-3.5 flex items-center justify-between gap-2 text-sm">
                  <div>
                    <div className="font-semibold text-stone-900">{b.name}</div>
                    <div className="text-xs text-stone-500">
                      {(b.sizeBytes / 1024).toFixed(1)} KB • {formatDateDDMMYYYY(b.createdAt)}
                    </div>
                  </div>
                  <a
                    href={`/api/backups?download=${encodeURIComponent(b.name)}`}
                    className="px-3 py-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-xs font-bold"
                  >
                    Download
                  </a>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === "audit" && (
        <div className="bg-white rounded-2xl border border-stone-200 divide-y divide-stone-100 shadow-sm">
          {auditLogs.map((log) => (
            <div key={log.id} className="p-3.5 flex flex-wrap items-center justify-between gap-2 text-sm">
              <div>
                <span className="inline-flex items-center gap-1 font-bold text-emerald-800 mr-2">
                  <Shield className="w-3.5 h-3.5" />
                  {log.action}
                </span>
                <span className="text-xs px-2 py-0.5 bg-stone-100 rounded mr-2">
                  {log.entityType}
                </span>
                <span>{log.summary}</span>
              </div>
              <div className="text-xs text-stone-500">
                {log.userName || "System"} • {formatDateDDMMYYYY(log.createdAt)}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function SettingsPage() {
  return (
    <AppShell>
      <SettingsInner />
    </AppShell>
  );
}

