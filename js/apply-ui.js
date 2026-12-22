import { getDocument, AnnotationMode } from '../lib/pdfjs/pdf.mjs';
import '../lib/pdfjs/pdf.worker.mjs';
import { APPLY_LIMITS, APPLY_TOOLS } from './apply-config.js';
import { clampPlacement, describeParts, imageName, imagePlan, overlayPairs, partName, readStampOptions,
  splitGroups, trimBounds } from './apply-logic.js';
import { overlayPdf, pageGeometry, signPdf, singlePagePdf, splitPdf, unsupportedImages, watermarkPdf } from './apply-pdf.js';
import { parsePageRange } from './pdf-operations.js';
import { formatBytes } from './texts.js';
import { protectWork } from './work-guard.js';
import { setPoster } from './poster.js';
import { fileLine } from './file-line.js';

const $ = id => document.getElementById(id);
const { PDFDocument } = PDFLib;
const embedded = new URLSearchParams(location.search).get('embedded') === '1';
document.body.classList.toggle('embedded-editor', embedded);
const WITH_RANGE = new Set(['pdf-imagenes', 'marca', 'superponer']);
const WITH_STAGE = new Set(['marca', 'superponer', 'firmar']);
let tool = 'dividir', session = null, busy = false, controller = null, downloadUrl = null, revokeTimer = null;
let overlaySource = null, stampImage = null, signature = null, previewIndex = 0, drawToken = 0, previewTimer = 0;
let placement = { x: .1, y: .7, width: .3 };
protectWork(() => Boolean(session) || busy);

