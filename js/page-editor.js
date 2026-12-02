import { getDocument, AnnotationMode } from '../lib/pdfjs/pdf.mjs';
import '../lib/pdfjs/pdf.worker.mjs';
import { createPageOrder, normalizeRotation, savePageCopy } from './page-order.js';
import { formatBytes } from './texts.js';
import { formatPageRange, numberLayout, parsePageRange, PDF_LIMIT_BYTES, readNumbering } from './pdf-operations.js';
import { deliveryToken, receiveFiles } from './receive-files.js';
import { openNumberTab } from './file-transfer.js';
import { protectWork } from './work-guard.js';

const $ = id => document.getElementById(id);
const input = $('pdf-file'), list = $('pdf-pages'), status = $('editor-status');
const undo = $('undo'), restore = $('restore-order'), save = $('save-copy');
const range = $('page-range'), rangeStatus = $('range-status');
const positionInput = $('number-position'), startInput = $('number-start');
const newTab = $('open-number-tab').querySelector('a');
const params = new URLSearchParams(location.search);
const embedded = params.get('embedded') === '1';
const modes = { organizar: 'Organizar páginas', extraer: 'Extraer páginas', numerar: 'Numerar páginas' };
let mode;
let rangeError = '';
const limitPages = 200;
const commands = [['up', 'Subir'], ['down', 'Bajar'], ['rotate', 'Girar 90°'], ['remove', 'Eliminar']];
let current, busy = false, downloadUrl, revokeTimer;
protectWork(() => Boolean(current || busy));

