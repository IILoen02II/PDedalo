// Convierte DOCX a PDF con LibreOffice WASM (Node) y mide tiempos.
// Uso: node convert.mjs <salida> <docx>...
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path, { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';

// LO_PKG: carpeta del paquete @matbee/libreoffice-converter con node_modules (zod) accesible.
const PKG = path.join(process.env.LO_PKG ?? '', 'dist/index.js').replaceAll('\\', '/');
const [out, ...inputs] = process.argv.slice(2);
await mkdir(out, { recursive: true });
const lo = await import(pathToFileURL(PKG).href);
const t0 = performance.now();
const WASM = PKG.replace(/dist\/index\.js$/, 'wasm');
const converter = await lo.createSubprocessConverter({ wasmPath: WASM });
const init = performance.now() - t0;
const results = [];
for (const input of inputs) {
  const name = basename(input).replace(/\.docx$/i, '');
  const t = performance.now();
  try {
    const data = await readFile(input);
    const r = converter
      ? await converter.convert(data, { outputFormat: 'pdf' }, basename(input))
      : await lo.convertDocument(data, { outputFormat: 'pdf' });
    await writeFile(join(out, `${name}.pdf`), r.data);
    results.push({ name, ok: true, ms: Math.round(performance.now() - t), bytes: r.data.length });
  } catch (e) {
    results.push({ name, ok: false, ms: Math.round(performance.now() - t), error: String(e?.message ?? e).slice(0, 300) });
  }
  console.log(JSON.stringify(results.at(-1)));
}
await converter?.destroy?.();
await writeFile(join(out, 'convert.json'), JSON.stringify({ initMs: Math.round(init), results }, null, 2));
console.log('init ms', Math.round(init));
process.exit(0);
