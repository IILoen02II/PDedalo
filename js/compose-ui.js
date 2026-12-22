import { COMPOSE_LIMITS, composeFileBytes, isComposeMode } from './compose-config.js';
import { composePdf, inspectSource } from './pdf-compose.js';
import { openComposeTab } from './file-transfer.js';
import { deliveryToken, receiveFiles } from './receive-files.js';
import { formatBytes } from './texts.js';
import { protectWork } from './work-guard.js';
import { setPoster } from './poster.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const popup = document.body.classList.contains('popup');
const mode = popup ? 'imagenes' : params.get('modo');
const imageMode = mode === 'imagenes';
const embedded = params.get('embedded') === '1';
const input = $('compose-files'), list = $('compose-list'), save = $('compose-save'), swap = $('compose-swap');
const open = $('compose-new').querySelector('a'), status = $('compose-status'), errors = $('compose-errors');
const drop = $('compose-drop'), back = $('popup-images-back');
const unit = imageMode ? 'imágenes' : 'PDF';
let selection = [], busy = false, dragged, downloadUrl, revokeTimer;
// El popup se cierra al perder el foco; su aviso visible explica esta limitación.
// La confirmación de trabajo sin guardar corresponde a las pestañas completas.
if (!popup) protectWork(() => busy || selection.length > 0);

function report(text, state = 'neutral') {
  status.textContent = text;
  status.dataset.state = state;
}

function issues(messages = []) {
  errors.hidden = !messages.length;
  errors.replaceChildren(...messages.map(message => {
    const item = document.createElement('li');
    item.textContent = message;
    return item;
  }));
}

function limitMessage() {
  return `Hasta ${COMPOSE_LIMITS.files} ${unit} por operación.`;
}

function controls() {
  input.disabled = busy;
  $('compose-stage')?.classList.toggle('has-file', selection.length > 0);
  if (drop) {
    drop.disabled = busy;
    drop.classList.toggle('is-compact', selection.length > 0);
    for (const node of drop.querySelectorAll('.upload-initial')) node.hidden = selection.length > 0;
    drop.querySelector('.upload-more').hidden = !selection.length;
  }
  if (back) back.disabled = busy;
  save.disabled = busy || selection.length < (imageMode ? 1 : 2);
  swap.hidden = imageMode || selection.length !== 2;
  swap.disabled = busy;
  $('compose-selection').hidden = !selection.length;
  $('compose-order-help').hidden = selection.length < 2;
  $('compose-limit').textContent = limitMessage();
  if (busy) open.setAttribute('aria-disabled', 'true');
  else open.removeAttribute('aria-disabled');
}

function clearDownload() {
  clearTimeout(revokeTimer);
  if (downloadUrl) URL.revokeObjectURL(downloadUrl);
  downloadUrl = null;
}

function move(source, target, focus) {
  if (busy || !source || !target || source === target) return;
  const index = selection.indexOf(target);
  selection.splice(selection.indexOf(source), 1);
  selection.splice(index, 0, source);
  renderList();
  if (focus) {
    const row = list.children[index];
    const button = row.querySelector(`[data-action="${focus}"]`);
    (button.disabled ? row.querySelector('[data-action="remove"]') : button).focus();
  }
  report(`«${source.file.name}» ahora está en la posición ${index + 1}.`);
}

function renderList() {
  list.replaceChildren();
  for (const [index, source] of selection.entries()) {
    const item = document.createElement('li');
    const info = document.createElement('div');
    const name = document.createElement('strong');
    name.textContent = source.file.name;
    const position = document.createElement('span');
    position.className = 'sheet-position';
    position.textContent = index + 1;
    position.setAttribute('aria-hidden', 'true');
    item.append(position);
    info.append(name);
    const details = document.createElement('small');
    details.textContent = imageMode ? `Página ${index + 1} · ${formatBytes(source.file.size)}`
      : `${source.pages} ${source.pages === 1 ? 'página' : 'páginas'}`;
    info.append(details);
    if (imageMode) {
      const thumbnail = document.createElement('img');
      thumbnail.src = source.thumbnail;
      thumbnail.alt = '';
      thumbnail.draggable = false;
      item.append(thumbnail);
    } else {
      const cover = document.createElement('span');
      cover.className = 'icon file-icon';
      cover.setAttribute('aria-hidden', 'true');
      item.append(cover);
    }
    item.append(info);
    const actions = document.createElement('div');
    actions.className = 'compose-item-actions';
    function button(action, label, handler, disabled = false) {
      const node = document.createElement('button');
      node.type = 'button';
      node.dataset.action = action;
      node.textContent = label;
      node.setAttribute('aria-label', `${label} ${source.file.name}, archivo ${index + 1}`);
      node.disabled = busy || disabled;
      node.addEventListener('click', handler);
      actions.append(node);
    }
    if (selection.length > 1) {
      button('up', 'Subir', () => move(source, selection[index - 1], 'up'), index === 0);
      button('down', 'Bajar', () => move(source, selection[index + 1], 'down'), index === selection.length - 1);
      item.draggable = !busy;
      item.addEventListener('dragstart', event => {
        dragged = source;
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', String(index));
      });
      item.addEventListener('dragend', () => { dragged = null; });
      item.addEventListener('dragover', event => {
        if (!dragged || busy) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
      });
      item.addEventListener('drop', event => {
        if (!dragged) return;
        event.preventDefault();
        move(dragged, source);
        dragged = null;
      });
    }
    button('remove', 'Quitar', () => {
      if (busy) return;
      selection.splice(index, 1);
      if (source.thumbnail) URL.revokeObjectURL(source.thumbnail);
      issues();
      renderList();
      const neighbor = list.children[Math.min(index, selection.length - 1)];
      (neighbor?.querySelector('[data-action="remove"]') ?? drop ?? input).focus();
      report(selection.length ? `Se quitó «${source.file.name}».` : 'Agrega archivos para comenzar.');
    });
    item.append(actions);
    list.append(item);
  }
  controls();
}

