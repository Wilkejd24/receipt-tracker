/**
 * The app mark: a receipt slip with a torn edge, the Christ Community shield stamped where a store's logo would
 * print, on Charcoal (icon B). The same artwork makes the Home Screen icons in scripts/make-icons.mjs.
 */
export const SHIELD_PATH =
  "M203.697 208.030C169.417 208.030 141.628 235.820 141.628 270.100C141.628 301.779 165.365 327.896 196.018 331.681L196.018 277.779L154.425 277.779L154.425 262.422L196.018 262.422L196.018 220.828L211.376 220.828L211.376 262.422L211.376 277.779L211.376 331.681C242.030 327.896 265.767 301.779 265.767 270.100L265.767 208.030L203.697 208.030M224.174 262.421H252.969V277.779H224.174Z";
export const SHIELD_VIEWBOX = "141.628 208.030 124.140 123.651";

export function Logo({ size = 56, className = "" }: { size?: number; className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width={size} height={size} role="img" aria-label="Receipts & Mileage" className={className}>
      <rect width="64" height="64" rx="14" fill="#302f2e" />
      <path d="M17 10h30v42l-5-3.5-5 3.5-5-3.5-5 3.5-5-3.5-5 3.5z" fill="#f7f3eb" />
      <svg x="25" y="15" width="14" height="14" viewBox={SHIELD_VIEWBOX}><path d={SHIELD_PATH} fill="#be6f42" /></svg>
      <path d="M22 35h20M22 40.5h13" stroke="#302f2e" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

/** The church's shield symbol alone, in Terracotta: a graphic device, never an icon. */
export function ShieldSymbol({ className = "" }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox={SHIELD_VIEWBOX} className={className} aria-hidden="true">
      <path d={SHIELD_PATH} fill="#be6f42" />
    </svg>
  );
}
