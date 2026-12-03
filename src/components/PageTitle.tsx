import Link from "next/link";
import { Logo } from "./Logo";

/** Page heading with the app logo beside it (the logo links Home). */
export default function PageTitle({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <Link href="/" aria-label="Home" className="shrink-0"><Logo size={36} /></Link>
      <h1 className="page-title min-w-0">{children}</h1>
    </div>
  );
}
