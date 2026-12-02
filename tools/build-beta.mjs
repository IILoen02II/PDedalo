import { createRequire } from 'node:module';
import { copyFile, mkdir, mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildExtension } from './build-extension.mjs';

const require = createRequire(import.meta.url);
const JSZip = require('../lib/jszip/vendor.js');
const root = fileURLToPath(new URL('../', import.meta.url));
const builds = process.argv[2] ? path.resolve(process.argv[2]) : path.join(root, '.build');
await mkdir(builds, { recursive: true });
const output = await mkdtemp(path.join(builds, 'pdedalo-beta-'));
const distribution = await buildExtension(path.join(output, 'build'));
const packageRoot = path.join(output, 'Extraido');
const extension = path.join(packageRoot, 'PDedalo Beta');
const examples = path.join(packageRoot, 'Ejemplos');
await mkdir(extension, { recursive: true });
await mkdir(examples);

const zip = new JSZip();
async function include(source, entry) {
  const target = path.join(packageRoot, entry);
  await mkdir(path.dirname(target), { recursive: true });
  await copyFile(source, target);
  zip.file(entry, await readFile(target));
}

const manifest = JSON.parse(await readFile(path.join(distribution, 'manifest.json'), 'utf8'));
manifest.name = 'PDedalo Beta';
manifest.version_name = `${manifest.version} Beta`;
manifest.action.default_title = 'PDedalo Beta';
await writeFile(path.join(distribution, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
for (const entry of await readdir(distribution, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue;
  const source = path.join(entry.parentPath, entry.name);
  const relative = path.relative(distribution, source).split(path.sep).join('/');
  await include(source, `PDedalo Beta/${relative}`);
}
await include(path.join(root, 'tools/beta-guide.md'), 'GUIA.md');
await include(path.join(root, 'tools/beta-checklist.md'), 'PRUEBAS.md');
const fixtures = {
  DOCX: ['01-simple-sintetico.docx', '02-tabla-imagen-lista-sintetico.docx'],
  PDF: ['A-sintetico.pdf', 'B-sintetico.pdf', 'C-sintetico.pdf', 'paginas-sintetico.pdf'],
  Imagenes: ['imagen-1-sintetico.png', 'imagen-2-sintetico.jpg', 'imagen-3-sintetico.png']
};
for (const [type, names] of Object.entries(fixtures)) {
  for (const name of names) await include(path.join(root, 'tests/fixtures', name), `Ejemplos/${type}/${name}`);
}
const archive = path.join(output, `PDedalo Beta ${manifest.version}.zip`);
await writeFile(archive, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));
console.log(archive);
console.log(extension);
