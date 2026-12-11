import { redirect } from "next/navigation";
import BottomNav from "@/components/BottomNav";
import UploadQueueSync from "@/components/UploadQueueSync";
import Walkthrough from "@/components/Walkthrough";
import { currentUser } from "@/lib/api";
import { getSettings } from "@/lib/settings";
import { storageStatus } from "@/lib/storage";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // Re-check against the database on every page: a removed or disabled person, or one whose password was
  // changed elsewhere, is sent to sign in again.
  const user = await currentUser();
  if (!user) redirect("/login");
  const storage = user.role === "admin" ? storageStatus() : { risk: false, message: "" };
  return (
    <div className="mx-auto max-w-xl px-4 pb-28 pt-6">
      {storage.risk && (
        <p role="alert" className="alert alert-error mb-4">
          <b>Your data is not being saved.</b> {storage.message} In Railway, add a Volume to this service with mount path <code>/data</code>.
        </p>
      )}
      <UploadQueueSync userId={user.id}>
        {children}
        <BottomNav />
      </UploadQueueSync>
      <Walkthrough auto={!getSettings(user.id).tourDoneAt} />
    </div>
  );
}
