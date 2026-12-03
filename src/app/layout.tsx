import type { Metadata, Viewport } from "next";
import "./globals.css";
import RegisterSW from "@/components/RegisterSW";
import UpdateBanner from "@/components/UpdateBanner";
import { readBuildId } from "@/lib/build-id";

export const metadata: Metadata = {
  title: "Receipts & Mileage",
  description: "Ministry expense and mileage tracker",
  applicationName: "Receipts & Mileage",
  // Home-screen install on iPhone: opens full screen like an app, with its own icon and name.
  appleWebApp: { capable: true, title: "Receipts", statusBarStyle: "default" },
  // ?v= busts phone/browser caches of the old icon; bump it whenever the artwork changes (also in manifest.ts).
  icons: { icon: "/icons/icon-192.png?v=2", apple: "/icons/apple-touch-icon.png?v=2" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#faf7f4",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">{children}<RegisterSW /><UpdateBanner build={readBuildId()} /></body>
    </html>
  );
}