function setMode() {
  const requested = location.hash.slice(1);
  mode = deliveryToken() && params.get('modo') === 'numerar' ? 'numerar'
    : Object.hasOwn(modes, requested) ? requested : 'organizar';
  $('editor-title').textContent = modes[mode];
  document.title = `${modes[mode]} · PDedalo`;
  document.body.classList.toggle('embedded-editor', embedded);
  for (const link of document.querySelectorAll('.tools-grid a')) {
    if (link.getAttribute('href') === '#' + mode) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  if (current) {
    syncRange();
    renderPages();
  } else controls();
}

function report(message, state = 'neutral') {
  status.textContent = message;
  status.dataset.state = state;
}

function clearDownload() {
  clearTimeout(revokeTimer);
  if (downloadUrl) URL.revokeObjectURL(downloadUrl);
  downloadUrl = null;
}

function controls() {
  const extracting = mode === 'extraer', numbering = mode === 'numerar';
  const number = current && readNumbering(positionInput.value, startInput.value, current.order.pages.length);
  input.disabled = busy;
  save.disabled = busy || !current || (extracting && (Boolean(rangeError) || !chosenPages().length)) || (numbering && !number);
  undo.disabled = busy || !current?.order.canUndo;
  restore.disabled = busy || !current?.order.canRestore;
  undo.hidden = restore.hidden = mode !== 'organizar';
  $('editor-actions').hidden = $('editor-help').hidden = !current;
  list.hidden = !current;
  $('open-number-tab').hidden = !embedded || !numbering;
  newTab.toggleAttribute('aria-disabled', busy);
  $('extract-options').hidden = !current || !extracting;
  $('number-options').hidden = !current || !numbering;
  range.disabled = positionInput.disabled = startInput.disabled = busy;
  range.setAttribute('aria-invalid', String(Boolean(rangeError)));
  startInput.setAttribute('aria-invalid', String(Boolean(current && numbering && !number)));
  const numberStatus = $('number-status');
  numberStatus.hidden = !current || !numbering || Boolean(number);
  numberStatus.textContent = numberStatus.hidden ? '' : 'Introduce un número inicial entero, desde 1, sin superar 999 999 al final.';
  numberStatus.dataset.state = 'error';
  const count = current ? chosenPages().length : 0;
  rangeStatus.dataset.state = rangeError ? 'error' : 'neutral';
  rangeStatus.textContent = rangeError || `Se exportarán ${count} ${count === 1 ? 'página' : 'páginas'}.`;
  save.textContent = extracting ? 'Guardar páginas elegidas' : 'Guardar una copia';
  $('editor-help').textContent = extracting ? 'Marca las miniaturas o escribe un rango. La copia sigue el orden mostrado.'
    : numbering ? 'Revisa los números en las miniaturas antes de guardar una copia.'
      : 'Usa «Subir» y «Bajar» para cambiar el orden con el teclado. Guardar una copia mantiene intacto el archivo original.';
}

const chosenPages = () => current.order.pages.filter(page => current.selected.has(page.index));
function syncRange() {
  rangeError = '';
  range.value = formatPageRange(current.order.pages.flatMap((page, position) => current.selected.has(page.index) ? [position] : []));
}
range.addEventListener('input', () => {
  try {
    const pages = current.order.pages;
    current.selected = new Set(parsePageRange(range.value, pages.length).map(index => pages[index].index));
    rangeError = '';
  } catch (error) { rangeError = error.message; }
  renderPages();
});
for (const field of [positionInput, startInput]) {
  field.addEventListener('input', () => { if (current) renderPages(); });
}

function updateNumber(card, page, position, option) {
  const overlay = card.overlay;
  overlay.toggleAttribute('hidden', !option || !card.hasThumbnail);
  if (!option || !card.hasThumbnail) return;
  const styled = numberLayout(current.pdf.getPage(page.index), page.rotation, option.position);
  const { width, height, size, anchor, baseline } = styled;
  if (!(width > 0 && height > 0)) { overlay.setAttribute('hidden', ''); return; }
  overlay.setAttribute('viewBox', `0 0 ${width} ${height}`);
  overlay.style.width = `${100 * width / Math.max(width, height)}%`;
  overlay.style.maxWidth = `${280 * width / Math.max(width, height)}px`;
  card.number.textContent = String(option.start + position);
  card.number.setAttribute('x', anchor);
  card.number.setAttribute('y', height - baseline);
  card.number.setAttribute('font-size', size);
  card.number.setAttribute('text-anchor', option.position === 'left' ? 'start' : option.position === 'right' ? 'end' : 'middle');
}

async function drawThumbnail(session, card) {
  const page = await session.preview.getPage(card.index + 1);
  const full = page.getViewport({ scale: 1, rotation: card.rotation });
  const viewport = page.getViewport({ scale: 280 / Math.max(full.width, full.height), rotation: card.rotation });
  const canvas = card.canvas;
  canvas.width = Math.max(1, Math.ceil(viewport.width));
  canvas.height = Math.max(1, Math.ceil(viewport.height));
  await page.render({ canvas, viewport, annotationMode: AnnotationMode.DISABLE }).promise;
  if (current === session) {
    canvas.hidden = false;
    card.hasThumbnail = true;
    card.caption.hidden = true;
    card.figure.setAttribute('aria-busy', 'false');
    const position = session.order.pages.findIndex(page => page.index === card.index);
    const option = mode === 'numerar' && readNumbering(positionInput.value, startInput.value, session.order.pages.length);
    if (position !== -1) updateNumber(card, session.order.pages[position], position, option);
  }
}

async function renderVisible(session) {
  if (session.rendering) return;
  session.rendering = true;
  try {
    while (current === session && session.queue.size) {
      const card = session.queue.values().next().value;
      session.queue.delete(card);
      if (!card.node.isConnected) continue;
      card.done = true;
      try { await drawThumbnail(session, card); }
      catch {
        if (current === session) {
          card.caption.textContent = 'Miniatura no disponible';
          card.figure.setAttribute('aria-busy', 'false');
        }
      }
    }
  } finally { session.rendering = false; }
}

function makeCard(session, originalIndex) {
  const node = document.createElement('li');
  const label = document.createElement('strong');
  const figure = document.createElement('div');
  figure.className = 'page-thumbnail';
  figure.setAttribute('aria-busy', 'true');
  const canvas = document.createElement('canvas');
  canvas.hidden = true;
  canvas.setAttribute('aria-hidden', 'true');
  const caption = document.createElement('span');
  caption.textContent = 'Cargando miniatura…';
  const namespace = 'http://www.w3.org/2000/svg';
  const overlay = document.createElementNS(namespace, 'svg');
  overlay.classList.add('page-number-overlay');
  overlay.setAttribute('aria-hidden', 'true');
  overlay.setAttribute('hidden', '');
  const number = document.createElementNS(namespace, 'text');
  overlay.append(number);
  figure.append(canvas, caption, overlay);
  const actions = document.createElement('div');
  actions.className = 'page-buttons';
  const buttons = new Map();
  for (const [action, text] of commands) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = text;
    button.setAttribute('aria-label', `${text} página original ${originalIndex + 1}`);
    button.addEventListener('click', () => edit(action, originalIndex));
    buttons.set(action, button);
    actions.append(button);
  }
  const pickLabel = document.createElement('label'), pick = document.createElement('input');
  pick.type = 'checkbox';
  const pickText = document.createTextNode('');
  pickLabel.append(pick, pickText);
  pick.addEventListener('change', () => {
    if (pick.checked) session.selected.add(originalIndex);
    else session.selected.delete(originalIndex);
    syncRange();
    renderPages();
  });
  figure.addEventListener('click', () => { if (mode === 'extraer' && !busy) pick.click(); });
  node.append(label, figure, actions, pickLabel);
  const card = { index: originalIndex, rotation: session.rotations[originalIndex], node, label, figure, canvas,
    caption, buttons, actions, pick, pickText, pickLabel, overlay, number };
  session.targets.set(node, card);
  session.observer.observe(node);
  return card;
}

