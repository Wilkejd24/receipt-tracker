import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_NAME, verifySessionToken } from "@/lib/session";

const PUBLIC = ["/login", "/api/auth/login", "/api/health", "/manifest.webmanifest"];

export async function middleware(req: NextRequest) {
  if ((process.env.APP_PASSWORD ?? "").length === 0) return NextResponse.next(); // auth disabled
  const { pathname } = req.nextUrl;
  if (PUBLIC.some((p) => pathname === p)) return NextResponse.next();

  const user = await verifySessionToken(req.cookies.get(COOKIE_NAME)?.value);
  if (user) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icons/).*)"],
};
