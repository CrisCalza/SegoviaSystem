// Generates the favicons from the company logo (src/assets/logo-segovia.png) into public/.
// Run with `pnpm --filter web favicons` after replacing the logo. Uses sharp (no Docker).
//
// Rules: the logo is never stretched or recolored; it keeps its proportions and gets a white margin
// (clear space) on a white square. Sizes larger than the source are skipped, so the logo is never
// upscaled; the largest icon uses the source size instead.
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = fileURLToPath(new URL('..', import.meta.url));
const source = `${root}src/assets/logo-segovia.png`;
const out = `${root}public/`;

const WANTED = [
  { name: 'favicon-16.png', size: 16 },
  { name: 'favicon-32.png', size: 32 },
  { name: 'favicon-48.png', size: 48 },
  { name: 'apple-touch-icon.png', size: 180 },
  { name: 'icon-192.png', size: 192 },
  { name: 'icon-512.png', size: 512 },
];
/** Clear space around the logo, as a fraction of the icon side. Small icons get less. */
const margin = (size) => (size <= 32 ? 0.04 : 0.08);

const meta = await sharp(source).metadata();
const sourceSide = Math.min(meta.width ?? 0, meta.height ?? 0);
console.log(`Logo: ${meta.width}×${meta.height}`);

for (const { name, size } of WANTED) {
  let side = size;
  let file = name;
  if (size > sourceSide) {
    side = sourceSide;
    file = name.replace(String(size), String(sourceSide));
    console.log(`${name}: the logo is ${sourceSide} px, writing ${file} instead (no upscaling)`);
  }
  const pad = Math.round(side * margin(side));
  const inner = side - pad * 2;
  await sharp(source)
    .resize(inner, inner, { fit: 'contain', background: '#ffffff', kernel: 'lanczos3' })
    .extend({ top: pad, bottom: pad, left: pad, right: pad, background: '#ffffff' })
    .flatten({ background: '#ffffff' })
    .png({ compressionLevel: 9 })
    .toFile(`${out}${file}`);
  console.log(`  ${file} (${side} px)`);
}
