"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { useRouter, usePathname } from "next/navigation";
import { getDictionary, Lang } from "@/lib/i18n";

export interface AppUser {
  id: string;
  name: string;
  username: string;
  role: "OWNER" | "STAFF";
  preferredLang: Lang;
  firmIds: string[];
}

export interface FirmItem {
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
  isActive: boolean;
}

interface AppContextValue {
  user: AppUser | null;
  firms: FirmItem[];
  loading: boolean;
  lang: Lang;
  t: ReturnType<typeof getDictionary>;
  setLang: (lang: Lang) => Promise<void>;
  refreshAuth: () => Promise<void>;
  logout: () => Promise<void>;
}

export const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [firms, setFirms] = useState<FirmItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [lang, setLangState] = useState<Lang>("en");
  const router = useRouter();
  const pathname = usePathname();

  const refreshAuth = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (!res.ok) {
        setUser(null);
        setFirms([]);
        return;
      }
      const data = await res.json();
      setUser(data.user);
      setFirms(data.firms || []);
      const storedLang =
        typeof window !== "undefined" ? (localStorage.getItem("bl_lang") as Lang | null) : null;
      setLangState(storedLang || data.user.preferredLang || "en");
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAuth();
  }, [refreshAuth]);

  useEffect(() => {
    if (!loading && !user && pathname !== "/login") {
      router.replace("/login");
    }
  }, [loading, user, pathname, router]);

  const setLang = async (next: Lang) => {
    setLangState(next);
    if (typeof window !== "undefined") {
      localStorage.setItem("bl_lang", next);
    }
    if (user) {
      await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preferredLang: next }),
      }).catch(() => {});
    }
  };

  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    router.replace("/login");
  };

  return (
    <AppContext.Provider
      value={{
        user,
        firms,
        loading,
        lang,
        t: getDictionary(lang),
        setLang,
        refreshAuth,
        logout,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useApp must be used inside AppProvider");
  }
  return ctx;
}

