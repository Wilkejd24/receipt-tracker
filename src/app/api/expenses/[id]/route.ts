import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { currentUserId } from "@/lib/api";
import { quickUpdate } from "@/lib/expense-query";
import { deleteExpense, findDuplicates, getExpense, saveExpense } from "@/lib/expenses";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export async function GET(_: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const userId = await currentUserId();
  const e = getExpense(userId, id);
  if (!e) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ expense: e, duplicates: findDuplicates(userId, id) });
}

const body = z.object({
  name: z.string(), vendor: z.string(), date: z.string().nullable(),
  total: z.union([z.string(), z.number()]).nullable(),
  paymentMethod: z.string().nullable(), purpose: z.string(), reimbursable: z.boolean(),
  status: z.enum(["unsubmitted", "submitted", "reimbursed"]),
  allocations: z.array(z.object({ accountId: z.string(), amount: z.union([z.string(), z.number()]).nullable() })).default([]),
  suggestedAccountId: z.string().nullable().default(null),
});

export async function PUT(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid data" }, { status: 400 });
  const r = saveExpense(await currentUserId(), id, parsed.data);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_: NextRequest, { params }: Ctx) {
  const { id } = await params;
  deleteExpense(await currentUserId(), id);
  return NextResponse.json({ ok: true });
}

const quick = z.object({ status: z.enum(["unsubmitted", "submitted", "reimbursed"]).optional(), reimbursable: z.boolean().optional() });

/** Small changes from the swipe actions on the list. */
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const parsed = quick.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid data" }, { status: 400 });
  if (!quickUpdate(await currentUserId(), id, parsed.data)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
