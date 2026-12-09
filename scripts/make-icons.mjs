// Regenerates the PWA icons: node scripts/make-icons.mjs
import sharp from "sharp";
import fs from "node:fs";

// Icon B: a Porcelain receipt slip with a torn edge on Charcoal, the Christ Community shield in Terracotta stamped
// at the top and two total lines below. Same artwork as src/components/Logo.tsx (there on a 64 grid, here x8).
// `pad` keeps the artwork inside the "safe zone" for maskable icons. Full-bleed square: iOS and Android round the
// corners themselves.
const SHIELD =
  "M203.697 208.030C169.417 208.030 141.628 235.820 141.628 270.100C141.628 301.779 165.365 327.896 196.018 331.681L196.018 277.779L154.425 277.779L154.425 262.422L196.018 262.422L196.018 220.828L211.376 220.828L211.376 262.422L211.376 277.779L211.376 331.681C242.030 327.896 265.767 301.779 265.767 270.100L265.767 208.030L203.697 208.030M224.174 262.421H252.969V277.779H224.174Z";
const svg = (pad) => {
  const s = 512, inner = s - 2 * pad, k = inner / 512;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">
  <rect width="${s}" height="${s}" fill="#302f2e"/>
  <g transform="translate(${pad} ${pad}) scale(${k})">
    <path d="M136 80h240v336l-40-28-40 28-40-28-40 28-40-28-40 28z" fill="#f7f3eb"/>
    <svg x="200" y="120" width="112" height="112" viewBox="141.628 208.030 124.140 123.651"><path d="${SHIELD}" fill="#be6f42"/></svg>
    <path d="M176 280h160M176 324h104" stroke="#302f2e" stroke-width="21" stroke-linecap="round"/>
  </g></svg>`);
};
fs.mkdirSync("public/icons", { recursive: true });
const out = [
  ["icon-192.png", 192, 0], ["icon-512.png", 512, 0],
  ["icon-maskable-512.png", 512, 70], // Android crops to a shape, so more padding
  ["apple-touch-icon.png", 180, 0],   // iOS rounds the corners itself; must be opaque
];
for (const [name, size, pad] of out) await sharp(svg(pad)).resize(size, size).png().toFile(`public/icons/${name}`);
console.log("icons written");
