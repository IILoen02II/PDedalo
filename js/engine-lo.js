// Motor LibreOffice: convierte el DOCX a PDF con LibreOffice compilado a WebAssembly, que
// se ejecuta en la página sandbox lo/sandbox.html. El PDF conserva el texto; la vista
// previa son imágenes de sus páginas dibujadas con PDF.js.
//
// Antes de convertir: validación y saneado del DOCX (validation.js), ajustes medidos
// frente a Word (docx-normalize.js) y, si hay campos PAGEREF, una primera conversión para
// calcular los números de página del índice (docx-pagerefs.js).
import { getDocument, AnnotationMode } from '../lib/pdfjs/pdf.mjs';
import '../lib/pdfjs/pdf.worker.mjs';
import { prepareDocument } from './validation.js';
import { normalizeDocx } from './docx-normalize.js';
import { planPageRefs } from './docx-pagerefs.js';
import { configurePrint, printDocument } from './printing.js';
import { LIMITS as L } from './config.js';
import { T, PrototypeError as E } from './texts.js';

const DESTINATIONS = JSON.stringify({ ExportBookmarksToPDFDestination: { type: 'boolean', value: 'true' } });
const PREVIEW_SCALE = 2; // píxeles de la imagen por píxel CSS
const pdfOptions = { useWasm: false, enableXfa: false, useSystemFonts: true, isEvalSupported: false, maxImageSize: 16_000_000 };

// Fallo propio del motor (no del documento): el llamador puede usar el motor básico.
export class EngineFailure extends Error {
  constructor(reason, detail) { super(detail || reason); this.reason = reason; this.fallback = true; }
}

function createSandbox() {
  // El marco del motor vive en la página de nivel superior: dentro de un contenedor oculto
  // (la vista previa antes de mostrarse, u otra herramienta) Chrome deja su proceso en segundo
  // plano y el arranque no termina.
  const host = window.parent;
  const hostDocument = host.document;
  const visible = () => hostDocument.visibilityState === 'visible';
  let frame = null, ready = null, isReady = false, timer = 0, seq = 0, attempts = 0;
  const pending = new Map();
  const listen = event => {
    if (!frame || event.source !== frame.contentWindow) return;
    const message = event.data;
    if (message?.type === 'ready') { isReady = true; clearTimeout(timer); ready?.resolve(); }
    else if (message?.type === 'failed') fail(new EngineFailure('init', message.error));
    else if (message?.type === 'result') pending.get(message.id)?.(message);
  };
  host.addEventListener('message', listen);
  // El arranque de LibreOffice se queda atascado si la pestaña está oculta mientras ocurre, y no
  // se recupera al volver: se lanza solo con la pestaña visible y se relanza si se ocultó antes de terminar.
  const onVisible = () => { if (visible() && ready && !isReady) { attempts = 0; launch(); } };
  hostDocument.addEventListener('visibilitychange', onVisible);
  // Si el documento del motor desaparece, su marco y sus oyentes no deben quedarse en la página.
  window.addEventListener('pagehide', () => {
    stop('closed');
    host.removeEventListener('message', listen);
    hostDocument.removeEventListener('visibilitychange', onVisible);
  });
  function drop() {
    clearTimeout(timer);
    frame?.remove();
    frame = null;
    isReady = false;
  }
  function fail(error) {
    const old = ready;
    ready = null;
    // Al retirar el marco se cierran sus workers y se libera la memoria del motor.
    drop();
    old?.reject(error);
    for (const done of [...pending.values()]) done({ error: error.reason });
    pending.clear();
  }
  function launch() {
    drop();
    attempts++;
    frame = hostDocument.createElement('iframe');
    frame.title = 'Motor LibreOffice';
    // La página sandbox tiene origen opaco: sin esta delegación no queda aislada y los hilos (SharedArrayBuffer) no arrancan.
    frame.allow = 'cross-origin-isolated *';
    // Invisible pero representado: con display:none o visibility:hidden ocurre lo descrito arriba.
    frame.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none;border:0';
    frame.tabIndex = -1;
    frame.setAttribute('aria-hidden', 'true');
    frame.src = new URL('lo/sandbox.html', document.baseURI).href;
    hostDocument.body.append(frame);
    // Cada intento tiene su límite, que solo cuenta con la pestaña visible. El arranque de
    // LibreOffice se atasca de vez en cuando (≈1 de cada 8) y un nuevo intento lo resuelve.
    timer = setTimeout(function check() {
      if (isReady) return;
      if (!visible()) { timer = setTimeout(check, 1000); return; }
      if (attempts < L.loInitAttempts) launch(); else fail(new EngineFailure('initTimeout'));
    }, L.loInitAttemptMs * attempts); // 20 s, 40 s, 60 s: tolera equipos lentos
  }
  function start() {
    if (!ready) {
      attempts = 0;
      const state = {};
      state.promise = new Promise((resolve, reject) => { state.resolve = resolve; state.reject = reject; });
      state.promise.catch(() => {});
      ready = state;
      if (visible()) launch();
    }
    return ready.promise;
  }
  function stop(reason) { if (ready || frame) fail(new EngineFailure(reason)); }
  async function convert(data, filter = '') {
    await start();
    const id = ++seq;
    const target = frame;
    return new Promise((resolve, reject) => {
      const limit = setTimeout(() => fail(new EngineFailure('convertTimeout')), L.loConvertMs);
      pending.set(id, message => {
        clearTimeout(limit);
        pending.delete(id);
        // El mensaje llega en el contexto de la página principal: instanceof no sirve aquí.
        if (typeof message.pdf?.byteLength === 'number') resolve(new Uint8Array(message.pdf));
        else reject(new EngineFailure(message.error === 'convertTimeout' ? 'convertTimeout' : 'convert', message.error));
      });
      target.contentWindow.postMessage({ type: 'convert', id, data, filter }, '*', [data]);
    });
  }
  return { start, convert, stop };
}

