import { redirect } from "next/navigation";
import PasswordCard from "@/components/PasswordCard";
import { SubPage } from "@/components/SettingsRow";
import { currentUser } from "@/lib/api";

export const dynamic = "force-dynamic";

export default async function PasswordPage() {
  const me = await currentUser();
  if (!me) redirect("/login");
  return (
    <SubPage title="Change password">
      <PasswordCard email={me.email} />
    </SubPage>
  );
}
