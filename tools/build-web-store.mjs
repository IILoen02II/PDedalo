import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildExtension } from './build-extension.mjs';

const JSZip = createRequire(import.meta.url)('../lib/jszip/vendor.js');
const root = fileURLToPath(new URL('../', import.meta.url));
const builds = path.join(root, '.build');
await mkdir(builds, { recursive: true });
const output = await mkdtemp(path.join(builds, 'pdedalo-web-store-'));
const distribution = await buildExtension(output);
const manifest = JSON.parse(await readFile(path.join(distribution, 'manifest.json'), 'utf8'));
assert.equal(manifest.manifest_version, 3);
assert.equal(manifest.name, 'PDedalo');
assert.ok(manifest.description.trim() && manifest.description.length <= 132);
assert.deepEqual(manifest.permissions, ['storage']);
assert.equal(manifest.host_permissions, undefined);
assert.equal(manifest.optional_permissions, undefined);
assert.equal(manifest.optional_host_permissions, undefined);
assert.match(manifest.content_security_policy.extension_pages, /(?:^|;\s*)connect-src 'none';/);

const files = new Map();
const zip = new JSZip();
for (const entry of await readdir(distribution, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue;
  const source = path.join(entry.parentPath, entry.name);
  const name = path.relative(distribution, source).split(path.sep).join('/');
  if (name === 'assets/README.md') continue;
  assert.doesNotMatch(name, /(?:^|\/)(?:\.[^/]+|dev|tests|tools|docs|license\.local\.json)(?:\/|$)|\.(?:docx?|pdf|zip|bak|key|pem|pfx|p12)$/i);
  assert.doesNotMatch(name, /^pro\/|^README(?:\.es)?\.md$|(?:^|\/)(?:checkout|license-(?:client|config))\.[^/]+$/i);
  const bytes = await readFile(source);
  if (/\.(?:html|css|m?js|json|md)$/i.test(name)) {
    assert.doesNotMatch(bytes.toString('utf8'), /lemon\s*squeezy|pay\s*pal|\bcheckout\b|pdedalo-license|pro-panel|pro-toggle|license_key/i, name);
  }
  files.set(name, bytes);
  zip.file(name, bytes, { createFolders: false });
}
assert.ok(files.has('manifest.json'));
for (const reference of [
  ...Object.values(manifest.icons), ...Object.values(manifest.action.default_icon),
  manifest.action.default_popup, manifest.background.service_worker
]) assert.ok(files.has(reference), reference);
for (const [name, bytes] of files) {
  if (!name.endsWith('.html')) continue;
  for (const [, reference] of bytes.toString('utf8').matchAll(/\b(?:src|href)="([^"]+)"/g)) {
    const resolved = path.posix.join(path.posix.dirname(name), reference.split(/[?#]/)[0]);
    assert.ok(files.has(resolved), `${name}: ${reference}`);
  }
}
const integrity = JSON.parse(files.get('lib/INTEGRITY.json'));
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
for (const { file, sha256, licenseFile } of integrity.packages) {
  assert.equal(digest(files.get(file)), sha256, file);
  assert.ok(files.has(licenseFile), licenseFile);
}
assert.ok(files.has('batch/batch.html'));

const archive = path.join(output, `PDedalo ${manifest.version} - Chrome Web Store.zip`);
await writeFile(archive, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));
const archiveBytes = await readFile(archive);
const extracted = await JSZip.loadAsync(archiveBytes, { checkCRC32: true });
assert.deepEqual(Object.keys(extracted.files).sort(), [...files.keys()].sort());
const extension = path.join(output, 'Extraido');
for (const [name, original] of files) {
  const bytes = await extracted.file(name).async('nodebuffer');
  assert.deepEqual(bytes, original, name);
  const target = path.join(extension, name);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, bytes);
}
console.log(JSON.stringify({ archive, extension, files: files.size, sha256: digest(archiveBytes) }, null, 2));
