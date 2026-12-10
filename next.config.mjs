const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Strict-Transport-Security", value: "max-age=15552000" },
  { key: "Content-Security-Policy-Report-Only", value: csp },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  // exceljs is loaded from node_modules at runtime: its unzipper dependency has an optional S3 import webpack cannot resolve.
  serverExternalPackages: ["better-sqlite3", "exceljs"],
  poweredByHeader: false,
  async headers() {
    return [
      // Security headers on every response. The CSP is report-only until it has been watched in real use.
      { source: "/:path*", headers: securityHeaders },
      // The service worker must never be served from a stale cache, or app updates would not reach the phone.
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }, { key: "Service-Worker-Allowed", value: "/" }] },
    ];
  },
};
export default nextConfig;
