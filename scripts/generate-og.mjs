// Generates public/og-image.png (1200x630) for social sharing cards.
// Run with: bun scripts/generate-og.mjs
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0b120f"/>
      <stop offset="0.55" stop-color="#122019"/>
      <stop offset="1" stop-color="#0a0f0d"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.86" cy="0.08" r="0.75">
      <stop offset="0" stop-color="#d7b36a" stop-opacity="0.32"/>
      <stop offset="0.55" stop-color="#d7b36a" stop-opacity="0.06"/>
      <stop offset="1" stop-color="#d7b36a" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="gold" cx="0.32" cy="0.26" r="0.8">
      <stop offset="0" stop-color="#f3d99c"/>
      <stop offset="0.55" stop-color="#d7b36a"/>
      <stop offset="1" stop-color="#8a6a2c"/>
    </radialGradient>
    <pattern id="dots" width="26" height="26" patternUnits="userSpaceOnUse">
      <circle cx="2" cy="2" r="1.4" fill="#ece0c6" fill-opacity="0.07"/>
    </pattern>
    <linearGradient id="arrow" x1="0" y1="1" x2="1" y2="0">
      <stop offset="0" stop-color="#d7b36a" stop-opacity="0.15"/>
      <stop offset="1" stop-color="#f1d58f" stop-opacity="0.95"/>
    </linearGradient>
    <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="18" stdDeviation="22" flood-color="#000000" flood-opacity="0.45"/>
    </filter>
  </defs>

  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect width="1200" height="630" fill="url(#glow)"/>
  <rect width="600" height="360" fill="url(#dots)" opacity="0.8"/>
  <rect x="18" y="18" width="1164" height="594" rx="26" fill="none" stroke="#d7b36a" stroke-opacity="0.28" stroke-width="2"/>

  <!-- Brand row -->
  <g transform="translate(76, 62)">
    <circle cx="34" cy="34" r="34" fill="url(#gold)"/>
    <circle cx="34" cy="34" r="34" fill="none" stroke="#fff5df" stroke-opacity="0.35" stroke-width="2"/>
    <text x="34" y="47" text-anchor="middle" font-family="Segoe UI Symbol, DejaVu Sans, Georgia, serif" font-size="46" fill="#20180a">♞</text>
    <text x="86" y="30" font-family="Georgia, 'Times New Roman', serif" font-size="32" font-weight="700" fill="#f7f1e3">En <tspan font-style="italic" font-weight="400" fill="#e2c07d">Passant</tspan></text>
    <text x="87" y="52" font-family="Arial, Helvetica, sans-serif" font-size="11" font-weight="700" letter-spacing="3.2" fill="#b9b09a">THE CHESS ATELIER</text>
  </g>

  <!-- Headline -->
  <text x="76" y="224" font-family="Arial, Helvetica, sans-serif" font-size="12" font-weight="700" letter-spacing="3.4" fill="#d7b36a">PLAY · REVIEW · STUDY</text>
  <text x="72" y="322" font-family="Georgia, 'Times New Roman', serif" font-size="82" font-weight="700" fill="#f7f1e3" letter-spacing="-2">Play with intent.</text>
  <text x="72" y="410" font-family="Georgia, 'Times New Roman', serif" font-size="82" font-weight="400" font-style="italic" fill="#e2c07d" letter-spacing="-2">Study with a plan.</text>
  <text x="76" y="462" font-family="Arial, Helvetica, sans-serif" font-size="21" fill="#c3c7b9">Spar with Stockfish. Review every move. Master openings.</text>
  <text x="76" y="492" font-family="Arial, Helvetica, sans-serif" font-size="21" fill="#c3c7b9">Turn your mistakes into drills — all in one calm studio.</text>

  <!-- CTA pills -->
  <g transform="translate(76, 532)">
    <rect width="214" height="46" rx="23" fill="url(#gold)"/>
    <text x="107" y="29" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="16" font-weight="700" fill="#20180a">Play free at enpassant.app</text>
  </g>
  <g transform="translate(306, 532)">
    <rect width="138" height="46" rx="23" fill="none" stroke="#d7b36a" stroke-opacity="0.45" stroke-width="1.5"/>
    <text x="69" y="29" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="15" font-weight="600" fill="#e9e1cd">3,800+ openings</text>
  </g>

  <!-- Board illustration -->
  <g transform="translate(794, 128) rotate(-4 180 180)" filter="url(#shadow)">
    <rect x="-14" y="-14" width="388" height="388" rx="24" fill="#0a100d" stroke="#d7b36a" stroke-opacity="0.35" stroke-width="2"/>
    <g transform="translate(0, 0)">
      <!-- 6x6 stylised board, each square 60 -->
      <g>
        <rect x="0" y="0" width="60" height="60" fill="#ebe3cf"/><rect x="120" y="0" width="60" height="60" fill="#ebe3cf"/><rect x="240" y="0" width="60" height="60" fill="#ebe3cf"/>
        <rect x="60" y="0" width="60" height="60" fill="#6f8f5f"/><rect x="180" y="0" width="60" height="60" fill="#6f8f5f"/><rect x="300" y="0" width="60" height="60" fill="#6f8f5f"/>
        <rect x="0" y="60" width="60" height="60" fill="#6f8f5f"/><rect x="120" y="60" width="60" height="60" fill="#6f8f5f"/><rect x="240" y="60" width="60" height="60" fill="#6f8f5f"/>
        <rect x="60" y="60" width="60" height="60" fill="#ebe3cf"/><rect x="180" y="60" width="60" height="60" fill="#ebe3cf"/><rect x="300" y="60" width="60" height="60" fill="#ebe3cf"/>
        <rect x="0" y="120" width="60" height="60" fill="#ebe3cf"/><rect x="120" y="120" width="60" height="60" fill="#ebe3cf"/><rect x="240" y="120" width="60" height="60" fill="#ebe3cf"/>
        <rect x="60" y="120" width="60" height="60" fill="#6f8f5f"/><rect x="180" y="120" width="60" height="60" fill="#6f8f5f"/><rect x="300" y="120" width="60" height="60" fill="#6f8f5f"/>
        <rect x="0" y="180" width="60" height="60" fill="#6f8f5f"/><rect x="120" y="180" width="60" height="60" fill="#6f8f5f"/><rect x="240" y="180" width="60" height="60" fill="#6f8f5f"/>
        <rect x="60" y="180" width="60" height="60" fill="#ebe3cf"/><rect x="180" y="180" width="60" height="60" fill="#ebe3cf"/><rect x="300" y="180" width="60" height="60" fill="#ebe3cf"/>
        <rect x="0" y="240" width="60" height="60" fill="#ebe3cf"/><rect x="120" y="240" width="60" height="60" fill="#ebe3cf"/><rect x="240" y="240" width="60" height="60" fill="#ebe3cf"/>
        <rect x="60" y="240" width="60" height="60" fill="#6f8f5f"/><rect x="180" y="240" width="60" height="60" fill="#6f8f5f"/><rect x="300" y="240" width="60" height="60" fill="#6f8f5f"/>
        <rect x="0" y="300" width="60" height="60" fill="#6f8f5f"/><rect x="120" y="300" width="60" height="60" fill="#6f8f5f"/><rect x="240" y="300" width="60" height="60" fill="#6f8f5f"/>
        <rect x="60" y="300" width="60" height="60" fill="#ebe3cf"/><rect x="180" y="300" width="60" height="60" fill="#ebe3cf"/><rect x="300" y="300" width="60" height="60" fill="#ebe3cf"/>
      </g>
      <!-- highlight last move -->
      <rect x="120" y="240" width="60" height="60" fill="#d7b36a" fill-opacity="0.5"/>
      <rect x="180" y="180" width="60" height="60" fill="#d7b36a" fill-opacity="0.5"/>
      <!-- best move arrow -->
      <line x1="152" y1="272" x2="202" y2="218" stroke="url(#arrow)" stroke-width="12" stroke-linecap="round"/>
      <polygon points="214,204 196,206 208,224" fill="#f1d58f"/>
      <!-- pieces -->
      <g font-family="Segoe UI Symbol, DejaVu Sans, sans-serif" text-anchor="middle">
        <text x="270" y="70" font-size="46" fill="#1a211b">♜</text>
        <text x="330" y="70" font-size="48" fill="#1a211b">♚</text>
        <text x="210" y="130" font-size="44" fill="#1a211b">♟</text>
        <text x="330" y="190" font-size="52" fill="#f6f0e2" stroke="#1a211b" stroke-width="1.5">♞</text>
        <text x="90" y="250" font-size="44" fill="#1a211b">♟</text>
        <text x="270" y="250" font-size="46" fill="#f6f0e2" stroke="#1a211b" stroke-width="1.5">♛</text>
        <text x="150" y="310" font-size="42" fill="#f6f0e2" stroke="#1a211b" stroke-width="1.5">♙</text>
        <text x="90" y="370" font-size="46" fill="#f6f0e2" stroke="#1a211b" stroke-width="1.5">♖</text>
        <text x="270" y="370" font-size="48" fill="#f6f0e2" stroke="#1a211b" stroke-width="1.5">♔</text>
        <text x="330" y="370" font-size="40" fill="#f6f0e2" stroke="#1a211b" stroke-width="1.5">♙</text>
      </g>
    </g>
  </g>
</svg>
`;

const out = join(root, 'public', 'og-image.png');
await sharp(Buffer.from(svg)).png().toFile(out);
const meta = await sharp(out).metadata();
console.log(`Wrote ${out} (${meta.width}x${meta.height})`);
