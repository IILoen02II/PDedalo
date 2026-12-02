import { BATCH_LIMITS, LIMITS } from './config.js';
import { PDF_LIMIT_BYTES, PDF_TRANSFER_CHUNK, readNumbering } from './pdf-operations.js';
import { COMPOSE_LIMITS, composeFileBytes, isComposeMode } from './compose-config.js';

// Los datos viven en el service worker hasta la entrega o el vencimiento.
const pending = new Map();
const timeout = 25_000;
const popup = chrome.runtime.getURL('popup.html');
const single = chrome.runtime.getURL('tool.html');
const batch = chrome.runtime.getURL('batch/batch.html');
const pdfFrame = chrome.runtime.getURL('organizar.html?embedded=1');
const numberEditor = chrome.runtime.getURL('organizar.html?modo=numerar');

// Las versiones 0.1.0 y 0.2.0 guardaban una clave. Se retira en cualquier
// actualización porque Chrome puede saltarse versiones intermedias.
chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === 'update') {
    return chrome.storage.local.remove('pdedaloActivation');
  }
});

function discard(token) {
  const record = pending.get(token);
  clearTimeout(record?.timer);
  pending.delete(token);
  record?.ready?.resolve();
}

function interruptPopup(token, record) {
  discard(token);
  // Si el popup desaparece antes de entregar los bytes, la herramienta
  // abierta muestra el error y permite volver a seleccionar los originales.
  void record.destination.then(tab => chrome.tabs.update(tab.id, { active: true })).catch(() => {});
}

function renew(token, record) {
  clearTimeout(record.timer);
  record.timer = setTimeout(() => {
    if (record.destination && !record.opening) interruptPopup(token, record);
    else discard(token);
  }, timeout);
}

chrome.runtime.onConnect.addListener(port => {
  if (port.name !== 'pdedalo-popup-delivery' || port.sender?.url !== popup) return;
  const documentId = port.sender.documentId;
  port.onDisconnect.addListener(() => {
    for (const [token, record] of pending) {
      if (record.destination && record.documentId === documentId && !record.opening) {
        interruptPopup(token, record);
      }
    }
  });
});

