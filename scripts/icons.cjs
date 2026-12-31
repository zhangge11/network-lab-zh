// Optional design-time tool. The checked-in PNGs are used directly by the dependency-free build.
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
const out = path.join(__dirname, '../icons');
const svg = fs.readFileSync(path.join(__dirname, '../src/icon.svg'), 'utf8');
fs.mkdirSync(out, { recursive: true });
async function render(file, size, scale = 1) {
  // Full-bleed backgrounds for Apple and Android. Keep maskable artwork inside the safe circle.
  const delta = 256 * (1 - scale);
  const art = scale === 1 ? svg : svg.replace('rx="112"', 'rx="0"')
    .replace('<use ', `<use transform="translate(${delta} ${delta}) scale(${scale})" `);
  await sharp(Buffer.from(art), { density: 288 }).resize(size, size)
    .png({ compressionLevel: 9, palette: true, quality: 100, dither: 0 })
    .toFile(path.join(out, file + '.png'));
}
Promise.all([
  render('app-192', 192),
  render('app-512', 512),
  render('apple-touch-icon', 180, 0.9),
  render('maskable-512', 512, 0.79),
]).catch((error) => { console.error(error); process.exitCode = 1; });
