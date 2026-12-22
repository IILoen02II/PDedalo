import { T, formatBytes } from './texts.js';
import { validateFile } from './validation.js';
import { deliveryToken, receiveFiles } from './receive-files.js';
import { BATCH_LIMITS } from './config.js';
import { openDocxTab } from './file-transfer.js';
import { protectWork } from './work-guard.js';
import { APPLY_TOOLS } from './apply-config.js';

const $ = id => document.getElementById(id);
for (const node of document.querySelectorAll('[data-text]')) node.textContent = T[node.dataset.text];
const fileInput = $('file'), renderButton = $('render'), downloadButton = $('download'), printButton = $('print');
const frame = $('preview'), status = $('status'), progress = $('progress');
const previewPanel = $('preview-panel'), removeFile = $('remove-file');
const receivedList = $('received-files');
const batchButton = $('docx-batch'), batchLink = $('docx-open-batch');
const docxView = $('docx-view'), token = deliveryToken();
const dropZone = $('drop-zone');
const dropFeedback = $('drop-feedback');
const homeView = $('home-view'), docxStage = $('docx-stage');
document.title = T.title;
frame.title = T.preview;
progress.setAttribute('aria-label', T.progress);
let selected = null, busy = false, ready = false, count = 0, renderMs = 0, engine = null;
let downloadUrl = null, revokeTimer = null;
let incomingFile;
let receivedFiles = [];
let receiving = Boolean(token);
if (typeof ResizeObserver === 'function') {
  for (const id of ['number-editor', 'merge-editor', 'image-editor', 'apply-editor']) fitFrame($(id), 'body');
  fitFrame(frame, '#document');
}
protectWork(() => busy || receiving || Boolean(selected) || receivedFiles.length > 0);
status.textContent = T.idle;

