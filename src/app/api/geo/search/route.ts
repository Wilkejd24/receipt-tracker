import { NextResponse, type NextRequest } from "next/server";
import { currentUserId } from "@/lib/api";
import { searchPlaces } from "@/lib/geo";

export const dynamic = "force-dynamic";

/** ?q=… -> up to 5 matching places with coordinates. */
export async function GET(req: NextRequest) {
  await currentUserId();
  try {
    return NextResponse.json({ places: await searchPlaces(req.nextUrl.searchParams.get("q") ?? "") });
  } catch {
    return NextResponse.json({ error: "Address search isn't available right now. Enter the miles by hand.", places: [] }, { status: 502 });
  }
}
