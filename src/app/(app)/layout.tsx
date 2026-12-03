import BottomNav from "@/components/BottomNav";
import { storageStatus } from "@/lib/storage";

export const dynamic = "force-dynamic";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const storage = storageStatus();
  return (
    <div className="mx-auto max-w-xl px-4 pb-28 pt-6">
      {storage.risk && (
        <p role="alert" className="alert alert-error mb-4">
          <b>Your data is not being saved.</b> {storage.message} In Railway, add a Volume to this service with mount path <code>/data</code>, then set <code>DATA_DIR=/data</code>.
        </p>
      )}
      {children}
      <BottomNav />
    </div>
  );
}
