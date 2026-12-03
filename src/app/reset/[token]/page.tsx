import { ResetForm, LinkProblem } from "@/components/AuthForms";
import { lookupToken } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const t = lookupToken(token, "reset");
  if (!t?.email) return <LinkProblem message="This reset link has expired or was already used. Ask your admin for a new one." />;
  return <ResetForm token={token} email={t.email} />;
}
