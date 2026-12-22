import { T, documentWarnings, formatBytes } from '../js/texts.js';
import { B } from './texts.js';
import { runBatch, selectionProblem } from '../js/batch-runner.js';
import { deliveryToken, receiveFiles } from '../js/receive-files.js';
import { protectWork } from '../js/work-guard.js';

const $ = id => document.getElementById(id);
const input = $('files'), zone = $('drop-zone'), frame = $('preview'), status = $('status');
const start = $('start'), cancel = $('cancel'), download = $('download'), progress = $('progress');
const generalWarnings = $('batch-warnings');
for (const node of document.querySelectorAll('[data-text]')) node.textContent = B[node.dataset.text];
let engine, files = [], rows = [], controller, archive, downloadUrl, revokeTimer;
const token = deliveryToken();
let importing = Boolean(token);
protectWork(() => importing || Boolean(controller) || files.length > 0 || Boolean(archive));
const terminal = new Set(['failed', 'success', 'cancelled']);
const icons = { neutral: '–', working: '◷', success: '✓', error: '!' };
function showRow(row, message, state = 'neutral') {
  row.detail.dataset.state = state;
  row.icon.textContent = icons[state];
  row.label.textContent = message;
}
status.textContent = B.idle;
function showStatus(message, state = 'neutral') {
  status.textContent = message;
  status.dataset.state = state;
}

function clearWarnings() {
  generalWarnings.replaceChildren();
  generalWarnings.hidden = true;
  for (const row of rows) {
    row.warnings?.remove();
    row.warnings = null;
  }
}
function paragraph(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}
function showWarnings(row, messages) {
  const specific = documentWarnings(messages);
  if (!generalWarnings.children.length) {
    const general = messages.filter(text => !specific.includes(text));
    generalWarnings.append(...general.map(text => paragraph('li', text)));
    generalWarnings.hidden = !general.length;
  }
  if (!specific.length) return;
  // En la cola cada li representa un archivo: los avisos usan párrafos.
  row.warnings = document.createElement('div');
  row.warnings.className = 'notice queue-warnings';
  row.warnings.append(...specific.map(text => paragraph('p', text)));
  row.element.append(row.warnings);
}

function controls() {
  $('batch-stage').classList.toggle('has-file', Boolean(files.length || archive || controller));
  input.disabled = Boolean(controller || importing || !engine);
  zone.disabled = input.disabled;
  start.disabled = input.disabled || !files.length;
  cancel.disabled = !controller || controller.signal.aborted;
  download.disabled = Boolean(controller || importing || !archive);
  for (const [index, row] of rows.entries()) {
    row.up.parentElement.hidden = index >= files.length;
    row.up.disabled = input.disabled || index === 0 || index >= files.length;
    row.down.disabled = input.disabled || index >= files.length - 1;
  }
  start.classList.toggle('primary', !archive);
  download.classList.toggle('primary', Boolean(archive));
  zone.setAttribute('aria-disabled', String(input.disabled));
  if (input.disabled) zone.classList.remove('is-dragging');
}
function connect() {
  engine = frame.contentWindow?.engine;
  // LibreOffice tarda unos segundos en arrancar: se inicia al abrir el lote.
  engine?.prepare?.();
  controls();
}
frame.addEventListener('load', () => { connect(); if (!engine) showStatus(T.engine, 'error'); });
connect();

if (token) {
  void receiveFiles(token)
    .then(delivery => {
      select(delivery.files, { received: true });
    }).catch(() => {
      showStatus('No se pudo recuperar la selección del popup. Puedes elegir los archivos aquí.', 'error');
    }).finally(() => {
      importing = false;
      controls();
    });
}

function clearUrl() {
  clearTimeout(revokeTimer);
  if (downloadUrl) URL.revokeObjectURL(downloadUrl);
  downloadUrl = null;
}

function moveFile(row, direction) {
  const index = rows.indexOf(row);
  const destination = index + direction;
  if (input.disabled || destination < 0 || destination >= files.length) return;
  [files[index], files[destination]] = [files[destination], files[index]];
  [rows[index], rows[destination]] = [rows[destination], rows[index]];
  $('results').replaceChildren(...rows.map(item => item.element));
  controls();
  const preferred = direction < 0 ? row.up : row.down;
  (preferred.disabled ? (direction < 0 ? row.down : row.up) : preferred).focus();
}

