/** The app mark: monogram R, receipt zigzag and a green check. Master copy lives in design/logo/logo.svg. */
export function Logo({ size = 56, className = "" }: { size?: number; className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width={size} height={size} role="img" aria-label="Receipts & Mileage" className={className}>
      <rect x="8" y="8" width="496" height="496" rx="112" fill="#faf7f4" stroke="#e4e0db" strokeWidth="12" />
      <path d="M148 80h130c58 0 96 36 96 88 0 40-24 70-60 82l70 94h-62l-60-84h-52v84h-62z" fill="#111111" />
      <path d="M210 132h62c28 0 46 16 46 38s-18 38-46 38h-62z" fill="#faf7f4" />
      <path d="M148 400l30 22 30-22 30 22 30-22 30 22 30-22v30l-30 22-30-22-30 22-30-22-30 22-30-22z" fill="#e3a67c" />
      <circle cx="392" cy="150" r="34" fill="#1e6b4a" />
      <path d="M376 150l12 12 22-26" fill="none" stroke="#faf7f4" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
