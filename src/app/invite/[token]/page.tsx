import { InviteForm, LinkProblem } from "@/components/AuthForms";
import { lookupToken } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const t = lookupToken(token, "invite");
  if (!t?.email) return <LinkProblem message="This invite link has expired or was already used. Ask your admin for a new one." />;
  return <InviteForm token={token} email={t.email} />;
}
