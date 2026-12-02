import { BATCH_LIMITS } from './config.js';
import { validateFile } from './validation.js';

export function selectionProblem(files, limits = BATCH_LIMITS) {
  if (files.length > limits.files) return 'countLimit';
  if (Array.from(files).reduce((bytes, file) => bytes + file.size, 0) > limits.inputBytes) return 'totalInputLimit';
  return null;
}

function uniqueName(original, used) {
  const base = original.replace(/\.docx$/i, '').replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').trim() || 'documento';
  let candidate = `${base}.pdf`;
  for (let n = 2; used.has(candidate.normalize('NFC').toLowerCase()); n++) candidate = `${base} (${n}).pdf`;
  used.add(candidate.normalize('NFC').toLowerCase());
  return candidate;
}

// Cancelación cooperativa: no se limpia el DOM mientras el motor aún lo usa.
export async function runBatch(files, { engine, createZip, signal, update = () => {}, warn = () => {}, zipProgress = () => {}, limits = BATCH_LIMITS }) {
  const problem = selectionProblem(files, limits);
  if (problem) throw new Error(problem);
  const names = new Set();
  const zip = createZip();
  const checkpoint = () => signal.throwIfAborted();
  let bytes = 0, successful = 0;
  for (const [index, file] of files.entries()) {
    if (signal.aborted) break;
    let fallback = 'renderError';
    try {
      update(index, 'reading');
      validateFile(file);
      let buffer = await file.arrayBuffer();
      let rendered;
      try {
        checkpoint();
        rendered = await engine.render(buffer, (n, total) => {
          checkpoint();
          update(index, 'validating', n, total);
        }, () => {
          checkpoint();
          update(index, 'rendering');
        });
      } finally { buffer = null; }
      checkpoint();
      // Se entregan antes de capturar para conservarlos aunque falle el PDF.
      warn(index, rendered?.warnings ?? []);
      fallback = 'captureError';
      update(index, 'preparing');
      const blob = await engine.pdf((n, total) => {
        checkpoint();
        update(index, 'capturing', n, total);
      });
      checkpoint();
      if (bytes + blob.size > limits.pdfBytes) {
        update(index, 'failed', 'totalPdfLimit');
        continue;
      }
      const data = await blob.arrayBuffer();
      checkpoint();
      const name = uniqueName(file.name, names);
      zip.file(name, data);
      bytes += blob.size;
      successful++;
      update(index, 'success', name);
    } catch (error) {
      if (signal.aborted) update(index, 'cancelled');
      else update(index, 'failed', error?.code || fallback);
    } finally { engine.clear(); }
  }
  if (signal.aborted) return null;
  if (!successful) return { archive: null, successful };
  // Los PDF ya contienen JPEG. STORE evita recomprimirlos.
  try {
    const archive = await zip.generateAsync({ type: 'blob', compression: 'STORE' }, ({ percent }) => {
      // JSZip no ofrece abortar generateAsync; se descarta el resultado al terminar.
      if (!signal.aborted) zipProgress(percent);
    });
    return signal.aborted ? null : { archive, successful };
  } catch (error) {
    if (signal.aborted) return null;
    throw error;
  }
}
