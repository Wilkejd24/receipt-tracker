import { redirect } from "next/navigation";
import { LoginForm } from "@/components/AuthForms";
import { needsSetup } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default function Page() {
  if (needsSetup()) redirect("/setup");
  return <LoginForm />;
}
