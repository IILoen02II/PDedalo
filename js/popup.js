import { BATCH_LIMITS } from './config.js';
import { T, documentWarnings, formatBytes } from './texts.js';
import { validateFile } from './validation.js';
import { openDocxTab } from './file-transfer.js';
import { runBatch } from './batch-runner.js';

const $ = id => document.getElementById(id);
const input = $('popup-file'), drop = $('drop-zone'), convert = $('popup-convert');
const list = $('popup-files'), status = $('popup-status'), preview = $('popup-preview');
const menu = $('popup-tools'), conversion = $('conversion-view'), back = $('popup-back');
const frame = $('popup-engine'), download = $('popup-download'), errors = $('popup-errors');
const warnings = $('popup-warnings');
let files = [];
let working = false;
let result, url, revokeTimer;

function clearDownloadUrl() {
  clearTimeout(revokeTimer);
  if (url) URL.revokeObjectURL(url);
  url = null;
}

function clearResult() {
  result = null;
  clearDownloadUrl();
  errors.replaceChildren();
  errors.hidden = true;
  warnings.replaceChildren();
  warnings.hidden = true;
}

function addWarnings(messages) {
  for (const message of messages) {
    const item = document.createElement('li');
    item.textContent = message;
    warnings.append(item);
  }
  warnings.hidden = !warnings.children.length;
}

function showStatus(message = '', state = 'error') {
  status.hidden = !message;
  status.dataset.state = state;
  status.textContent = message;
}

function update() {
  const multiple = files.length > 1;
  // Se reutiliza el mismo botón: conserva foco, clic, teclado y suelta.
  drop.classList.toggle('is-compact', files.length > 0);
  for (const node of drop.querySelectorAll('.upload-initial')) node.hidden = files.length > 0;
  drop.querySelector('.upload-more').hidden = !files.length;
  convert.textContent = multiple ? `Convertir ${files.length} archivos` : 'Convertir a PDF';
  convert.disabled = working || !frame.contentWindow?.engine || !files.length;
  preview.setAttribute('aria-disabled', String(working));
  download.hidden = !result;
  download.disabled = working;
  download.textContent = multiple ? 'Descargar ZIP' : 'Descargar PDF';
  drop.disabled = working;
  back.disabled = working;
  for (const button of list.querySelectorAll('button')) button.disabled = working || button.dataset.edge === 'true';
}

menu.addEventListener('click', event => {
  const images = event.target.closest('#popup-images');
  if (!images && !event.target.closest('[data-tool-docx]')) return;
  menu.hidden = true;
  conversion.hidden = Boolean(images);
  $('popup-images-view').hidden = !images;
  (images ? $('compose-drop') : drop).focus();
});
back.addEventListener('click', () => {
  conversion.hidden = true;
  menu.hidden = false;
  menu.querySelector('[data-tool-docx]').focus();
});
$('popup-images-back').addEventListener('click', () => {
  $('popup-images-view').hidden = true;
  menu.hidden = false;
  $('popup-images').focus();
});

function renderFiles() {
  list.replaceChildren();
  list.hidden = files.length === 0;
  for (const [index, file] of files.entries()) {
    const row = document.createElement('li');
    const info = document.createElement('span');
    info.className = 'queue-file';
    const size = document.createElement('small');
    size.textContent = formatBytes(file.size);
    info.append(file.name, size);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Quitar';
    remove.setAttribute('aria-label', `Quitar ${file.name}, archivo ${index + 1}`);
    remove.addEventListener('click', () => {
      files.splice(index, 1);
      clearResult();
      renderFiles();
      showStatus();
      const buttons = list.querySelectorAll('button');
      (buttons[Math.min(index, buttons.length - 1)] ?? drop).focus();
    });
    row.append(info, remove);
    if (files.length > 1) {
      const order = document.createElement('div');
      order.className = 'popup-order';
      for (const [label, offset] of [['Subir', -1], ['Bajar', 1]]) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = label;
        button.setAttribute('aria-label', `${label} ${file.name}`);
        const target = index + offset;
        button.dataset.edge = String(target < 0 || target >= files.length);
        button.addEventListener('click', () => {
          [files[index], files[target]] = [files[target], files[index]];
          clearResult();
          showStatus();
          renderFiles();
          const moved = list.children[target].querySelector('.popup-order');
          const buttons = [...moved.querySelectorAll('button:not(:disabled)')];
          (buttons.find(item => item.textContent === label) ?? buttons[0]).focus();
        });
        order.append(button);
      }
      row.append(order);
    }
    list.append(row);
  }
  update();
}

