// Regenerates the PWA icons: node scripts/make-icons.mjs
import sharp from "sharp";
import fs from "node:fs";

// Monogram "R" with a peach receipt zigzag and a green check badge on warm paper. `pad` keeps the artwork inside the
// "safe zone" for maskable icons. Full-bleed square: iOS and Android round the corners themselves.
const svg = (pad) => {
  const s = 512, inner = s - 2 * pad, k = inner / 512;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">
  <rect width="${s}" height="${s}" fill="#faf7f4"/>
  <g transform="translate(${pad} ${pad}) scale(${k})">
    <path d="M148 80h130c58 0 96 36 96 88 0 40-24 70-60 82l70 94h-62l-60-84h-52v84h-62z" fill="#111111"/>
    <path d="M210 132h62c28 0 46 16 46 38s-18 38-46 38h-62z" fill="#faf7f4"/>
    <path d="M148 400l30 22 30-22 30 22 30-22 30 22 30-22v30l-30 22-30-22-30 22-30-22-30 22-30-22z" fill="#e3a67c"/>
    <circle cx="392" cy="150" r="34" fill="#1e6b4a"/>
    <path d="M376 150l12 12 22-26" fill="none" stroke="#faf7f4" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
  </g></svg>`);
};
fs.mkdirSync("public/icons", { recursive: true });
const out = [
  ["icon-192.png", 192, 40], ["icon-512.png", 512, 40],
  ["icon-maskable-512.png", 512, 110], // Android crops to a shape, so more padding
  ["apple-touch-icon.png", 180, 40],   // iOS rounds the corners itself; must be opaque
];
for (const [name, size, pad] of out) await sharp(svg(pad)).resize(size, size).png().toFile(`public/icons/${name}`);
console.log("icons written");