async function addFiles(files) {
  if (busy || !files.length) return;
  busy = true;
  issues();
  renderList();
  report('Abriendo archivos…', 'working');
  const failures = [];
  try {
    let size = selection.reduce((sum, source) => sum + source.file.size, 0);
    let pages = selection.reduce((sum, source) => sum + source.pages, 0);
    for (const file of files) {
      try {
        if (selection.length >= COMPOSE_LIMITS.files) throw new Error(limitMessage() + ' Quita un archivo para agregar otro.');
        if (!file.size || file.size > composeFileBytes(mode)) {
          throw new Error(`Usa un archivo de hasta ${formatBytes(composeFileBytes(mode))}.`);
        }
        if (size + file.size > COMPOSE_LIMITS.totalBytes) throw new Error('El total supera 80 MiB.');
        const source = await inspectSource(file, mode, PDFLib);
        if (pages + source.pages > COMPOSE_LIMITS.totalPages) {
          if (source.thumbnail) URL.revokeObjectURL(source.thumbnail);
          throw new Error('El total supera 400 páginas.');
        }
        selection.push(source);
        size += file.size;
        pages += source.pages;
      } catch (error) { failures.push(`${file.name}: ${error.message}`); }
    }
    report(selection.length ? `${selection.length} ${selection.length === 1 ? 'archivo listo' : 'archivos listos'}.` : 'Agrega archivos para comenzar.');
  } finally {
    busy = false;
    issues(failures);
    renderList();
  }
}

input.addEventListener('change', () => {
  const files = Array.from(input.files);
  input.value = '';
  void addFiles(files);
});
if (drop) {
  drop.addEventListener('click', () => input.click());
  // Solo una zona gestiona la suelta; la lista usa sus propios eventos para ordenar.
  window.addEventListener('dragover', event => {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    const over = !busy && drop.contains(event.target);
    drop.classList.toggle('is-dragging', over);
    if (over) event.dataTransfer.dropEffect = 'copy';
  });
  window.addEventListener('dragleave', event => {
    if (!drop.contains(event.relatedTarget)) drop.classList.remove('is-dragging');
  });
  window.addEventListener('drop', event => {
    drop.classList.remove('is-dragging');
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    if (drop.contains(event.target)) void addFiles(Array.from(event.dataTransfer.files));
  });
}
swap.addEventListener('click', () => {
  if (swap.hidden || swap.disabled) return;
  selection.reverse();
  renderList();
  report('Se intercambió el orden.');
});
open.addEventListener('click', async event => {
  if (!busy && !selection.length) return;
  event.preventDefault();
  if (busy) return;
  busy = true;
  renderList();
  report('Transfiriendo la selección…', 'working');
  const delivery = popup ? chrome.runtime.connect({ name: 'pdedalo-popup-delivery' }) : null;
  try {
    await openComposeTab(selection.map(source => source.file), mode);
    report('La selección está disponible en la nueva pestaña.', 'success');
  } catch { report('No se pudo transferir la selección. Vuelve a intentarlo.', 'error'); }
  finally { delivery?.disconnect(); busy = false; renderList(); }
});
save.addEventListener('click', async () => {
  if (busy || selection.length < (imageMode ? 1 : 2)) return;
  busy = true;
  renderList();
  issues();
  report('Preparando el PDF…', 'working');
  try {
    const bytes = await composePdf(selection, mode, PDFLib);
    clearDownload();
    downloadUrl = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = imageMode ? 'imagenes-pdedalo.pdf' : 'pdf-unido-pdedalo.pdf';
    link.click();
    revokeTimer = setTimeout(clearDownload, 60_000);
    report('Se inició la descarga del PDF.', 'success');
  } catch (error) { report(`No se pudo guardar el PDF. ${error.message}`, 'error'); }
  finally { busy = false; renderList(); }
});

async function initialize() {
  if (!isComposeMode(mode)) {
    input.disabled = true;
    report('Elige Unir PDF o Imágenes a PDF en el menú.', 'error');
    return;
  }
  const title = imageMode ? 'Imágenes a PDF' : 'Unir PDF';
  if (!popup) document.title = `${title} · PDedalo`;
  setPoster($('compose-title'), title);
  save.textContent = imageMode ? 'Convertir a PDF' : 'Unir PDF';
  input.accept = imageMode ? '.jpg,.jpeg,.png,image/jpeg,image/png' : '.pdf,application/pdf';
  document.body.classList.toggle('embedded-editor', embedded);
  $('compose-new').hidden = !embedded && !popup;
  open.href = popup ? 'tool.html#imagenes' : `componer.html?modo=${mode}`;
  document.querySelector(`.tools-grid a[href="tool.html#${mode}"]`)?.setAttribute('aria-current', 'page');
  const token = deliveryToken();
  if (token) {
    busy = true;
    controls();
    report('Recuperando archivos…', 'working');
    const received = await receiveFiles(token).catch(() => null);
    busy = false;
    if (received?.mode === 'pdf-compose') {
      await addFiles(received.files);
      return;
    }
    report('No se pudo recuperar la selección. Puedes agregar los archivos aquí.', 'error');
  } else report('Agrega archivos para comenzar.');
  controls();
}
void initialize();
window.addEventListener('pagehide', event => {
  clearDownload();
  if (!event.persisted) {
    for (const source of selection) if (source.thumbnail) URL.revokeObjectURL(source.thumbnail);
    selection = [];
  }
});
