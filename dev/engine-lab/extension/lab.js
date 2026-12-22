import { WorkerBrowserConverter, createWasmPaths } from './dist/browser.js';

const log = message => { document.getElementById('log').textContent += message + '\n'; };
const state = { isolated: globalThis.crossOriginIsolated, sab: typeof SharedArrayBuffer, ready: false, error: null, initMs: null };
globalThis.labState = state;
const t0 = performance.now();
const converter = new WorkerBrowserConverter({
  ...createWasmPaths(new URL('./wasm/', location.href).href),
  browserWorkerJs: new URL('./dist/browser.worker.global.js', location.href).href,
  onProgress: info => { log(`${Math.round(performance.now() - t0)}ms ${info.percent ?? ''}% ${info.message ?? ''}`); (globalThis.labProgress ??= []).push([Math.round(performance.now() - t0), info.message]); }
});
converter.initialize().then(() => {
  state.ready = true; state.initMs = Math.round(performance.now() - t0); log('listo');
}, error => { state.error = String(error?.message ?? error); log('error ' + state.error); });

const toBase64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };
globalThis.labConvert = async (base64, name, filterOptions) => {
  const input = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
  const t = performance.now();
  const result = await converter.convert(input, { outputFormat: 'pdf', filterOptions }, name);
  return { ms: Math.round(performance.now() - t), pdf: toBase64(new Uint8Array(result.data)), memMB: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1048576) };
};
