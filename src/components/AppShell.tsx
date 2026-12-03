"use client";

import React, { useContext, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  BookOpen,
  Database,
  FilePlus2,
  Home,
  IndianRupee,
  LogOut,
  Menu,
  Settings,
  X,
} from "lucide-react";
import { AppContext, AppProvider, useApp } from "./AppContext";

function ShellInner({ children }: { children: React.ReactNode }) {
  const { user, loading, lang, setLang, t, logout } = useApp();
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  if (pathname === "/login") {
    return <>{children}</>;
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-stone-100">
        <div className="text-lg font-semibold text-emerald-800">{t.common.loading}</div>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  const navItems = [
    { href: "/", label: t.nav.dashboard, icon: Home },
    { href: "/deals/new", label: t.nav.newDeal, icon: FilePlus2, highlight: true },
    { href: "/deals", label: t.nav.deals, icon: BookOpen },
    { href: "/brokerage", label: t.nav.brokerage, icon: IndianRupee },
    { href: "/reports", label: t.nav.reports, icon: BarChart3 },
    { href: "/masters", label: t.nav.masters, icon: Database },
    ...(user.role === "OWNER"
      ? [{ href: "/settings", label: t.nav.settings, icon: Settings }]
      : []),
  ];

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-stone-100">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 bg-emerald-950 text-stone-100 shadow-lg">
        <div className="px-5 py-5 border-b border-emerald-800">
          <div className="text-xl font-bold tracking-tight text-amber-300">{t.appName}</div>
          <div className="text-xs text-emerald-200 mt-0.5">{t.appSubtitle}</div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1.5 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-4 py-3 rounded-xl text-base font-medium transition ${
                  active
                    ? "bg-emerald-700 text-white shadow-sm"
                    : item.highlight
                    ? "bg-amber-500 text-stone-950 font-semibold hover:bg-amber-400"
                    : "text-emerald-100 hover:bg-emerald-900"
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-emerald-800 space-y-3">
          <div className="flex items-center justify-between bg-emerald-900 rounded-lg p-1">
            <button
              type="button"
              onClick={() => void setLang("en")}
              className={`flex-1 py-1.5 text-sm font-semibold rounded-md transition ${
                lang === "en" ? "bg-white text-emerald-950" : "text-emerald-200"
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => void setLang("gu")}
              className={`flex-1 py-1.5 text-sm font-semibold rounded-md transition ${
                lang === "gu" ? "bg-white text-emerald-950" : "text-emerald-200"
              }`}
            >
              ગુજરાતી
            </button>
          </div>
          <div className="flex items-center justify-between text-sm">
            <div className="truncate">
              <div className="font-semibold text-white truncate">{user.name}</div>
              <div className="text-xs text-emerald-300">{user.role}</div>
            </div>
            <button
              type="button"
              onClick={() => void logout()}
              title={t.nav.logout}
              className="p-2 rounded-lg text-emerald-200 hover:bg-emerald-800 hover:text-white"
            >
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="no-print md:hidden sticky top-0 z-30 bg-emerald-950 text-white px-4 py-3 flex items-center justify-between shadow">
        <div>
          <div className="text-lg font-bold text-amber-300 leading-tight">{t.appName}</div>
          <div className="text-[11px] text-emerald-200">{user.name}</div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void setLang(lang === "en" ? "gu" : "en")}
            className="px-3 py-1.5 rounded-lg bg-emerald-800 text-xs font-bold text-amber-200 border border-emerald-700"
          >
            {lang === "en" ? "ગુજરાતી" : "EN"}
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="p-2 rounded-lg bg-emerald-800"
            aria-label="Menu"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print md:hidden fixed inset-0 z-40 bg-black/50" onClick={() => setMobileMenuOpen(false)}>
          <div
            className="bg-emerald-950 text-white w-72 h-full p-4 space-y-2"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pb-3 border-b border-emerald-800 flex items-center justify-between">
              <span className="font-bold text-amber-300 text-lg">{t.appName}</span>
              <button type="button" onClick={() => setMobileMenuOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-3 px-4 py-3 rounded-xl text-base font-medium ${
                    isActive(item.href) ? "bg-emerald-700 text-white" : "text-emerald-100"
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
            <button
              type="button"
              onClick={() => void logout()}
              className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-base font-medium text-rose-200 hover:bg-emerald-900"
            >
              <LogOut className="w-5 h-5" />
              <span>{t.nav.logout}</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 md:pl-64 pb-24 md:pb-8">
        <div className="max-w-7xl mx-auto p-4 md:p-6">{children}</div>
      </main>

      {/* Mobile Bottom Nav */}
      <nav className="no-print md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-stone-200 flex justify-around items-center py-1.5 shadow-lg">
        {[
          { href: "/", label: t.nav.dashboard, icon: Home },
          { href: "/deals", label: t.nav.deals, icon: BookOpen },
          { href: "/deals/new", label: t.nav.newDeal, icon: FilePlus2, cta: true },
          { href: "/brokerage", label: t.nav.brokerage, icon: IndianRupee },
          { href: "/reports", label: t.nav.reports, icon: BarChart3 },
        ].map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center px-2 py-1 rounded-lg text-[11px] font-semibold ${
                item.cta
                  ? "bg-emerald-700 text-white px-3 py-1.5 -mt-3 shadow-md"
                  : active
                  ? "text-emerald-800"
                  : "text-stone-500"
              }`}
            >
              <Icon className="w-5 h-5 mb-0.5" />
              <span className="truncate max-w-[68px]">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const existingCtx = useContext(AppContext);
  if (existingCtx) {
    return <>{children}</>;
  }
  return (
    <AppProvider>
      <ShellInner>{children}</ShellInner>
    </AppProvider>
  );
}

