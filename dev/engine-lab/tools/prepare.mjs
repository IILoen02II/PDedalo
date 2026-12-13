// Prepara la extensión de laboratorio en .build/engine-lab/ext a partir del paquete npm extraído.
// Uso: node dev/engine-lab/tools/prepare.mjs <carpeta del paquete @matbee/libreoffice-converter>
import { copyFile, link, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../..');
const pkg = path.resolve(process.argv[2] ?? '');
const out = path.join(root, '.build/engine-lab/ext');
await rm(out, { recursive: true, force: true });
await mkdir(path.join(out, 'wasm'), { recursive: true });
await mkdir(path.join(out, 'dist'), { recursive: true });
for (const file of ['manifest.json', 'sandbox-lab.html', 'lab.js', 'worker-shim.js']) {
  await copyFile(path.join(here, '../extension', file), path.join(out, file));
}
for (const file of ['soffice.js', 'soffice.wasm', 'soffice.data', 'soffice.worker.js']) {
  // Enlace duro: evita duplicar unos 240 MB; si falla (otra unidad), se copia.
  await link(path.join(pkg, 'wasm', file), path.join(out, 'wasm', file)).catch(() => copyFile(path.join(pkg, 'wasm', file), path.join(out, 'wasm', file)));
}
for (const file of ['browser.js', 'browser.worker.global.js']) {
  await copyFile(path.join(pkg, 'dist', file), path.join(out, 'dist', file));
}
console.log(out);
