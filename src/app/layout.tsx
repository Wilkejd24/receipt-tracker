import type { Metadata, Viewport } from "next";
import "@fontsource/roboto-mono/400.css";
import "@fontsource/roboto-mono/500.css";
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
  icons: { icon: "/icons/icon-192.png?v=3", apple: "/icons/apple-touch-icon.png?v=3" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f7f3eb",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-porcelain font-sans text-ink antialiased">{children}<RegisterSW /><UpdateBanner build={readBuildId()} /></body>
    </html>
  );
}