const tick = () => new Promise(resolve => setTimeout(resolve, 0));
const fileBase = name => name.replace(/\.pdf$/i, '').replace(/[\\/:*?"<>|]+/g, '_') || 'documento';
const aborted = () => new DOMException('Cancelado', 'AbortError');

function report(message, state = 'neutral') {
  $('apply-status').textContent = message;
  $('apply-status').dataset.state = state;
}
function clearDownload() {
  clearTimeout(revokeTimer);
  if (downloadUrl) URL.revokeObjectURL(downloadUrl);
  downloadUrl = null;
}
function release(old) { if (old) void old.task.destroy().catch(() => {}); }

async function readPdfFile(file) {
  if (!file.size || file.size > APPLY_LIMITS.pdfBytes) throw new Error('Elige un PDF de hasta 50 MB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!new TextDecoder().decode(bytes.subarray(0, 1024)).includes('%PDF-')) {
    throw new Error('El archivo no tiene una cabecera PDF válida.');
  }
  const pdf = await PDFDocument.load(bytes, { updateMetadata: false }).catch(error => {
    throw new Error(error.name === 'EncryptedPDFError'
      ? 'Este PDF está protegido con contraseña. Abre una copia sin contraseña.'
      : 'No se pudo leer el PDF. Puede que esté dañado o no sea compatible.');
  });
  const count = pdf.getPageCount();
  if (!count || count > APPLY_LIMITS.pages) throw new Error(`Se admiten PDF de 1 a ${APPLY_LIMITS.pages} páginas.`);
  return { bytes, pdf, count };
}
const openPreview = bytes => getDocument({ data: bytes.slice(), useWasm: false, enableXfa: false, useSystemFonts: true,
  maxImageSize: APPLY_LIMITS.imagePixels });

async function loadPdf(file) {
  if (!file || busy) return;
  busy = true;
  controls();
  report('Leyendo el PDF…', 'working');
  let task;
  try {
    const { bytes, pdf, count } = await readPdfFile(file);
    task = openPreview(bytes);
    const preview = await task.promise.catch(() => { throw new Error('No se pudo preparar la vista previa de este PDF.'); });
    if (preview.numPages !== count) throw new Error('No se pudo comprobar el número de páginas del PDF.');
    release(session);
    clearDownload();
    session = { file, name: fileBase(file.name), bytes, pdf, count, task, preview };
    task = null;
    previewIndex = 0;
    fileLine($('apply-info'), file, count);
    report('El PDF está listo.', 'success');
  } catch (error) {
    if (task) void task.destroy().catch(() => {});
    report(error.message || 'No se pudo abrir el PDF.', 'error');
  } finally {
    busy = false;
    refresh();
  }
}

// ---------- Datos de cada herramienta ----------
function selectedPages() {
  const text = $('apply-range').value;
  return text.trim() ? parsePageRange(text, session.count) : Array.from({ length: session.count }, (_, index) => index);
}
const splitMode = () => document.querySelector('input[name="split-mode"]:checked').value;
function currentGroups() { return splitGroups(splitMode(), $('split-value').value, session.count); }
function stampOptions() {
  return readStampOptions({
    kind: $('stamp-kind').value, text: $('stamp-text').value, image: stampImage, opacity: $('stamp-opacity').value,
    angle: $('stamp-angle').value, size: $('stamp-size').value, position: $('stamp-position').value, color: $('stamp-color').value
  });
}
function overlayOptions() {
  const opacity = Number($('overlay-opacity').value);
  if (!(opacity >= 5 && opacity <= 100)) throw new Error('La opacidad va del 5 % al 100 %.');
  return { opacity: opacity / 100, under: $('overlay-layer').value === 'under', repeat: $('overlay-repeat').checked };
}
function imageSettings() {
  const format = $('image-format').value, dpi = Number($('image-dpi').value);
  const pages = selectedPages();
  const plan = imagePlan(pages.map(index => pageGeometry(session.pdf.getPages()[index])), dpi);
  return { format, dpi, pages, plan, quality: APPLY_LIMITS.jpegQuality[$('image-quality').value] };
}

// Devuelve el motivo por el que aún no se puede guardar, o '' si todo está listo.
function problem() {
  if (!session) return '';
  try {
    if (tool === 'dividir') currentGroups();
    else if (tool === 'pdf-imagenes') {
      const found = session.unsupported ??= unsupportedImages(session.pdf, PDFLib);
      if (found.length) {
        throw new Error('Este PDF contiene imágenes escaneadas en un formato que no se puede dibujar aquí (JPEG 2000, JBIG2, fax o de más de 24 megapíxeles). Se omitirían sin avisar, así que no se convierte.');
      }
      imageSettings();
    } else if (tool === 'marca') { selectedPages(); stampOptions(); }
    else if (tool === 'superponer') {
      selectedPages(); overlayOptions();
      if (!overlaySource) throw new Error('Elige el segundo PDF que se superpondrá.');
    } else if (tool === 'firmar' && !signature) throw new Error('Dibuja tu firma y pulsa «Usar la firma dibujada», o carga una imagen.');
  } catch (error) { return error.message; }
  return '';
}

function summary() {
  if (!session) return;
  try {
    if (tool === 'dividir') {
      const groups = currentGroups();
      $('split-summary').textContent = `Se crearán ${groups.length} ${groups.length === 1 ? 'archivo' : 'archivos'}${groups.length > 1 ? ' en un ZIP' : ''}.`;
      $('split-parts').replaceChildren(...describeParts(groups).map(text => {
        const item = document.createElement('li'), name = document.createElement('strong');
        const cut = text.indexOf(':');
        name.textContent = text.slice(0, cut);
        item.append(name, text.slice(cut + 1));
        return item;
      }));
    } else if (tool === 'pdf-imagenes') {
      const { plan, pages, format } = imageSettings();
      const first = plan[0];
      $('image-summary').textContent = `${pages.length} ${pages.length === 1 ? 'imagen' : 'imágenes'} ${format.toUpperCase()} de ${first.width} × ${first.height} px la primera, en un ZIP.`;
    } else if (tool === 'superponer' && overlaySource) {
      const pairs = overlayPairs(selectedPages(), overlaySource.getPageCount(), $('overlay-repeat').checked);
      $('overlay-note').textContent = `Se superpondrá en ${pairs.length} de ${selectedPages().length} páginas. «Debajo» no se ve si la página original tiene un fondo opaco. Las anotaciones del segundo PDF no se copian.`;
    }
  } catch { $('split-parts').replaceChildren(); $('split-summary').textContent = ''; $('image-summary').textContent = ''; }
}

function controls() {
  $('apply-stage-view').classList.toggle('has-file', Boolean(session));
  $('split-result').hidden = tool !== 'dividir';
  $('image-summary').hidden = tool !== 'pdf-imagenes';
  $('apply-file').disabled = busy;
  const reason = busy ? '' : problem();
  const issue = $('apply-problem');
  issue.hidden = !reason;
  issue.textContent = reason;
  for (const id of ['split-value', 'apply-range']) $(id).toggleAttribute('aria-invalid', Boolean(reason) && !busy);
  $('apply-save').disabled = busy || !session || Boolean(reason);
  $('apply-cancel').hidden = !busy || !controller;
  $('apply-progress').hidden = !busy;
  $('split-value-box').hidden = splitMode() === 'each';
  $('split-value-label').textContent = splitMode() === 'every' ? 'Páginas por archivo, por ejemplo 5' : 'Rangos, por ejemplo 1–3, 4–7, 8';
  $('image-quality-box').hidden = $('image-format').value !== 'jpeg';
  $('stamp-text-box').hidden = $('stamp-kind').value !== 'text';
  $('stamp-image-box').hidden = $('stamp-kind').value !== 'image';
  $('stamp-color-box').hidden = $('stamp-kind').value !== 'text';
}

function refresh() {
  controls();
  summary();
  scheduleStage();
}

// ---------- Vista previa ----------
function scheduleStage() {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(() => void drawStage(), APPLY_LIMITS.previewDelay);
}
async function renderTo(doc, number, canvas, maxWidth) {
  const page = await doc.getPage(number);
  const base = page.getViewport({ scale: 1 });
  const density = Math.min(globalThis.devicePixelRatio || 1, 2);
  const scale = Math.min(maxWidth / base.width, 2.5) * density;
  const viewport = page.getViewport({ scale });
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  canvas.style.width = `${Math.round(viewport.width / density)}px`;
  await page.render({ canvas, viewport, background: '#ffffff', annotationMode: AnnotationMode.ENABLE }).promise;
  page.cleanup();
}
async function drawStage() {
  const stage = $('apply-stage');
  stage.hidden = !session || !WITH_STAGE.has(tool);
  if (stage.hidden) return;
  const token = ++drawToken;
  const canvas = $('stage-canvas');
  // La página entera y la barra de acciones deben caber en una pantalla normal.
  const size = pageRatio();
  const maxWidth = Math.max(240, Math.min(stage.clientWidth - 40, 640, 620 * size.width / size.height));
  $('stage-label').textContent = `Página ${previewIndex + 1} de ${session.count}`;
  $('stage-prev').disabled = previewIndex === 0;
  $('stage-next').disabled = previewIndex >= session.count - 1;
  let temp;
  try {
    let source = session.preview, number = previewIndex + 1;
    if (tool !== 'firmar' && !problem()) {
      const chosen = selectedPages().includes(previewIndex);
      if (chosen) {
        const copy = await singlePagePdf(session.pdf, previewIndex, PDFLib);
        if (tool === 'marca') await watermarkPdf(copy, [0], stampOptions(), PDFLib);
        else {
          const options = overlayOptions();
          const pairs = overlayPairs([previewIndex], overlaySource.getPageCount(), options.repeat).map(pair => ({ ...pair, page: 0 }));
          await overlayPdf(copy, overlaySource, pairs, options, PDFLib);
        }
        temp = openPreview(await copy.save());
        source = await temp.promise;
        number = 1;
      }
    }
    if (token !== drawToken) return;
    await renderTo(source, number, canvas, maxWidth);
    if (token === drawToken) placeSignature();
  } catch { if (token === drawToken) report('No se pudo dibujar la vista previa de esta página.', 'error'); }
  finally { if (temp) void temp.destroy().catch(() => {}); }
}

// ---------- Firma visual ----------
const pad = $('sign-pad');
const padContext = pad.getContext('2d');
let drawing = false, drewAnything = false;
function padPoint(event) {
  const rect = pad.getBoundingClientRect();
  return [(event.clientX - rect.left) * pad.width / rect.width, (event.clientY - rect.top) * pad.height / rect.height];
}
pad.addEventListener('pointerdown', event => {
  drawing = true;
  pad.setPointerCapture(event.pointerId);
  padContext.lineWidth = 3; padContext.lineCap = 'round'; padContext.lineJoin = 'round'; padContext.strokeStyle = '#111111';
  const [x, y] = padPoint(event);
  padContext.beginPath(); padContext.moveTo(x, y); padContext.lineTo(x + .01, y); padContext.stroke();
  drewAnything = true;
});
pad.addEventListener('pointermove', event => {
  if (!drawing) return;
  const [x, y] = padPoint(event);
  padContext.lineTo(x, y); padContext.stroke();
});
for (const name of ['pointerup', 'pointercancel']) pad.addEventListener(name, () => { drawing = false; });
$('sign-clear').addEventListener('click', () => {
  padContext.clearRect(0, 0, pad.width, pad.height);
  drewAnything = false;
});
function setSignature(next) {
  if (signature?.url) URL.revokeObjectURL(signature.url);
  signature = next;
  $('sign-img').src = next?.url ?? '';
  $('sign-current').textContent = next ? 'Firma lista. Arrástrala sobre la página para colocarla.' : '';
  refresh();
}
$('sign-use').addEventListener('click', async () => {
  const data = padContext.getImageData(0, 0, pad.width, pad.height);
  const box = drewAnything ? trimBounds(data.data, pad.width, pad.height) : null;
  if (!box) { $('sign-current').textContent = 'Dibuja primero tu firma en el lienzo.'; return; }
  const margin = 4;
  const out = document.createElement('canvas');
  out.width = box.width + 2 * margin; out.height = box.height + 2 * margin;
  out.getContext('2d').drawImage(pad, box.x, box.y, box.width, box.height, margin, margin, box.width, box.height);
  const blob = await new Promise(resolve => out.toBlob(resolve, 'image/png'));
  setSignature({ bytes: new Uint8Array(await blob.arrayBuffer()), type: 'image/png', ratio: out.width / out.height, url: URL.createObjectURL(blob) });
});
async function readImage(file) {
  if (!file) return null;
  if (!file.size || file.size > APPLY_LIMITS.imageBytes) throw new Error('Elige una imagen de hasta 10 MB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = [137, 80, 78, 71].every((byte, index) => bytes[index] === byte) ? 'image/png'
    : bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 ? 'image/jpeg' : '';
  if (!type) throw new Error('El archivo debe ser una imagen PNG o JPG.');
  let bitmap;
  try { bitmap = await createImageBitmap(new Blob([bytes], { type })); }
  catch { throw new Error('No se pudo abrir la imagen. Puede estar dañada.'); }
  const { width, height } = bitmap;
  bitmap.close();
  if (width > APPLY_LIMITS.imageSide || height > APPLY_LIMITS.imageSide || width * height > APPLY_LIMITS.imagePixels) {
    throw new Error('La imagen excede 8 192 px por lado o 24 megapíxeles.');
  }
  return { bytes, type, ratio: width / height, url: URL.createObjectURL(new Blob([bytes], { type })) };
}
$('sign-image').addEventListener('change', async event => {
  const [file] = event.target.files;
  event.target.value = '';
  try { const image = await readImage(file); if (image) setSignature(image); }
  catch (error) { $('sign-current').textContent = error.message; }
});
$('stamp-image').addEventListener('change', async event => {
  const [file] = event.target.files;
  event.target.value = '';
  try {
    const image = await readImage(file);
    if (image) { URL.revokeObjectURL(image.url); stampImage = { bytes: image.bytes, type: image.type }; report('La imagen de la marca está lista.', 'success'); }
  } catch (error) { stampImage = null; report(error.message, 'error'); }
  refresh();
});

const signBox = $('sign-box');
function pageRatio() {
  const geometry = pageGeometry(session.pdf.getPages()[previewIndex]);
  return { width: geometry.width, height: geometry.height };
}
function placeSignature() {
  const show = tool === 'firmar' && Boolean(session) && Boolean(signature);
  signBox.hidden = !show;
  $('sign-help').hidden = !show;
  if (!show) return;
  placement = clampPlacement({ ...placement, width: Number($('sign-size').value) / 100 || placement.width }, signature.ratio, pageRatio());
  Object.assign(signBox.style, { left: `${placement.x * 100}%`, top: `${placement.y * 100}%`, width: `${placement.width * 100}%` });
}
function movePlacement(dx, dy) {
  placement = clampPlacement({ ...placement, x: placement.x + dx, y: placement.y + dy }, signature.ratio, pageRatio());
  placeSignature();
}
function announcePlacement() {
  report(`Firma a ${Math.round(placement.x * 100)} % del borde izquierdo y ${Math.round(placement.y * 100)} % del superior.`, 'neutral');
}
signBox.addEventListener('pointerdown', event => {
  event.preventDefault();
  signBox.setPointerCapture(event.pointerId);
  signBox.dataset.drag = `${event.clientX},${event.clientY}`;
  signBox.focus();
});
signBox.addEventListener('pointermove', event => {
  if (!signBox.dataset.drag) return;
  const [x, y] = signBox.dataset.drag.split(',').map(Number);
  const rect = $('stage-canvas').getBoundingClientRect();
  signBox.dataset.drag = `${event.clientX},${event.clientY}`;
  movePlacement((event.clientX - x) / rect.width, (event.clientY - y) / rect.height);
});
for (const name of ['pointerup', 'pointercancel']) signBox.addEventListener(name, () => {
  if (signBox.dataset.drag) { delete signBox.dataset.drag; announcePlacement(); }
});
signBox.addEventListener('keydown', event => {
  const step = event.shiftKey ? .05 : .01;
  const move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
  if (!move) return;
  event.preventDefault();
  movePlacement(...move);
  announcePlacement();
});

// ---------- Guardar ----------
function checkSize(total) {
  if (total > APPLY_LIMITS.outputBytes) throw new Error('El resultado superaría los 100 MiB. Elige menos páginas o una resolución menor.');
}
const pdfBlob = bytes => { checkSize(bytes.length); return new Blob([bytes], { type: 'application/pdf' }); };
const reload = () => PDFDocument.load(session.bytes, { updateMetadata: false });

async function runSplit(signal, progress) {
  const groups = currentGroups();
  const parts = [];
  let total = 0;
  for (const [index, group] of groups.entries()) {
    if (signal.aborted) throw aborted();
    progress(index, groups.length);
    const bytes = await splitPdf(session.pdf, group, PDFLib);
    total += bytes.length; checkSize(total);
    parts.push({ name: partName(session.name, group, index, groups.length), bytes });
    await tick();
  }
  if (parts.length === 1) return { blob: pdfBlob(parts[0].bytes), name: parts[0].name };
  const zip = new JSZip();
  for (const part of parts) zip.file(part.name, part.bytes, { compression: 'STORE' });
  return { blob: await zip.generateAsync({ type: 'blob', compression: 'STORE' }), name: `${session.name}-dividido.zip` };
}

async function runImages(signal, progress) {
  const { format, pages, plan, quality } = imageSettings();
  const zip = new JSZip();
  const extension = format === 'jpeg' ? 'jpg' : 'png';
  let total = 0;
  for (const [position, index] of pages.entries()) {
    if (signal.aborted) throw aborted();
    progress(position, pages.length);
    const page = await session.preview.getPage(index + 1);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: plan[position].width / base.width });
    const canvas = document.createElement('canvas');
    canvas.width = plan[position].width; canvas.height = plan[position].height;
    try {
      const task = page.render({ canvas, viewport, background: '#ffffff', annotationMode: AnnotationMode.ENABLE });
      signal.addEventListener('abort', () => task.cancel(), { once: true });
      await task.promise;
      const blob = await new Promise((resolve, reject) => canvas.toBlob(result => result ? resolve(result) : reject(new Error('No se pudo crear la imagen.')),
        `image/${format}`, format === 'jpeg' ? quality : undefined));
      total += blob.size; checkSize(total);
      zip.file(imageName(session.name, index, session.count, extension), blob, { compression: 'STORE' });
    } catch (error) {
      if (signal.aborted) throw aborted();
      throw error;
    } finally { canvas.width = 0; canvas.height = 0; page.cleanup(); }
    await tick();
  }
  return { blob: await zip.generateAsync({ type: 'blob', compression: 'STORE' }), name: `${session.name}-imagenes.zip` };
}

async function runStamp() {
  const options = stampOptions(), pages = selectedPages();
  const copy = await reload();
  await watermarkPdf(copy, pages, options, PDFLib);
  return { blob: pdfBlob(await copy.save()), name: `${session.name}-marca.pdf` };
}

async function runOverlay() {
  const options = overlayOptions(), pages = selectedPages();
  const pairs = overlayPairs(pages, overlaySource.getPageCount(), options.repeat);
  if (!pairs.length) throw new Error('El segundo PDF no cubre ninguna de las páginas elegidas.');
  const copy = await reload();
  const { empty } = await overlayPdf(copy, overlaySource, pairs, options, PDFLib);
  if (empty) throw new Error('Alguna página del segundo PDF está vacía o no se puede copiar. No se creó ningún archivo.');
  return { blob: pdfBlob(await copy.save()), name: `${session.name}-superpuesto.pdf`, note: `Se superpuso en ${pairs.length} ${pairs.length === 1 ? 'página' : 'páginas'}.` };
}

async function runSign() {
  const copy = await reload();
  await signPdf(copy, previewIndex, signature, placement, PDFLib);
  return { blob: pdfBlob(await copy.save()), name: `${session.name}-firmado.pdf`, note: `Firma colocada en la página ${previewIndex + 1}.` };
}

$('apply-save').addEventListener('click', async () => {
  if ($('apply-save').disabled) return;
  const used = tool;
  controller = new AbortController();
  busy = true;
  controls();
  report('Preparando el archivo…', 'working');
  try {
    const progress = (done, total) => report(`Procesando ${done + 1} de ${total}…`, 'working');
    const run = { dividir: runSplit, 'pdf-imagenes': runImages, marca: runStamp, superponer: runOverlay, firmar: runSign }[used];
    const result = await run(controller.signal, progress);
    if (controller.signal.aborted) throw aborted();
    clearDownload();
    downloadUrl = URL.createObjectURL(result.blob);
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = result.name;
    link.click();
    revokeTimer = setTimeout(clearDownload, 60_000);
    report(`Se inició la descarga: ${result.name} (${formatBytes(result.blob.size)}). ${result.note ?? ''}`.trim(), 'success');
  } catch (error) {
    report(error.name === 'AbortError' ? 'Se canceló. No se descargó nada.' : error.message || 'No se pudo guardar. Vuelve a intentarlo.', error.name === 'AbortError' ? 'neutral' : 'error');
  } finally {
    controller = null;
    busy = false;
    refresh();
    $('apply-save').focus();
  }
});
$('apply-cancel').addEventListener('click', () => controller?.abort());

// ---------- Cableado ----------
$('apply-file').addEventListener('change', event => {
  const [file] = event.target.files;
  event.target.value = '';
  void loadPdf(file);
});
$('overlay-file').addEventListener('change', async event => {
  const [file] = event.target.files;
  event.target.value = '';
  if (!file) return;
  try {
    const { pdf, count } = await readPdfFile(file);
    overlaySource = pdf;
    fileLine($('overlay-info'), file, count);
  } catch (error) { overlaySource = null; $('overlay-info').textContent = error.message; }
  refresh();
});
$('stage-prev').addEventListener('click', () => { previewIndex = Math.max(0, previewIndex - 1); void drawStage(); });
$('stage-next').addEventListener('click', () => { previewIndex = Math.min(session.count - 1, previewIndex + 1); void drawStage(); });
$('sign-size').addEventListener('input', placeSignature);
for (const id of ['split-value', 'apply-range', 'image-format', 'image-dpi', 'image-quality', 'stamp-kind', 'stamp-text', 'stamp-opacity',
  'stamp-angle', 'stamp-size', 'stamp-position', 'stamp-color', 'overlay-layer', 'overlay-opacity', 'overlay-repeat', 'sign-size']) {
  $(id).addEventListener('input', refresh);
  $(id).addEventListener('change', refresh);
}
for (const radio of document.querySelectorAll('input[name="split-mode"]')) radio.addEventListener('change', refresh);

function setTool(focus = false) {
  const requested = location.hash.slice(1);
  tool = Object.hasOwn(APPLY_TOOLS, requested) ? requested : 'dividir';
  const { title, action } = APPLY_TOOLS[tool];
  setPoster($('apply-title'), title);
  $('apply-save').textContent = action;
  document.title = `${title} · PDedalo`;
  for (const panel of document.querySelectorAll('[data-panel]')) panel.hidden = panel.dataset.panel !== tool;
  $('apply-range-box').hidden = !WITH_RANGE.has(tool);
  if (session) report('El PDF está listo.', 'success');
  refresh();
  if (focus) $('apply-title').focus();
}
window.addEventListener('hashchange', () => setTool(true));
window.addEventListener('pagehide', event => {
  clearDownload();
  if (!event.persisted) release(session);
});
$('apply-file').disabled = false;
setTool();
