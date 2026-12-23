import { mkdirSync, readFileSync } from 'node:fs';
import sharp from 'sharp';

const svg = readFileSync('public/icons/icon.svg');
mkdirSync('public/icons', { recursive: true });

await sharp(svg).resize(192, 192).png().toFile('public/icons/icon-192.png');
await sharp(svg).resize(512, 512).png().toFile('public/icons/icon-512.png');

// Maskable version: the artwork stays inside the safe zone for Android adaptive icons.
const maskable = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#0b0f19"/>
  <rect x="64" y="64" width="384" height="384" rx="88" fill="#bdf264"/>
  <g fill="#0b0f19" transform="translate(256 256) scale(0.74) translate(-256 -256)">
    <circle cx="256" cy="190" r="56"/>
    <rect x="196" y="236" width="120" height="34" rx="17"/>
    <path d="M204 270h104l18 116H186z"/>
    <rect x="160" y="386" width="192" height="46" rx="20"/>
  </g>
</svg>`;
await sharp(Buffer.from(maskable)).resize(512, 512).png().toFile('public/icons/icon-maskable-512.png');

console.log('Icons written to public/icons');
