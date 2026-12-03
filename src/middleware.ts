import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_NAME, verifySessionToken } from "@/lib/session";

const PUBLIC = ["/login", "/api/auth/login", "/api/health", "/manifest.webmanifest", "/sw.js", "/offline.html"];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC.some((p) => pathname === p)) return NextResponse.next();

  if ((process.env.APP_PASSWORD ?? "").length === 0) {
    // Auth is off. That is fine on a private network, but never on a public host:
    // fail closed when running on Railway/Fly/Render without a password.
    const hosted = process.env.RAILWAY_ENVIRONMENT || process.env.FLY_APP_NAME || process.env.RENDER;
    if (hosted) return new NextResponse("APP_PASSWORD is not set. Set it in your host's variables to use this app.", { status: 503 });
    return NextResponse.next();
  }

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