function fitFrame(iframe, selector) {
  let observer, contentChanges;
  function connect() {
    observer?.disconnect();
    contentChanges?.disconnect();
    const content = iframe.contentDocument?.querySelector(selector);
    if (!content) return;
    const resize = () => {
      if (!iframe.clientWidth) return;
      const horizontalScrollbar = selector === '#document' &&
        iframe.contentDocument.documentElement.scrollWidth > iframe.clientWidth ? 20 : 0;
      const height = Math.ceil(Math.max(content.scrollHeight, content.getBoundingClientRect().height))
        + 2 * iframe.clientTop + horizontalScrollbar;
      if (height && iframe.style.height !== `${height}px`) iframe.style.height = `${height}px`;
    };
    observer = new ResizeObserver(resize);
    observer.observe(content);
    observer.observe(iframe);
    // La lista de un editor puede crecer antes de que el marco se vuelva a pintar.
    if (selector === 'body') {
      contentChanges = new MutationObserver(resize);
      contentChanges.observe(content, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden'] });
    }
    resize();
  }
  iframe.addEventListener('load', connect);
  connect();
}
function showRoute(focus = false) {
  const hash = globalThis.location?.hash;
  const showDocx = hash === '#single-title' || Boolean(deliveryToken());
  const pdfMode = ['organizar', 'extraer', 'numerar'].find(mode => hash === '#' + mode);
  const showNumber = Boolean(pdfMode);
  const numberView = $('number-view');
  const numberEditor = $('number-editor');
  numberView.hidden = !showNumber;
  if (showNumber) {
    if (!numberEditor.getAttribute('src')) numberEditor.src = `organizar.html?embedded=1#${pdfMode}`;
    else if (numberEditor.contentWindow?.location.hash !== '#' + pdfMode) {
      numberEditor.contentWindow.location.replace(`organizar.html?embedded=1#${pdfMode}`);
    }
  }
  const applyRoute = hash?.slice(1);
  const showApply = Object.hasOwn(APPLY_TOOLS, applyRoute);
  const applyEditor = $('apply-editor');
  $('apply-view').hidden = !showApply;
  if (showApply) {
    if (!applyEditor.getAttribute('src')) applyEditor.src = `aplicar.html?embedded=1#${applyRoute}`;
    else if (applyEditor.contentWindow?.location.hash !== '#' + applyRoute) {
      applyEditor.contentWindow.location.replace(`aplicar.html?embedded=1#${applyRoute}`);
    }
  }
  const composeView = $('compose-view');
  const composeMode = hash === '#unir' ? 'unir' : hash === '#imagenes' ? 'imagenes' : '';
  const pdfTitles = { organizar: 'Organizar páginas', extraer: 'Extraer páginas', numerar: 'Numerar páginas' };
  document.title = showDocx ? T.title : showApply ? `${APPLY_TOOLS[applyRoute].title} · PDedalo` : showNumber ? `${pdfTitles[pdfMode]} · PDedalo`
    : composeMode === 'unir' ? 'Unir PDF · PDedalo' : composeMode === 'imagenes' ? 'Imágenes a PDF · PDedalo' : 'PDedalo';
  composeView.hidden = !composeMode;
  let activeComposer;
  for (const [name, id] of [['unir', 'merge-editor'], ['imagenes', 'image-editor']]) {
    const editor = $(id);
    editor.hidden = name !== composeMode;
    if (!editor.hidden) {
      activeComposer = editor;
      if (!editor.getAttribute('src')) editor.src = `componer.html?modo=${name}&embedded=1`;
    }
  }
  docxView.hidden = !showDocx;
  homeView.hidden = showDocx || showNumber || showApply || Boolean(composeMode);
  document.body.classList.toggle('is-home', homeView.hidden === false);
  if (showDocx) engine?.prepare?.();
  if (focus) (activeComposer ?? (showApply ? applyEditor : showNumber ? numberEditor : showDocx ? $('single-title') : homeView.querySelector('a')))?.focus();
}
showRoute();
window.addEventListener('hashchange', () => showRoute(true));
function showStatus(message, state = 'neutral') {
  status.textContent = message;
  status.setAttribute('data-state', state);
}
function controls() {
  fileInput.disabled = busy || receiving || !engine;
  renderButton.disabled = busy || receiving || !selected || !engine;
  docxStage.classList.toggle('has-file', Boolean(selected) || receivedFiles.length > 0);
  removeFile.hidden = !selected;
  removeFile.disabled = busy || receiving;
  batchButton.hidden = receivedFiles.length < 2;
  batchButton.disabled = fileInput.disabled;
  batchLink.hidden = Boolean(receivedFiles.length);
  downloadButton.disabled = printButton.disabled = busy || !ready;
  previewPanel.hidden = previewPanel.inert = !ready;
  dropZone.setAttribute('aria-disabled', String(fileInput.disabled));
  if (fileInput.disabled) dropZone.classList.remove('is-dragging');
}
function queueStatus() {
  showStatus(`${receivedFiles.length} archivos listos. Puedes convertirlos en lotes.`);
}
function setProgress(text, current, total) {
  showStatus(text, 'working');
  progress.hidden = false;
  if (total) { progress.max = total; progress.value = current; }
  else progress.removeAttribute('value');
}
function showWarnings(items) {
  $('warnings').replaceChildren(...items.map(text => { const li = document.createElement('li'); li.textContent = text; return li; }));
  $('warnings').hidden = !items.length;
}
function clearDownload() {
  clearTimeout(revokeTimer);
  if (downloadUrl) URL.revokeObjectURL(downloadUrl);
  downloadUrl = null;
}
async function operation(task, fallback, trigger, next = trigger) {
  if (busy) return;
  const restoreFocus = document.activeElement === trigger;
  busy = true;
  controls();
  try { await task(); }
  // Los errores del iframe pertenecen a otro realm: instanceof Error no sirve.
  catch (error) { showStatus(error?.code && typeof T[error.code] === 'string' ? T[error.code] : T[fallback], 'error'); }
  finally {
    busy = false;
    progress.hidden = true;
    controls();
    if (restoreFocus && [trigger, document.body, frame].includes(document.activeElement)) {
      (next.disabled ? trigger : next).focus();
    }
  }
}
function connect() {
  engine = frame.contentWindow?.engine || null;
  // LibreOffice tarda unos segundos en arrancar: se inicia al abrir la conversión DOCX.
  if (!docxView.hidden) engine?.prepare?.();
  controls();
  openIncomingFile();
}
function openIncomingFile() {
  if (!incomingFile || !engine) return;
  const { files, mode } = incomingFile;
  incomingFile = null;
  selectFiles(files);
  if (selected) void represent().then(() => { if (ready && mode === 'convert') return downloadPdf(); });
}
function showReceivedFiles() {
  receivedList.hidden = !receivedFiles.length;
  receivedList.replaceChildren();
  for (const [index, file] of receivedFiles.entries()) {
    const row = document.createElement('li'), info = document.createElement('span'), button = document.createElement('button');
    info.className = 'queue-file';
    info.textContent = T.file(file.name, formatBytes(file.size));
    button.type = 'button';
    button.textContent = 'Quitar';
    button.setAttribute('aria-label', `Quitar ${file.name}, archivo ${index + 1}`);
    button.addEventListener('click', () => {
      if (busy || receiving) return;
      receivedFiles.splice(index, 1);
      if (receivedFiles.length === 1) {
        const remaining = receivedFiles;
        receivedFiles = [];
        showReceivedFiles();
        selectFiles(remaining);
        renderButton.focus();
      } else {
        showReceivedFiles();
        queueStatus();
        receivedList.querySelectorAll('button')[Math.min(index, receivedFiles.length - 1)].focus();
      }
    });
    row.append(info, button);
    receivedList.append(row);
  }
}
frame.addEventListener('load', () => {
  connect();
  if (!engine) showStatus(T.engine, 'error');
});
connect();
controls();
function selectFiles(files) {
  if (fileInput.disabled) return;
  if (files.length && (files.length > 1 || receivedFiles.length)) {
    const next = [...receivedFiles, ...files];
    try {
      if (next.length > BATCH_LIMITS.files || next.reduce((total, file) => total + file.size, 0) > BATCH_LIMITS.inputBytes) {
        throw new Error(`El lote admite hasta ${BATCH_LIMITS.files} archivos y ${formatBytes(BATCH_LIMITS.inputBytes)} en total.`);
      }
      for (const file of files) validateFile(file);
      selectFiles([]);
      receivedFiles = next;
      showReceivedFiles();
      queueStatus();
      controls();
    } catch (error) { showStatus(error.message, 'error'); }
    return;
  }
  if (receivedFiles.length) {
    receivedFiles = [];
    showReceivedFiles();
  }
  dropFeedback.textContent = '';
  ready = false;
  selected = null;
  count = 0;
  engine?.clear();
  clearDownload();
  showWarnings([]);
  $('metrics').textContent = '';
  const file = files[0];
  $('file-info').textContent = file ? T.file(file.name, formatBytes(file.size)) : '';
  try {
    if (file) { validateFile(file); selected = file; showStatus(T.selected); }
    else showStatus(T.idle);
  } catch (error) { showStatus(error.message, 'error'); }
  controls();
}
fileInput.addEventListener('change', () => {
  if (fileInput.files.length) selectFiles(fileInput.files);
  // Permite volver a elegir el mismo archivo después de un error.
  fileInput.value = '';
});
removeFile.addEventListener('click', () => {
  selectFiles([]);
  fileInput.focus();
});
// Impide que Chrome abra el archivo si se suelta fuera de la zona indicada.
window.addEventListener('dragover', event => {
  if (!event.dataTransfer?.types.includes('Files')) return;
  event.preventDefault();
  const overZone = !fileInput.disabled && dropZone.contains(event.target);
  dropZone.classList.toggle('is-dragging', overZone);
  event.dataTransfer.dropEffect = overZone ? 'copy' : 'none';
});
window.addEventListener('dragleave', event => {
  if (!dropZone.contains(event.relatedTarget)) dropZone.classList.remove('is-dragging');
});
window.addEventListener('drop', event => {
  dropZone.classList.remove('is-dragging');
  const transfer = event.dataTransfer;
  if (!transfer?.files?.length && !transfer?.types?.includes('Files')) return;
  event.preventDefault();
  if (!dropZone.contains(event.target) && event.target !== fileInput) return;
  if (fileInput.disabled) return;
  selectFiles(transfer.files);
}, true);
batchButton.addEventListener('click', () => {
  if (receivedFiles.length < 2) return;
  void operation(async () => {
    await openDocxTab(receivedFiles, 'batch');
    showStatus('La selección está lista en la pestaña del lote.');
  }, 'handoffError', batchButton);
});
function represent() { return operation(async () => {
  ready = false;
  controls();
  showWarnings([]);
  $('metrics').textContent = '';
  engine.clear();
  clearDownload();
  setProgress(T.reading);
  const start = performance.now();
  let result;
  // El motor mide el iframe. Durante el render conserva sus dimensiones sin mostrarlo.
  previewPanel.classList.toggle('is-rendering', true);
  try {
    result = await engine.render(await selected.arrayBuffer(),
      (n, total) => setProgress(T.validating(n, total), n, total),
      () => setProgress(T.rendering));
  } finally { previewPanel.classList.remove('is-rendering'); }
  count = result.count;
  renderMs = performance.now() - start;
  showWarnings(result.warnings);
  $('metrics').textContent = T.metrics(count, renderMs);
  showStatus(T.ready, 'success');
  ready = true;
}, 'renderError', renderButton, downloadButton); }
renderButton.addEventListener('click', represent);
function downloadPdf() { return operation(async () => {
  clearDownload();
  setProgress(T.preparing);
  const start = performance.now();
  let blob = await engine.pdf((n, total) => setProgress(T.capturing(n, total), n - 1, total));
  downloadUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = downloadUrl;
  anchor.download = selected.name.replace(/\.docx$/i, '') + '.pdf';
  document.body.append(anchor);
  try {
    anchor.click();
  } catch (error) {
    clearDownload();
    throw error;
  } finally {
    anchor.remove();
  }
  $('metrics').textContent = T.metrics(count, renderMs, blob.size) + T.pdfTime(performance.now() - start);
  blob = null;
  // No revocar inmediatamente: Chrome necesita resolver la descarga asíncrona.
  revokeTimer = setTimeout(clearDownload, 60000);
  showStatus(T.done, 'success');
}, 'captureError', downloadButton); }
downloadButton.addEventListener('click', downloadPdf);
printButton.addEventListener('click', () => operation(async () => {
  setProgress(T.printingStatus);
  await engine.print();
  showStatus(T.printed);
}, 'renderError', printButton));
window.addEventListener('pagehide', () => { clearDownload(); engine?.clear(); selected = null; });

if (token) void (async () => {
  try {
    const { files, mode } = await receiveFiles(token, '#single-title');
    incomingFile = { files, mode };
  } catch {
    showStatus('No se pudo recuperar el archivo del popup. Puedes seleccionarlo aquí.', 'error');
  } finally {
    receiving = false;
    controls();
    openIncomingFile();
  }
})();
