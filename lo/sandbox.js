// Página sandbox del motor LibreOffice (WebAssembly). Es la única página con 'unsafe-eval'
// en su CSP, que exige Embind; no tiene API de Chrome ni red. Solo atiende mensajes de la
// propia extensión (js/engine-lo.js) y solo convierte DOCX a PDF.
import { WorkerBrowserConverter, createWasmPaths } from '../lib/libreoffice/browser.js';

const parent = window.parent;
const parentOrigin = new URL(location.href).origin;
const post = (message, transfer = []) => parent.postMessage(message, parentOrigin, transfer);
const base = new URL('../lib/libreoffice/', location.href).href;
const converter = new WorkerBrowserConverter({
  ...createWasmPaths(base),
  browserWorkerJs: base + 'browser.worker.global.js',
  onProgress: info => post({ type: 'progress', message: String(info?.message ?? '') })
});
const ready = converter.initialize();
ready.then(() => post({ type: 'ready', isolated: globalThis.crossOriginIsolated }),
  error => post({ type: 'failed', error: String(error?.message ?? error) }));

let queue = Promise.resolve();
window.addEventListener('message', event => {
  // Envía la vista previa (otro marco de la extensión) y se responde a la página principal.
  if (event.origin !== parentOrigin) return;
  const { type, id, data, filter } = event.data ?? {};
  if (type !== 'convert' || !Number.isSafeInteger(id) || !(data instanceof ArrayBuffer)) return;
  // Una conversión cada vez: el motor tiene un único documento abierto.
  queue = queue.then(async () => {
    try {
      await ready;
      const result = await converter.convert(new Uint8Array(data), { outputFormat: 'pdf', filterOptions: typeof filter === 'string' ? filter : '' }, 'documento.docx');
      const pdf = new Uint8Array(result.data).slice().buffer;
      post({ type: 'result', id, pdf }, [pdf]);
    } catch (error) {
      post({ type: 'result', id, error: String(error?.message ?? error) });
    }
  });
});
