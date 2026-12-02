import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
const root = fileURLToPath(new URL('../', import.meta.url));
const lock = JSON.parse(fs.readFileSync(path.join(root, 'lib/INTEGRITY.json')));
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json')));
for (const size of [16, 32, 48, 128]) {
  const ref = `assets/icons/icon-${size}.png`;
  if (manifest.icons[size] !== ref || manifest.action.default_icon[size] !== ref) throw new Error('Icono no configurado');
  const bytes = fs.readFileSync(path.join(root, ref));
  if (bytes.readUInt32BE(16) !== size || bytes.readUInt32BE(20) !== size) throw new Error('Tamaño de icono incorrecto');
}
const identity = fs.readFileSync(path.join(root, 'assets/identity.css'), 'utf8');
for (const [file, type] of [['space-grotesk.woff2', 'font/woff2'], ['space-mono.woff2', 'font/woff2'],
  ['space-mono-bold.woff2', 'font/woff2'], ['icons/icon-128.png', 'image/png']]) {
  const data = fs.readFileSync(path.join(root, 'assets', file)).toString('base64');
  if (!identity.includes(`data:${type};base64,${data}`)) throw new Error('Ejecuta node tools/build-identity.mjs para actualizar assets/identity.css');
}
const dynamicCall = /\b(?:eval|Function)\s*(?:\/\*[\s\S]*?\*\/\s*)*\(|\[\s*['"](?:eval|Function)['"]\s*\]\s*\(/;
for (const dir of ['js', 'lib', 'batch']) {
  for (const name of fs.readdirSync(path.join(root, dir), { recursive: true })) {
    if (!/\.(?:js|mjs|cjs)$/i.test(name)) continue;
    const file = path.join(root, dir, name);
    if (dynamicCall.test(fs.readFileSync(file, 'utf8'))) throw new Error(`Posible llamada a código dinámico: ${file}`);
  }
}
for (const item of lock.packages) {
  const hash = crypto.createHash('sha256').update(fs.readFileSync(path.join(root, item.file))).digest('hex');
  if (hash !== item.sha256) throw new Error(`Distribución alterada: ${item.file}`);
  if (!fs.existsSync(path.join(root, item.licenseFile))) throw new Error(`Falta licencia: ${item.name}`);
}
for (const dir of ['js', 'batch']) {
  for (const name of fs.readdirSync(path.join(root, dir))) {
    if (!name.endsWith('.js')) continue;
    const result = spawnSync(process.execPath, ['--check', path.join(root, dir, name)], { encoding: 'utf8' });
    if (result.status !== 0) throw new Error(result.stderr);
  }
}
for (const file of ['popup.html', 'tool.html', 'preview.html', 'organizar.html', 'componer.html', 'batch/batch.html']) {
  const html = fs.readFileSync(path.join(root, file), 'utf8');
  for (const [, ref] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    if (/^(https?:|\/\/|javascript:)/i.test(ref) || !fs.existsSync(path.join(root, path.dirname(file), ref.split('#')[0]))) throw new Error(`Referencia no local o ausente: ${ref}`);
  }
  if (/<script(?![^>]*\bsrc=)[^>]*>/i.test(html) || /\son\w+=/i.test(html)) throw new Error(`JavaScript inline: ${file}`);
}
console.log(`Verificados: hashes y licencias de ${lock.packages.length} archivos de distribución, sintaxis, referencias HTML locales y búsqueda de llamadas directas a código dinámico en js/, lib/ y batch/.`);
