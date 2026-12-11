import { redirect } from "next/navigation";
import ReportEmailsForm from "@/components/ReportEmailsForm";
import { SubPage } from "@/components/SettingsRow";
import { currentUser } from "@/lib/api";
import { emailAvailable } from "@/lib/email";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

/** Send reports to (fixed route: story 3's report sheet links here). */
export default async function ReportsPage() {
  const me = await currentUser();
  if (!me) redirect("/login");
  return (
    <SubPage title="Send reports to">
      <ReportEmailsForm initial={getSettings(me.id).reportEmails ?? ""} emailOn={emailAvailable()} />
    </SubPage>
  );
}
