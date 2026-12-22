import { createHash } from 'node:crypto';
import { copyFile, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
export const runtime = [
  'manifest.json', 'popup.html', 'tool.html', 'preview.html', 'organizar.html', 'componer.html', 'aplicar.html', 'styles.css', 'preview.css',
  'assets/README.md', 'assets/identity.css', 'assets/icons/icon-16.png', 'assets/icons/icon-32.png',
  'assets/icons/icon-48.png', 'assets/icons/icon-128.png',
  'assets/fonts/familjengrotesk-OFL.txt', 'assets/fonts/poppins-OFL.txt', 'assets/symbols/LICENSE.txt',
  'batch/batch.html', 'batch/batch.js', 'batch/config.js', 'batch/texts.js',
  'js/compose-config.js', 'js/pdf-compose.js', 'js/compose-ui.js',
  'js/batch-runner.js', 'js/bootstrap.js', 'js/config.js', 'js/engine.js', 'js/engine-classic.js', 'js/engine-lo.js',
  'js/docx-normalize.js', 'js/docx-pagerefs.js', 'lo/sandbox.html', 'lo/sandbox.js', 'lo/worker-shim.js', 'js/handoff.js', 'js/pdf.js', 'js/popup.js',
  'js/page-editor.js', 'js/page-order.js', 'js/pagination.js', 'js/pdf-operations.js', 'js/file-transfer.js', 'js/printing.js', 'js/receive-files.js', 'js/rendering.js',
  'js/texts.js', 'js/theme.js', 'js/poster.js', 'js/file-line.js', 'js/dropsheet.js', 'js/apply-config.js', 'js/apply-logic.js', 'js/apply-pdf.js', 'js/apply-ui.js', 'js/tools-list.js', 'js/tools-menu.js', 'js/ui.js', 'js/validation.js', 'js/work-guard.js', 'js/zip-check.js'
];

export async function buildExtension(outputParent, mode = 'distribution') {
  if (!['distribution', 'development'].includes(mode)) throw new Error('Modo no válido');
  await mkdir(outputParent, { recursive: true });
  const output = await mkdtemp(path.join(outputParent, `pdedalo-${mode}-`));
  const lock = JSON.parse(await readFile(path.join(root, 'lib/INTEGRITY.json'), 'utf8'));
  const notices = ['fast-png-MIT.txt', 'fflate-MIT.txt', 'pako-MIT.txt', 'setImmediate-MIT.txt'];
  // Motor LibreOffice (lib/libreoffice, fuera de Git): se exige y se comprueba su SHA-256.
  const engine = lock.libreoffice.files.map(item => item.file);
  for (const item of lock.libreoffice.files) {
    const data = await readFile(path.join(root, item.file)).catch(() => { throw new Error('Falta el motor LibreOffice: ejecuta node tools/fetch-libreoffice.mjs'); });
    if (createHash('sha256').update(data).digest('hex') !== item.sha256) throw new Error(`Motor alterado: ${item.file}`);
  }
  const files = new Set([...runtime, ...engine, ...lock.libreoffice.notices, 'lib/INTEGRITY.json', 'lib/README.md',
    ...lock.packages.flatMap(item => [item.file, item.licenseFile]),
    ...notices.map(file => `lib/third-party-licenses/${file}`)]);
  for (const file of files) {
    const target = path.join(output, file);
    await mkdir(path.dirname(target), { recursive: true });
    await copyFile(path.join(root, file), target);
  }
  if (mode === 'development') {
    const manifestFile = path.join(output, 'manifest.json');
    const manifest = JSON.parse(await readFile(manifestFile, 'utf8'));
    manifest.name += ' (desarrollo)';
    await writeFile(manifestFile, JSON.stringify(manifest, null, 2));
  }
  return output;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(await buildExtension(path.join(root, '.build'), process.argv[2]));
}
