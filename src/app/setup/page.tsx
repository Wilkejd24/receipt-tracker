import { redirect } from "next/navigation";
import { SetupForm } from "@/components/AuthForms";
import { needsSetup } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default function Page() {
  if (!needsSetup()) redirect("/login");
  return <SetupForm needsCode={(process.env.APP_PASSWORD ?? "").length > 0} />;
}
