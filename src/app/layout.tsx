import type { Metadata, Viewport } from "next";
import "./globals.css";
import { PwaRegister } from "@/components/PwaRegister";
import { AppShell } from "@/components/AppShell";

export const metadata: Metadata = {
  title: "Broker Ledger — Rice & Grain Brokerage",
  description: "Contract notes, daily deals, brokerage ledger, and year-end reports for rice & grain brokers.",
  manifest: "/manifest.json",
  icons: {
    icon: "/icon.svg",
    apple: "/icon.svg",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#065f46",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-stone-100 text-stone-900">
        <PwaRegister />
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}

