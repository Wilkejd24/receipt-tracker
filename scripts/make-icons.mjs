// Regenerates the PWA icons: node scripts/make-icons.mjs
import sharp from "sharp";
import fs from "node:fs";

// A receipt with a zigzag bottom edge on a blue square. `pad` keeps the artwork inside the "safe zone" for maskable icons.
const svg = (pad) => {
  const s = 512, inner = s - 2 * pad, k = inner / 512;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">
  <rect width="${s}" height="${s}" fill="#1d4ed8"/>
  <g transform="translate(${pad} ${pad}) scale(${k})">
    <path d="M128 64h256v344l-32-24-32 24-32-24-32 24-32-24-32 24-32-24-32 24z" fill="#ffffff"/>
    <rect x="176" y="128" width="160" height="22" rx="11" fill="#1d4ed8"/>
    <rect x="176" y="184" width="160" height="22" rx="11" fill="#93a8f4"/>
    <rect x="176" y="240" width="96" height="22" rx="11" fill="#93a8f4"/>
    <path d="M176 318l24 24 48-52" fill="none" stroke="#16a34a" stroke-width="22" stroke-linecap="round" stroke-linejoin="round"/>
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
