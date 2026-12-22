// Genera assets/identity.css: fuentes, logotipo, iconos y grano como datos locales.
// La CSP de la extensión solo admite imágenes y fuentes data: o blob:, y todo debe funcionar sin internet.
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';

const assets = new URL('../assets/', import.meta.url);
const fonts = [
  ['Familjen Grotesk', 'familjen-grotesk', 'normal', '400 700'],
  ['Familjen Grotesk', 'familjen-grotesk-italic', 'italic', '400 700'],
  ['Poppins', 'poppins-400', 'normal', '400'],
  ['Poppins', 'poppins-500', 'normal', '500'],
  ['Poppins', 'poppins-600', 'normal', '600']
];

// Mosaico de puntos de 1 px sobre transparente. La semilla fija da siempre el mismo archivo.
function grain([r, g, b], alphas) {
  const side = 256, rows = Buffer.alloc((side + 1) * side);
  let seed = 20261222;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  for (let n = 0; n < side * side * .016; n++) {
    rows[Math.floor(random() * side) * (side + 1) + 1 + Math.floor(random() * side)] = 1 + Math.floor(random() * alphas.length);
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]), size = Buffer.alloc(4), sum = Buffer.alloc(4);
    size.writeUInt32BE(data.length);
    sum.writeUInt32BE(crc32(body));
    return Buffer.concat([size, body, sum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(side, 0);
  header.writeUInt32BE(side, 4);
  header.set([8, 3], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header),
    chunk('PLTE', Buffer.from([0, 0, 0, ...alphas.flatMap(() => [r, g, b])])),
    chunk('tRNS', Buffer.from([0, ...alphas])), chunk('IDAT', deflateSync(rows, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const svgUrl = text => `url("data:image/svg+xml,${text.trim().replace(/ (?:width|height)="\d+"/g, '')
  .replace(/"/g, "'").replace(/[<>#%]/g, encodeURIComponent)}")`;
const pngUrl = bytes => `url(data:image/png;base64,${bytes.toString('base64')})`;

export async function buildIdentity() {
  const faces = await Promise.all(fonts.map(async ([family, file, style, weight]) => {
    const bytes = await readFile(new URL(`fonts/${file}.woff2`, assets));
    return `@font-face { font-family: "${family}"; font-style: ${style}; font-weight: ${weight}; font-display: block; src: url(data:font/woff2;base64,${bytes.toString('base64')}) format("woff2"); }`;
  }));
  const names = (await readdir(new URL('symbols/', assets))).filter(name => name.endsWith('.svg')).sort();
  const icons = await Promise.all(names.map(async name =>
    `  --icon-${name.slice(0, -4)}: ${svgUrl(await readFile(new URL('symbols/' + name, assets), 'utf8'))};`));
  return `/* Generado por tools/build-identity.mjs a partir de assets/. */
${faces.join('\n')}
:root {
  --brand-mark: ${svgUrl(await readFile(new URL('brand-mark.svg', assets), 'utf8'))};
${icons.join('\n')}
  --grain-light: ${pngUrl(grain([74, 60, 28], [44, 62, 88]))};
  --grain-dark: ${pngUrl(grain([244, 239, 217], [16, 26, 40]))};
}
`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await writeFile(new URL('identity.css', assets), await buildIdentity());
}