function composeManifest(entries, tool, count) {
  if (!isComposeMode(tool) || !Array.isArray(entries) || !entries.length || entries.length > COMPOSE_LIMITS.files) return null;
  let bytes = 0, chunks = 0;
  for (const entry of entries) {
    const { name, size } = entry ?? {};
    if (typeof name !== 'string' || !name || !Number.isInteger(size) || size < 1 || size > composeFileBytes(tool)) return null;
    bytes += size;
    chunks += Math.ceil(size / PDF_TRANSFER_CHUNK);
  }
  return bytes <= COMPOSE_LIMITS.totalBytes && chunks === count ? entries : null;
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id) return;
  const isPdfSender = sender.url?.split('#')[0] === pdfFrame;
  const isDocxTool = sender.url?.split(/[?#]/)[0] === single;
  const composing = sender.url === popup && message?.tool === 'imagenes' && message?.mode === 'pdf-compose'
    ? 'imagenes'
    : ['unir', 'imagenes'].find(tool => sender.url === chrome.runtime.getURL(`componer.html?modo=${tool}&embedded=1`));
  if (message?.type === 'pdedalo-stage' && (sender.url === popup || isDocxTool || isPdfSender || composing)) {
    const { step, token } = message;
    if (step === 'begin') {
      const { mode, count, size } = message;
      const multi = mode === 'batch' && count >= 2 && count <= BATCH_LIMITS.files;
      const individual = ['preview', 'convert'].includes(mode) && count === 1;
      const pdf = mode === 'pdf-number' && Number.isInteger(size) && size > 0 && size <= PDF_LIMIT_BYTES &&
        count === Math.ceil(size / PDF_TRANSFER_CHUNK);
      const entries = composing && mode === 'pdf-compose' ? composeManifest(message.entries, composing, count) : null;
      const valid = composing ? Boolean(entries) : isPdfSender ? pdf : isDocxTool ? mode === 'batch' && multi : individual || multi;
      if (!valid || !Number.isInteger(count) || pending.size >= 4) {
        return void reply(null);
      }
      const id = crypto.randomUUID();
      const options = pdf ? readNumbering(message.options?.position, message.options?.start, 1) : null;
      const route = entries ? chrome.runtime.getURL(`componer.html?modo=${composing}`)
        : pdf ? numberEditor : mode === 'batch' ? batch : single;
      const record = { mode, count, files: [], bytes: 0, route, options, senderUrl: sender.url,
        expectedBytes: pdf ? size : null, entries, entryIndex: 0, entryBytes: 0 };
      pending.set(id, record);
      renew(id, record);
      if (sender.url === popup) {
        record.documentId = sender.documentId;
        record.ready = Promise.withResolvers();
        // La ventana emergente pierde el foco al activar la nueva pestaña.
        // Se abre en segundo plano hasta completar o interrumpir la entrega.
        record.destination = chrome.tabs.create({ url: `${route}#document=${id}`, active: false });
        record.destination.then(() => reply(pending.has(id) ? id : null), () => {
          discard(id);
          reply(null);
        });
        return true;
      }
      return void reply(id);
    }
    const record = pending.get(token);
    if (!record || record.senderUrl !== sender.url || record.opening) return void reply(false);
    if (step === 'discard') {
      discard(token);
      if (record.destination) {
        void record.destination.then(tab => chrome.tabs.remove(tab.id)).catch(() => {});
      }
      return void reply(true);
    }
    if (step === 'append') {
      const { name, data, size } = message;
      const pdf = record.mode === 'pdf-number';
      const entry = record.entries?.[record.entryIndex];
      const expected = entry ? Math.min(PDF_TRANSFER_CHUNK, entry.size - record.entryBytes)
        : pdf ? Math.min(PDF_TRANSFER_CHUNK, record.expectedBytes - record.bytes) : null;
      if (typeof name !== 'string' || (!pdf && !record.entries && !/\.docx$/i.test(name)) ||
          (record.entries && (!entry || name !== entry.name)) ||
          (pdf && record.files.length && record.files[0].name !== name) ||
          !Number.isInteger(size) || size < 1 || (expected !== null ? size !== expected : size > LIMITS.inputBytes) ||
          typeof data !== 'string' || data.length !== Math.ceil(size / 3) * 4 ||
          record.bytes + size > BATCH_LIMITS.inputBytes || record.files.length >= record.count) {
        return void reply(false);
      }
      let lastPart;
      if (entry) {
        record.entryBytes += size;
        lastPart = record.entryBytes === entry.size;
        if (lastPart) {
          record.entryIndex++;
          record.entryBytes = 0;
        }
      }
      record.files.push({ name, data, size, lastPart });
      record.bytes += size;
      renew(token, record);
      return void reply(true);
    }
    if (step !== 'open' || record.files.length !== record.count) return void reply(false);
    record.opening = true;
    renew(token, record);
    const destination = record.destination
      ? record.destination.then(tab => chrome.tabs.update(tab.id, { active: true }))
      : chrome.tabs.create({ url: `${record.route}#document=${token}`, active: true });
    destination.then(
      () => { record.ready?.resolve(); reply(true); },
      () => { discard(token); reply(false); }
    );
    return true;
  }
  if (message?.type === 'pdedalo-take-file') {
    const { token } = message;
    const record = pending.get(token);
    if (!record || sender.url !== `${record.route}#document=${token}`) return void reply(null);
    function deliver() {
      if (!pending.has(token) || !record.opening) return void reply(null);
      // Entrega ordenada y de un solo uso. Cada respuesta lleva solo un documento.
      const file = record.files.shift();
      const remaining = record.files.length;
      if (remaining) renew(token, record);
      else discard(token);
      reply({ ...file, remaining, mode: record.mode, options: record.options });
    }
    if (record.ready) {
      void record.ready.promise.then(deliver);
      return true;
    }
    deliver();
  }
});
