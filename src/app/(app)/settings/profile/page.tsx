import { redirect } from "next/navigation";
import ProfileForm from "@/components/ProfileForm";
import { SubPage } from "@/components/SettingsRow";
import { currentUser } from "@/lib/api";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const me = await currentUser();
  if (!me) redirect("/login");
  const s = getSettings(me.id);
  return (
    <SubPage title="Profile">
      <ProfileForm initial={{ displayName: s.displayName ?? "", roleTitle: s.roleTitle ?? "" }} />
    </SubPage>
  );
}
