import type { Metadata, Viewport } from "next";
import "./globals.css";
import RegisterSW from "@/components/RegisterSW";

export const metadata: Metadata = {
  title: "Receipts & Mileage",
  description: "Ministry expense and mileage tracker",
  applicationName: "Receipts & Mileage",
  // Home-screen install on iPhone: opens full screen like an app, with its own icon and name.
  appleWebApp: { capable: true, title: "Receipts", statusBarStyle: "default" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0f172a",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">{children}<RegisterSW /></body>
    </html>
  );
}
