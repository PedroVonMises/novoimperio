/**
 * Gera as versões WebP (grande e pequena) das fotos usadas no site.
 * Uso: node scripts/optimize-images.mjs
 *
 * /assets/ é servido com cache imutável de um ano: ao trocar uma foto já
 * publicada, aumente VERSION em vez de sobrescrever o arquivo existente.
 */
import { readdirSync } from 'node:fs';
import sharp from 'sharp';

const VERSION = 'v2';
const dir = 'public/assets/cinema/';

const jobs = readdirSync(dir).flatMap((file) => {
  const base = file.replace(/\.jpe?g$/, '');
  if (base === file) return [];
  const [full, small] = file.startsWith('news-') ? [1200, 640] : [840, 580];
  return [
    [file, `${base}-${VERSION}.webp`, full],
    [file, `${base}-${VERSION}-sm.webp`, small],
  ];
});
jobs.push(
  ['ala13.jpeg', `hero-${VERSION}.webp`, 1440],
  ['ala13.jpeg', `hero-${VERSION}-sm.webp`, 768],
);

await Promise.all(
  jobs.map(async ([source, output, width]) => {
    const info = await sharp(dir + source)
      .rotate()
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: 78 })
      .toFile(dir + output);
    console.log(output, `${info.width}px`, `${Math.round(info.size / 1024)} KB`);
  }),
);
