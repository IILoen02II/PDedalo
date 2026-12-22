import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { buildIdentity } from './build-identity.mjs';
import { TOOLS } from '../js/tools-list.js';
const root = fileURLToPath(new URL('../', import.meta.url));
const lock = JSON.parse(fs.readFileSync(path.join(root, 'lib/INTEGRITY.json')));
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json')));
for (const size of [16, 32, 48, 128]) {
  const ref = `assets/icons/icon-${size}.png`;
  if (manifest.icons[size] !== ref || manifest.action.default_icon[size] !== ref) throw new Error('Icono no configurado');
  const bytes = fs.readFileSync(path.join(root, ref));
  if (bytes.readUInt32BE(16) !== size || bytes.readUInt32BE(20) !== size) throw new Error('Tamaño de icono incorrecto');
}
const plain = text => text.replace(/\r\n/g, '\n');
if (plain(fs.readFileSync(path.join(root, 'assets/identity.css'), 'utf8')) !== plain(await buildIdentity())) {
  throw new Error('Ejecuta node tools/build-identity.mjs para actualizar assets/identity.css');
}
for (const { route, icon } of TOOLS) {
  if (!fs.existsSync(path.join(root, 'assets/symbols', icon + '.svg'))) throw new Error(`Falta el icono de ${route}`);
}
const dynamicCall = /\b(?:eval|Function)\s*(?:\/\*[\s\S]*?\*\/\s*)*\(|\[\s*['"](?:eval|Function)['"]\s*\]\s*\(/;
// lib/libreoffice usa new Function (Embind) y solo se carga en la página sandbox lo/sandbox.html.
const sandboxOnly = path.join(root, 'lib', 'libreoffice');
for (const dir of ['js', 'lib', 'batch', 'lo']) {
  for (const name of fs.readdirSync(path.join(root, dir), { recursive: true })) {
    if (!/\.(?:js|mjs|cjs)$/i.test(name) || path.join(root, dir, name).startsWith(sandboxOnly + path.sep)) continue;
    const file = path.join(root, dir, name);
    if (dynamicCall.test(fs.readFileSync(file, 'utf8'))) throw new Error(`Posible llamada a código dinámico: ${file}`);
  }
}
for (const item of lock.packages) {
  const hash = crypto.createHash('sha256').update(fs.readFileSync(path.join(root, item.file))).digest('hex');
  if (hash !== item.sha256) throw new Error(`Distribución alterada: ${item.file}`);
  if (!fs.existsSync(path.join(root, item.licenseFile))) throw new Error(`Falta licencia: ${item.name}`);
}
const engine = lock.libreoffice;
let engineState = 'ausente (node tools/fetch-libreoffice.mjs)';
if (fs.existsSync(sandboxOnly)) {
  for (const item of engine.files) {
    const hash = crypto.createHash('sha256').update(fs.readFileSync(path.join(root, item.file))).digest('hex');
    if (hash !== item.sha256) throw new Error(`Motor alterado: ${item.file}`);
  }
  engineState = `${engine.files.length} archivos verificados`;
}
for (const file of engine.notices) if (!fs.existsSync(path.join(root, file))) throw new Error(`Falta aviso de licencia: ${file}`);
if (!manifest.sandbox?.pages?.includes('lo/sandbox.html') || /unsafe-eval/.test(manifest.content_security_policy.extension_pages)) throw new Error('unsafe-eval solo se admite en la página sandbox del motor');
for (const dir of ['js', 'batch', 'lo']) {
  for (const name of fs.readdirSync(path.join(root, dir))) {
    if (!name.endsWith('.js')) continue;
    const result = spawnSync(process.execPath, ['--check', path.join(root, dir, name)], { encoding: 'utf8' });
    if (result.status !== 0) throw new Error(result.stderr);
  }
}
for (const file of ['popup.html', 'tool.html', 'preview.html', 'organizar.html', 'componer.html', 'aplicar.html', 'batch/batch.html', 'lo/sandbox.html']) {
  const html = fs.readFileSync(path.join(root, file), 'utf8');
  for (const [, ref] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    if (/^(https?:|\/\/|javascript:)/i.test(ref) || !fs.existsSync(path.join(root, path.dirname(file), ref.split(/[?#]/)[0]))) throw new Error(`Referencia no local o ausente: ${ref}`);
  }
  if (/<script(?![^>]*\bsrc=)[^>]*>/i.test(html) || /\son\w+=/i.test(html)) throw new Error(`JavaScript inline: ${file}`);
}
console.log(`Verificados: hashes y licencias de ${lock.packages.length} archivos de distribución, motor LibreOffice: ${engineState}, sintaxis, referencias HTML locales y búsqueda de llamadas directas a código dinámico en js/, lib/ y batch/.`);
