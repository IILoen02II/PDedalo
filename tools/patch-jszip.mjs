import fs from 'node:fs';
import { createHash } from 'node:crypto';

const { packages } = JSON.parse(fs.readFileSync(new URL('../lib/INTEGRITY.json', import.meta.url)));
const spec = packages.find(item => item.name === 'jszip');
const [input, output] = process.argv.slice(2);
if (!input || !output) throw new Error('Uso: node tools/patch-jszip.mjs <original dist/jszip.js> <derivado>');
const hash = data => createHash('sha256').update(data).digest('hex');
const original = fs.readFileSync(input);
if (hash(original) !== spec.originalSha256) throw new Error('SHA-256 del original no coincide');
const source = original.toString('utf8');
const before = 'callback = new Function("" + callback);';
if (source.split(before).length !== 2) throw new Error('No se encontró exactamente una rama de callbacks de texto');
const derived = source
  .replace('// Callback can either be a function or a string', '// PDedalo: only function callbacks are supported.')
  .replace(before, 'throw new TypeError("Callback must be a function");');
if (hash(derived) !== spec.sha256) throw new Error('SHA-256 del derivado no coincide');
fs.writeFileSync(output, derived);
