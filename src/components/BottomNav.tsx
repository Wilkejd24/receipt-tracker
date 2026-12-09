"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CarIcon, GearIcon, HomeIcon, PieIcon, ReceiptIcon } from "./Icons";

const items = [
  { href: "/", label: "Home", Icon: HomeIcon },
  { href: "/expenses", label: "Expenses", Icon: ReceiptIcon },
  { href: "/spending", label: "Spending", Icon: PieIcon },
  { href: "/mileage", label: "Mileage", Icon: CarIcon },
  { href: "/settings", label: "Settings", Icon: GearIcon },
];

export default function BottomNav() {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-10 border-t border-espresso/10 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <ul className="mx-auto flex max-w-xl">
        {items.map(({ href, label, Icon }) => {
          const active = href === "/" ? path === "/" : path.startsWith(href);
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-[56px] flex-col items-center justify-center gap-1 font-mono text-[10px] uppercase tracking-[0.06em] transition ${active ? "text-terracotta-dark" : "text-slate-500 hover:text-ink"}`}
              >
                <span className={active ? "[&_svg]:stroke-[2.2]" : ""}><Icon /></span>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