function select(list, { received = false } = {}) {
  if ((!received && input.disabled) || !list.length) return;
  const added = Array.from(list);
  const next = [...files, ...added];
  const problem = selectionProblem(next);
  if (problem) { showStatus(B[problem], 'error'); return; }
  clearUrl();
  archive = null;
  clearWarnings();
  const results = $('results');
  if (!files.length) {
    rows = [];
    results.replaceChildren();
  }
  files = next;
  for (const file of added) {
    const li = document.createElement('li'), detail = document.createElement('span');
    const fileInfo = document.createElement('span'), size = document.createElement('small');
    fileInfo.className = 'queue-file';
    size.textContent = formatBytes(file.size);
    const actions = document.createElement('div');
    actions.className = 'batch-order';
    const icon = document.createElement('span'), label = document.createElement('span');
    const row = { element: li, detail, icon, label, terminal: false };
    for (const [key, title, direction] of [['up', 'Subir', -1], ['down', 'Bajar', 1]]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = title;
      button.setAttribute('aria-label', `${title} ${file.name}`);
      button.addEventListener('click', () => moveFile(row, direction));
      row[key] = button;
      actions.append(button);
    }
    fileInfo.append(file.name, size, actions);
    detail.className = 'queue-detail';
    icon.className = 'queue-icon';
    icon.setAttribute('aria-hidden', 'true');
    detail.append(icon, label);
    li.append(fileInfo, detail);
    showRow(row, B.waiting);
    rows.push(row);
    results.append(li);
  }
  showStatus(B.selected(files.length));
  controls();
}
input.addEventListener('change', () => { select(input.files); input.value = ''; });
zone.addEventListener('click', () => input.click());
window.addEventListener('dragover', event => {
  if (!event.dataTransfer?.types.includes('Files')) return;
  event.preventDefault();
  const over = !input.disabled && zone.contains(event.target);
  zone.classList.toggle('is-dragging', over);
  event.dataTransfer.dropEffect = over ? 'copy' : 'none';
});
window.addEventListener('dragleave', event => {
  if (!zone.contains(event.relatedTarget)) zone.classList.remove('is-dragging');
});
window.addEventListener('drop', event => {
  zone.classList.remove('is-dragging');
  const list = event.dataTransfer?.files;
  if (!list?.length) return;
  event.preventDefault();
  if (zone.contains(event.target) || event.target === input) select(list);
}, true);

start.addEventListener('click', async () => {
  if (start.disabled) return;
  const restoreFocus = document.activeElement === start;
  controller = new AbortController();
  clearWarnings();
  progress.hidden = false;
  progress.max = files.length;
  progress.value = 0;
  controls();
  if (restoreFocus && [start, document.body].includes(document.activeElement)) cancel.focus();
  let packing = false;
  try {
    const result = await runBatch(files, {
      engine, signal: controller.signal, createZip: () => new globalThis.JSZip(),
      update(index, stage, first, second) {
        const row = rows[index];
        row.stage = stage;
        row.terminal = terminal.has(stage);
        if (row.terminal) progress.value = index + 1;
        if (stage === 'failed') {
          const reason = Object.hasOwn(B, first) ? B[first] : Object.hasOwn(T, first) ? T[first] : null;
          showRow(row, `${B.failed}: ${typeof reason === 'string' ? reason : T.renderError}`, 'error');
        } else if (stage === 'success') showRow(row, B.success(first), 'success');
        else if (stage === 'cancelled') showRow(row, B.cancelled);
        else {
          const message = B.converting(index + 1, rows.length);
          if (status.textContent !== message) showStatus(message, 'working');
          showRow(row, `Convirtiendo · ${typeof T[stage] === 'function' ? T[stage](first, second) : T[stage]}`, 'working');
        }
      },
      warn(index, messages) { showWarnings(rows[index], messages); },
      zipProgress(percent) {
        if (!packing) {
          packing = true;
          showStatus(B.packing, 'working');
          progress.setAttribute('aria-label', 'Progreso de empaquetado del ZIP');
          progress.max = 100;
        }
        progress.value = percent;
      }
    });
    archive = result?.archive ?? null;
    if (!result) {
      clearWarnings();
      for (const row of rows) if (!row.terminal || row.stage === 'success') {
        showRow(row, B.cancelled);
      }
      showStatus(B.stopped);
    } else showStatus(archive ? B.done(result.successful) : B.empty, archive ? 'success' : 'error');
  } catch { showStatus(B.zipError, 'error'); }
  finally {
    files = [];
    controller = null;
    progress.hidden = true;
    progress.setAttribute('aria-label', 'Progreso del lote');
    controls();
    if (restoreFocus && [cancel, document.body].includes(document.activeElement)) {
      (archive ? download : zone).focus();
    }
  }
});
cancel.addEventListener('click', () => {
  if (!controller || controller.signal.aborted) return;
  controller.abort();
  showStatus(B.cancelling, 'working');
  controls();
});
download.addEventListener('click', () => {
  if (download.disabled) return;
  if (!downloadUrl) downloadUrl = URL.createObjectURL(archive);
  clearTimeout(revokeTimer);
  const anchor = document.createElement('a');
  anchor.href = downloadUrl;
  anchor.download = 'PDedalo-lote.zip';
  document.body.append(anchor);
  try { anchor.click(); showStatus(B.downloaded, 'success'); }
  catch { clearUrl(); showStatus(B.downloadError, 'error'); }
  finally { anchor.remove(); }
  if (downloadUrl) revokeTimer = setTimeout(clearUrl, 60000);
});
window.addEventListener('pagehide', () => { controller?.abort(); clearUrl(); archive = null; files = []; });
