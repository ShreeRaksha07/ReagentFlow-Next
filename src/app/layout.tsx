import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { ToastProvider } from "@/lib/store/toast-context";
import { InventoryProvider } from "@/lib/store/inventory-context";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "ReagentFlow | Poultry QC Chemical Inventory Management",
  description:
    "Enterprise Chemical Inventory, FEFO Batch Tracking, and Quality Control Compliance System for Poultry Operations.",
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
        <ToastProvider>
          <InventoryProvider>{children}</InventoryProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
