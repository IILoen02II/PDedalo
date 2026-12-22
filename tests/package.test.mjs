import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { runtime } from '../tools/build-extension.mjs';

const root = new URL('../', import.meta.url);
const inside = new Set(runtime);

test('paquete: cada import o script local de la extensión está en la lista de distribución', async () => {
  const missing = [];
  for (const file of runtime.filter(name => /\.(js|html)$/.test(name) && !name.startsWith('lib/'))) {
    const text = await readFile(new URL(file, root), 'utf8');
    const refs = file.endsWith('.html')
      ? [...text.matchAll(/<script[^>]+src="([^"]+)"/g)].map(match => match[1])
      : [...text.matchAll(/(?:from\s+|import\s+)['"](\.[^'"]+)['"]/g)].map(match => match[1]);
    for (const ref of refs) {
      if (/^https?:/.test(ref)) continue;
      const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), ref.split('?')[0]));
      if (!inside.has(target) && !target.startsWith('lib/')) missing.push(`${file} → ${target}`);
    }
  }
  assert.deepEqual(missing, []);
});