function renderPages() {
  const { order, cards } = current;
  const numbering = mode === 'numerar' && readNumbering(positionInput.value, startInput.value, order.pages.length);
  const wanted = new Set(order.pages.map(page => page.index));
  for (const [index, card] of cards) {
    if (!wanted.has(index)) card.node.remove();
  }
  for (const [position, page] of order.pages.entries()) {
    if (!cards.has(page.index)) cards.set(page.index, makeCard(current, page.index));
    const card = cards.get(page.index);
    card.label.textContent = `${position + 1}. Página original ${page.index + 1}`;
    card.label.title = `Giro: ${page.rotation}°`;
    card.canvas.style.rotate = `${page.rotation - card.rotation}deg`;
    card.actions.hidden = mode !== 'organizar';
    card.pickLabel.hidden = mode !== 'extraer';
    card.figure.classList.toggle('selectable', mode === 'extraer');
    card.pick.disabled = busy;
    card.pick.checked = current.selected.has(page.index);
    card.pickText.textContent = ` Incluir página ${position + 1}`;
    updateNumber(card, page, position, numbering);
    card.buttons.get('up').disabled = busy || position === 0;
    card.buttons.get('down').disabled = busy || position === order.pages.length - 1;
    card.buttons.get('rotate').disabled = busy;
    card.buttons.get('remove').disabled = busy || order.pages.length === 1;
    if (list.children[position] !== card.node) {
      list.insertBefore(card.node, list.children[position] ?? null);
      if (!card.done) current.observer.observe(card.node);
    }
  }
  controls();
}

function edit(action, originalIndex) {
  if (!current || busy) return;
  const { order, cards } = current;
  const position = order.pages.findIndex(page => page.index === originalIndex);
  if (!order.edit(action, position)) return;
  syncRange();
  renderPages();
  if (action === 'undo' || action === 'restore') {
    report(action === 'undo' ? 'Se deshizo el último cambio.' : 'Se restauró el orden de las páginas que quedan.');
    (action === 'restore' && !restore.disabled ? restore : undo.disabled ? save : undo).focus();
  } else if (action === 'remove') {
    report(`Página original ${originalIndex + 1} eliminada. Puedes deshacerlo.`);
    const neighbor = order.pages[Math.min(position, order.pages.length - 1)];
    cards.get(neighbor.index).buttons.get('rotate').focus();
  } else {
    const currentPosition = order.pages.findIndex(page => page.index === originalIndex);
    const { rotation } = order.pages[currentPosition];
    report(`Página original ${originalIndex + 1}: posición ${currentPosition + 1}, giro ${rotation}°.`);
    const buttons = cards.get(originalIndex).buttons;
    const target = buttons.get(action);
    (target.disabled ? buttons.get(action === 'up' ? 'down' : 'up') : target).focus();
  }
}

function release(session) {
  if (!session) return;
  session.observer.disconnect();
  session.queue.clear();
  void session.task.destroy().catch(() => {});
}

