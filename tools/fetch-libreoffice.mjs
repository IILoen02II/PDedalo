// Prepara lib/libreoffice/ a partir del paquete npm fijado en lib/INTEGRITY.json (sección
// "libreoffice"). El motor ocupa unos 240 MB y soffice.wasm supera el límite de archivo de
// GitHub, así que no se versiona: este script lo reconstruye de forma verificable.
//
// Uso: node tools/fetch-libreoffice.mjs [paquete.tgz]
//   Sin argumento descarga el tarball del registro npm (única conexión de red; la extensión
//   no descarga nada). Con argumento usa un .tgz ya descargado con `npm pack`.
//
// Comprueba el SHA-256 del tarball y de cada original, aplica los parches documentados
// (exactamente una sustitución cada uno) y comprueba el SHA-256 de cada derivado.
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const { libreoffice: spec } = JSON.parse(await readFile(path.join(root, 'lib/INTEGRITY.json'), 'utf8'));
const sha256 = data => createHash('sha256').update(data).digest('hex');

async function tarball(source) {
  if (source) return readFile(source);
  const response = await fetch(spec.tarball);
  if (!response.ok) throw new Error(`Descarga fallida: ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

// Lector mínimo de tar (ustar): solo archivos normales con nombre en las cabeceras.
function untar(buffer) {
  const files = new Map();
  for (let offset = 0; offset + 512 <= buffer.length;) {
    const header = buffer.subarray(offset, offset + 512);
    if (header.every(byte => byte === 0)) break;
    const field = (start, length) => header.subarray(start, start + length).toString('utf8').replace(/\0.*$/s, '');
    const size = Number.parseInt(field(124, 12).trim() || '0', 8);
    const prefix = field(345, 155), name = prefix ? `${prefix}/${field(0, 100)}` : field(0, 100);
    const type = field(156, 1) || '0';
    if (type === '0') files.set(name, buffer.subarray(offset + 512, offset + 512 + size));
    offset += 512 + Math.ceil(size / 512) * 512;
  }
  return files;
}

const source = process.argv[2] ? path.resolve(process.argv[2]) : null;
const packed = await tarball(source);
if (sha256(packed) !== spec.tarballSha256) throw new Error('SHA-256 del tarball no coincide');
const entries = untar(gunzipSync(packed));
const output = path.join(root, 'lib/libreoffice');
const staging = `${output}.tmp`;
await rm(staging, { recursive: true, force: true });
await mkdir(staging, { recursive: true });
for (const item of spec.files) {
  const original = entries.get(`package/${item.originalFile}`);
  if (!original) throw new Error(`Falta en el paquete: ${item.originalFile}`);
  if (sha256(original) !== item.originalSha256) throw new Error(`SHA-256 del original no coincide: ${item.originalFile}`);
  let data = original;
  if (item.patch) {
    const text = original.toString('utf8');
    if (text.split(item.patch.from).length !== 2) throw new Error(`Parche no aplicable a ${item.originalFile}`);
    data = Buffer.from(text.replace(item.patch.from, item.patch.to), 'utf8');
  }
  if (sha256(data) !== item.sha256) throw new Error(`SHA-256 del derivado no coincide: ${item.file}`);
  await writeFile(path.join(staging, path.basename(item.file)), data);
}
await rm(output, { recursive: true, force: true });
await rename(staging, output);
console.log(`Motor LibreOffice ${spec.version} preparado en lib/libreoffice (${spec.files.length} archivos verificados).`);