// Hoja (desde 0) de cada destino con nombre del PDF de la primera conversión.
async function destinationPages(bytes, names) {
  const task = getDocument({ ...pdfOptions, data: bytes });
  const doc = await task.promise;
  try {
    const pages = new Map();
    for (const name of names) {
      const destination = await doc.getDestination(name).catch(() => null);
      if (Array.isArray(destination) && destination[0]) pages.set(name, await doc.getPageIndex(destination[0]));
    }
    return { pages, count: doc.numPages };
  } finally { await task.destroy(); }
}

// LibreOffice recorta en silencio un dibujo más grande que la hoja; Word lo deja salir.
function hasOversizedDrawing(xml) {
  const sizes = [...xml.matchAll(/<w:pgSz\b[^>]*\/>/g)].map(([tag]) => ({
    w: Number(tag.match(/\sw:w="(\d+)"/)?.[1]) * 635, h: Number(tag.match(/\sw:h="(\d+)"/)?.[1]) * 635
  })).filter(size => size.w > 0 && size.h > 0);
  if (!sizes.length) return false;
  const width = Math.max(...sizes.map(s => s.w)), height = Math.max(...sizes.map(s => s.h));
  return [...xml.matchAll(/<wp:extent\s+cx="(\d+)"\s+cy="(\d+)"/g)].some(([, cx, cy]) => Number(cx) > width || Number(cy) > height);
}

export function createLibreOfficeEngine(root, styles) {
  const sandbox = createSandbox();
  let pdfBytes = null, urls = [], pages = [], sizes = [];
  function clear() {
    for (const url of urls) URL.revokeObjectURL(url);
    urls = []; pages = []; sizes = [];
    pdfBytes = null;
    root.replaceChildren();
    styles.replaceChildren();
  }
  async function preview(bytes) {
    const task = getDocument({ ...pdfOptions, data: bytes.slice() });
    const doc = await task.promise;
    try {
      if (doc.numPages > L.pages) throw new E('pageLimit');
      const wrapper = document.createElement('div');
      wrapper.className = 'docx-wrapper lo-wrapper';
      for (let n = 1; n <= doc.numPages; n++) {
        const page = await doc.getPage(n);
        const css = page.getViewport({ scale: 96 / 72 });
        const viewport = page.getViewport({ scale: 96 / 72 * PREVIEW_SCALE });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        // intent 'print' evita requestAnimationFrame, que Chrome pausa en pestañas ocultas.
        await page.render({ canvas, viewport, background: '#ffffff', annotationMode: AnnotationMode.DISABLE, intent: 'print' }).promise;
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', L.jpegQuality));
        canvas.width = canvas.height = 0;
        page.cleanup();
        if (!blob) throw new E('captureError');
        const url = URL.createObjectURL(blob);
        urls.push(url);
        const section = document.createElement('section');
        section.className = 'docx';
        section.style.width = `${css.width}px`;
        section.style.height = `${css.height}px`;
        const image = document.createElement('img');
        image.alt = `Página ${n}`;
        image.src = url;
        section.append(image);
        wrapper.append(section);
        pages.push(section);
        sizes.push({ width: css.width, height: css.height });
      }
      root.append(wrapper);
      await Promise.all(pages.map(section => section.firstChild.decode().catch(() => {})));
      configurePrint(pages, sizes, styles);
      return doc.numPages;
    } finally { await task.destroy(); }
  }
  return {
    kind: 'libreoffice',
    clear,
    prepare: () => sandbox.start(),
    stop: reason => sandbox.stop(reason),
    async render(buffer, progress, stage) {
      clear();
      try {
        const prepared = await prepareDocument(buffer, progress, { keepLayout: true });
        stage();
        const warnings = [...prepared.warnings];
        const zip = await globalThis.JSZip.loadAsync(prepared.data);
        await normalizeDocx(zip);
        const xml = await zip.file('word/document.xml').async('string');
        if (hasOversizedDrawing(xml)) warnings.push(T.loOversize);
        const plan = planPageRefs(xml);
        if (plan) {
          zip.file('word/document.xml', plan.xml);
          const first = await sandbox.convert(await zip.generateAsync({ type: 'arraybuffer', compression: 'STORE' }), DESTINATIONS);
          const { pages: found, count } = await destinationPages(first, plan.markers);
          const result = plan.finish(name => found.get(name) ?? null, count);
          zip.file('word/document.xml', result.xml);
          if (!result.updated) warnings.push(T.loPageRefs);
        }
        pdfBytes = await sandbox.convert(await zip.generateAsync({ type: 'arraybuffer', compression: 'STORE' }));
        const count = await preview(pdfBytes);
        return { count, warnings };
      } catch (error) {
        clear();
        if (error instanceof E || error instanceof EngineFailure) throw error;
        throw new E('renderError', { cause: error });
      }
    },
    async pdf(progress) {
      if (!pdfBytes) throw new E('empty');
      progress(1, 1);
      return new Blob([pdfBytes], { type: 'application/pdf' });
    },
    async print() {
      if (!pages.length) throw new E('empty');
      configurePrint(pages, sizes, styles);
      await printDocument();
    }
  };
}
