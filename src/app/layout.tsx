import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { ToastProvider } from "@/lib/store/toast-context";
import { InventoryProvider } from "@/lib/store/inventory-context";
import { LanguageProvider } from "@/lib/i18n/language-context";
import { UIPreferencesProvider } from "@/lib/i18n/ui-preferences-context";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "SAKTHI POULTRY | Chemical Inventory Management System",
  description:
    "Chemical inventory, FEFO batch tracking, and quality control system for Sakthi Poultry operations.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-slate-50 text-slate-900">
        <LanguageProvider>
          <UIPreferencesProvider>
            <ToastProvider>
              <InventoryProvider>{children}</InventoryProvider>
            </ToastProvider>
          </UIPreferencesProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
