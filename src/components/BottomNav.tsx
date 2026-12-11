"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CarIcon, HomeIcon, PieIcon, ReceiptIcon } from "./Icons";
import QuickCapture from "./QuickCapture";

type Item = { href: string; label: string; Icon: () => React.JSX.Element };
const left: Item[] = [
  { href: "/", label: "Home", Icon: HomeIcon },
  { href: "/expenses", label: "Expenses", Icon: ReceiptIcon },
];
const right: Item[] = [
  { href: "/spending", label: "Spending", Icon: PieIcon },
  { href: "/mileage", label: "Mileage", Icon: CarIcon },
];

/** Home · Expenses · [+] · Spending · Mileage. Settings is the gear on Home. */
export default function BottomNav() {
  const path = usePathname();
  const tab = ({ href, label, Icon }: Item) => {
    const active = href === "/" ? path === "/" : path.startsWith(href);
    return (
      <li key={href} className="flex-1">
        <Link
          href={href}
          aria-current={active ? "page" : undefined}
          className={`flex min-h-[56px] flex-col items-center justify-center gap-1 text-xs font-semibold transition ${active ? "text-terracotta-dark" : "text-slate-500 hover:text-ink"}`}
        >
          <span className={active ? "[&_svg]:stroke-[2.2]" : ""}><Icon /></span>
          {label}
        </Link>
      </li>
    );
  };
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 border-t border-espresso/10 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <ul className="mx-auto flex max-w-xl items-center">
        {left.map(tab)}
        <li className="flex flex-1 justify-center"><QuickCapture /></li>
        {right.map(tab)}
      </ul>
    </nav>
  );
}
