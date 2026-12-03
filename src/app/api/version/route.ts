import { NextResponse } from "next/server";
import { readBuildId } from "@/lib/build-id";

export const dynamic = "force-dynamic";

/** Public and tiny: which build is the server running? The app compares it with the build it loaded. */
export function GET() {
  return NextResponse.json({ build: readBuildId() }, { headers: { "cache-control": "no-store" } });
}