async function loadPdf(file, options) {
  if (!file || busy) return;
  if (!file.size || file.size > PDF_LIMIT_BYTES) {
    report('Elige un PDF de hasta 50 MB.', 'error');
    return;
  }
  busy = true;
  controls();
  if (current) renderPages();
  report('Leyendo el PDF…', 'working');
  let task;
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const header = new TextDecoder().decode(bytes.subarray(0, 1024));
    if (!header.includes('%PDF-')) throw new Error('El archivo no tiene una cabecera PDF válida.');
    const pdf = await PDFLib.PDFDocument.load(bytes, { updateMetadata: false }).catch(error => {
      throw new Error(error.name === 'EncryptedPDFError'
        ? 'Este PDF está protegido. Abre una copia sin contraseña para editarla.'
        : 'No se pudo leer el PDF. Puede que esté dañado o no sea compatible.');
    });
    const count = pdf.getPageCount();
    if (!count || count > limitPages) throw new Error('El editor admite PDF de 1 a 200 páginas.');
    task = getDocument({
      data: bytes.slice(), useWasm: false, enableXfa: false, useSystemFonts: true,
      maxImageSize: 16_000_000
    });
    const preview = await task.promise.catch(() => { throw new Error('No se pudieron preparar las miniaturas de este PDF.'); });
    if (count !== preview.numPages) throw new Error('No se pudo comprobar el número de páginas del PDF.');
    const rotations = pdf.getPages().map(page => normalizeRotation(page.getRotation().angle));
    const session = { pdf, task, preview, rotations, file, order: createPageOrder(rotations),
      selected: new Set(), cards: new Map(), queue: new Set() };
    session.observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const card = session.targets.get(entry.target);
        session.observer.unobserve(entry.target);
        if (card && !card.done) session.queue.add(card);
      }
      void renderVisible(session);
    }, { rootMargin: '360px' });
    session.targets = new WeakMap();
    release(current);
    clearDownload();
    list.replaceChildren();
    current = session;
    syncRange();
    if (options && readNumbering(options.position, options.start, count)) {
      positionInput.value = options.position;
      startInput.value = options.start;
    }
    task = null;
    $('pdf-info').textContent = `${file.name} · ${formatBytes(file.size)} · ${count} ${count === 1 ? 'página' : 'páginas'}`;
    report('El PDF está listo para editar.', 'success');
  } catch (error) {
    if (task) void task.destroy().catch(() => {});
    report(error.message || 'No se pudo abrir el PDF.', 'error');
  } finally {
    busy = false;
    if (current) renderPages();
    else controls();
  }
}
input.addEventListener('change', () => {
  const [file] = input.files;
  input.value = '';
  void loadPdf(file);
});

newTab.addEventListener('click', async event => {
  if (!current && !busy) return;
  event.preventDefault();
  if (busy) return;
  const { file, order } = current;
  busy = true;
  renderPages();
  try { await openNumberTab(file, readNumbering(positionInput.value, startInput.value, order.pages.length)); }
  catch { report('No se pudo transferir el PDF. Vuelve a intentarlo.', 'error'); }
  finally { busy = false; renderPages(); }
});

undo.addEventListener('click', () => edit('undo'));
restore.addEventListener('click', () => edit('restore'));
save.addEventListener('click', async () => {
  if (save.disabled) return;
  const exportMode = mode;
  const pages = exportMode === 'extraer' ? chosenPages() : current.order.pages;
  const options = exportMode === 'numerar' ? readNumbering(positionInput.value, startInput.value, pages.length) : null;
  busy = true;
  renderPages();
  report('Preparando la copia…', 'working');
  try {
    const bytes = await savePageCopy(current.pdf, pages, PDFLib, options);
    clearDownload();
    downloadUrl = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    const link = document.createElement('a');
    link.href = downloadUrl;
    const suffix = { organizar: 'organizado', extraer: 'extraido', numerar: 'numerado' }[exportMode];
    link.download = `${current.file.name.replace(/\.pdf$/i, '')}-${suffix}.pdf`;
    link.click();
    revokeTimer = setTimeout(clearDownload, 60_000);
    report('Se inició la descarga de la copia.', 'success');
  } catch { report('No se pudo guardar la copia. Vuelve a intentarlo.', 'error'); }
  finally {
    busy = false;
    renderPages();
    if (document.activeElement === document.body) save.focus();
  }
});
window.addEventListener('pagehide', event => {
  clearDownload();
  if (!event.persisted) release(current);
});

setMode();
window.addEventListener('hashchange', setMode);
const token = deliveryToken();
if (token && mode === 'numerar' && !embedded) {
  busy = true;
  controls();
  report('Recibiendo el PDF…', 'working');
  void (async () => {
    try {
      const { files, options } = await receiveFiles(token, '#numerar');
      busy = false;
      await loadPdf(new File(files, files[0].name, { type: 'application/pdf' }), options);
    } catch {
      busy = false;
      report('No se pudo recuperar el PDF. Puedes seleccionarlo aquí.', 'error');
    } finally { controls(); }
  })();
}
