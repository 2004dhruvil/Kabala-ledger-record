"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";

function LoginForm() {
  const { lang, setLang, t, refreshAuth } = useApp();
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || t.auth.invalidCredentials);
        return;
      }
      await refreshAuth();
      router.replace("/");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-emerald-950 via-emerald-900 to-stone-900 p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl p-6 md:p-8 space-y-6">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h1 className="text-2xl font-bold text-emerald-900">{t.appName}</h1>
            <p className="text-sm text-stone-500 mt-0.5">{t.appSubtitle}</p>
          </div>
          <div className="flex bg-stone-100 rounded-lg p-1 border border-stone-200">
            <button
              type="button"
              onClick={() => void setLang("en")}
              className={`px-2.5 py-1 rounded text-xs font-bold ${lang === "en" ? "bg-emerald-700 text-white" : "text-stone-600"
                }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => void setLang("gu")}
              className={`px-2.5 py-1 rounded text-xs font-bold ${lang === "gu" ? "bg-emerald-700 text-white" : "text-stone-600"
                }`}
            >
              ગુજરાતી
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-semibold text-stone-700 mb-1.5">
              {t.auth.username}
            </label>
            <input
              type="text"
              required
              autoFocus
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="owner / staff"
              className="w-full min-h-[48px] px-4 py-2.5 border border-stone-300 rounded-xl text-base"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-stone-700 mb-1.5">
              {t.auth.password}
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••"
              className="w-full min-h-[48px] px-4 py-2.5 border border-stone-300 rounded-xl text-base"
            />
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[52px] bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-lg rounded-xl shadow transition disabled:opacity-60"
          >
            {submitting ? t.common.loading : t.auth.signIn}
          </button>
        </form>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <AppShell>
      <LoginForm />
    </AppShell>
  );
}

