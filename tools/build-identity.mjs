import { readFile, writeFile } from 'node:fs/promises';

const assets = new URL('../assets/', import.meta.url);
const fonts = [
  ['Space Grotesk', 'space-grotesk', '400 700'],
  ['Space Mono', 'space-mono', '400'],
  ['Space Mono', 'space-mono-bold', '700']
];
const faces = await Promise.all(fonts.map(async ([family, file, weight]) => {
  const bytes = await readFile(new URL(file + '.woff2', assets));
  return `@font-face { font-family: "${family}"; font-style: normal; font-weight: ${weight}; font-display: swap; src: url(data:font/woff2;base64,${bytes.toString('base64')}) format("woff2"); }`;
}));
const mark = await readFile(new URL('icons/icon-128.png', assets));
// Datos locales para conservar img-src y font-src de la CSP en todas las copias.
const css = `/* Generado por tools/build-identity.mjs a partir de assets/. */\n${faces.join('\n')}\n.brand-mark { background-image: url(data:image/png;base64,${mark.toString('base64')}); }\n`;
await writeFile(new URL('identity.css', assets), css);
