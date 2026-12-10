/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  // exceljs is loaded from node_modules at runtime: its unzipper dependency has an optional S3 import webpack cannot resolve.
  serverExternalPackages: ["better-sqlite3", "exceljs"],
  poweredByHeader: false,
  async headers() {
    return [
      // The service worker must never be served from a stale cache, or app updates would not reach the phone.
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }, { key: "Service-Worker-Allowed", value: "/" }] },
    ];
  },
};
export default nextConfig;