function addFiles(selection) {
  if (working || !selection.length) return;
  const next = [...files, ...selection];
  if (next.length > BATCH_LIMITS.files) {
    showStatus(`El máximo es ${BATCH_LIMITS.files} archivos. Se conservó tu selección.`);
    return;
  }
  if (next.reduce((total, file) => total + file.size, 0) > BATCH_LIMITS.inputBytes) {
    showStatus(`El máximo total es ${formatBytes(BATCH_LIMITS.inputBytes)}. Se conservó tu selección.`);
    return;
  }
  try {
    for (const file of selection) validateFile(file);
  } catch (error) {
    showStatus(error.message);
    return;
  }
  files = next;
  clearResult();
  showStatus();
  renderFiles();
}

drop.addEventListener('click', () => input.click());
input.addEventListener('change', () => { addFiles(input.files); input.value = ''; });
window.addEventListener('dragover', event => {
  if (!event.dataTransfer?.types.includes('Files')) return;
  event.preventDefault();
  const over = !working && drop.contains(event.target);
  drop.classList.toggle('is-dragging', over);
  event.dataTransfer.dropEffect = over ? 'copy' : 'none';
});
window.addEventListener('dragleave', event => {
  if (!drop.contains(event.relatedTarget)) drop.classList.remove('is-dragging');
});
window.addEventListener('drop', event => {
  drop.classList.remove('is-dragging');
  const transfer = event.dataTransfer;
  if (!transfer?.files.length && !transfer?.types.includes('Files')) return;
  event.preventDefault();
  if (drop.contains(event.target)) addFiles(transfer.files);
});

async function openFiles(mode) {
  if (!files.length || working) return;
  working = true;
  update();
  showStatus('Abriendo la herramienta con tu selección…', 'working');
  const delivery = chrome.runtime.connect({ name: 'pdedalo-popup-delivery' });
  try {
    await openDocxTab(files, mode);
    files = [];
    clearResult();
    showStatus();
  } catch {
    showStatus('No se pudo entregar la selección. Vuelve a intentarlo.');
  } finally {
    delivery.disconnect();
    working = false;
    renderFiles();
    if (document.activeElement === document.body && files.length) {
      (mode === 'convert' ? convert : preview).focus();
    }
  }
}

convert.addEventListener('click', () => {
  if (!convert.disabled) void convertHere();
});
preview.addEventListener('click', event => {
  if (working) { event.preventDefault(); return; }
  if (!files.length) return;
  event.preventDefault();
  void openFiles(files.length === 1 ? 'preview' : 'batch');
});
frame.addEventListener('load', update);

async function convertHere() {
  const engine = frame.contentWindow.engine;
  const batch = files.length > 1;
  clearResult();
  working = true;
  update();
  showStatus(T.reading, 'working');
  const progress = message => showStatus(message, 'working');
  try {
    if (batch) {
      const { archive, successful } = await runBatch(files, {
        engine, signal: new AbortController().signal, createZip: () => new frame.contentWindow.JSZip(),
        update(index, stage, code) {
          if (stage === 'failed') {
            const item = document.createElement('li');
            item.textContent = `${files[index].name}: ${typeof T[code] === 'string' ? T[code] : 'No pudo incluirse en el ZIP.'}`;
            errors.append(item);
            errors.hidden = false;
          } else if (stage === 'reading') progress(`Procesando archivo ${index + 1} de ${files.length}…`);
        },
        warn(index, messages) {
          const specific = documentWarnings(messages);
          // Los avisos generales encabezan la lista y no se repiten.
          if (!warnings.children.length) addWarnings(messages.filter(text => !specific.includes(text)));
          addWarnings(specific.map(text => `${files[index].name}: ${text}`));
        },
        zipProgress: () => progress('Preparando el ZIP…')
      });
      if (archive) result = { blob: archive, name: 'PDedalo-lote.zip' };
      showStatus(archive ? `ZIP listo: ${successful} PDF.` : 'El lote no produjo ningún PDF.', archive ? 'success' : 'error');
    } else {
      const [file] = files;
      const rendered = await engine.render(await file.arrayBuffer(), (n, total) => progress(T.validating(n, total)), () => progress(T.rendering));
      addWarnings(rendered.warnings);
      const blob = await engine.pdf((n, total) => progress(T.capturing(n, total)));
      result = { blob, name: file.name.replace(/\.docx$/i, '') + '.pdf' };
      showStatus('PDF listo para descargar.', 'success');
    }
  } catch (error) {
    showStatus(typeof T[error?.code] === 'string' ? T[error.code] : T.captureError);
  } finally {
    engine.clear();
    working = false;
    update();
    if (document.activeElement === document.body) (result && !download.disabled ? download : convert).focus();
  }
}

download.addEventListener('click', () => {
  if (download.disabled || !result) return;
  if (!url) url = URL.createObjectURL(result.blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = result.name;
  document.body.append(anchor);
  try { anchor.click(); showStatus(T.done, 'success'); }
  catch { showStatus('No se pudo iniciar la descarga. Vuelve a intentarlo.'); }
  finally { anchor.remove(); }
  clearTimeout(revokeTimer);
  revokeTimer = setTimeout(clearDownloadUrl, 60000);
});
window.addEventListener('pagehide', clearDownloadUrl);
update();
