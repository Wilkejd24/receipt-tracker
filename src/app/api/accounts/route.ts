import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createAccount, listAccounts } from "@/lib/accounts";
import { currentUserId } from "@/lib/api";

export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json({ accounts: listAccounts(currentUserId()) });
}

const body = z.object({ number: z.string(), name: z.string(), group: z.string().nullable().optional() });
export async function POST(req: NextRequest) {
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Invalid data" }, { status: 400 });
  const r = createAccount(currentUserId(), p.data.number, p.data.name, p.data.group ?? null);
  return "error" in r ? NextResponse.json(r, { status: 400 }) : NextResponse.json(r);
}
