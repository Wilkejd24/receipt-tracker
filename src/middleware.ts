import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_NAME, verifySessionToken } from "@/lib/session";

// Reachable without signing in. (Whether the person may do anything is checked again against the
// database on every page and API call, so a removed or disabled person is locked out immediately.)
const PUBLIC = ["/login", "/setup", "/recover", "/api/health", "/api/version", "/api/share", "/manifest.webmanifest", "/sw.js", "/offline.html"];
const PUBLIC_PREFIX = ["/invite/", "/reset/", "/api/auth/"];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC.includes(pathname) || PUBLIC_PREFIX.some((p) => pathname.startsWith(p))) return NextResponse.next();

  if (await verifySessionToken(req.cookies.get(COOKIE_NAME)?.value)) return NextResponse.next();

  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icons/).*)"],
};
