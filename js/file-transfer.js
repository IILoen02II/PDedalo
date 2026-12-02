import { PDF_TRANSFER_CHUNK } from './pdf-operations.js';

function encode(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export async function openNumberTab(file, options) {
  return openWithFiles([file], { mode: 'pdf-number', size: file.size, options });
}

export async function openComposeTab(files, tool) {
  const entries = files.map(({ name, size }) => ({ name, size }));
  return openWithFiles(files, { mode: 'pdf-compose', entries, tool });
}

export function openDocxTab(files, mode) {
  return openWithFiles(files, { mode }, false);
}

async function openWithFiles(files, details, chunked = true) {
  const send = (step, payload) => chrome.runtime.sendMessage({ type: 'pdedalo-stage', step, ...payload });
  const count = chunked ? files.reduce((sum, file) => sum + Math.ceil(file.size / PDF_TRANSFER_CHUNK), 0) : files.length;
  const token = await send('begin', { ...details, count });
  if (!token) throw new Error('No se pudo iniciar la entrega');
  try {
    // Un PDF de 50 MB codificado en un solo mensaje superaría el límite de Chrome.
    for (const file of files) {
      const chunkSize = chunked ? PDF_TRANSFER_CHUNK : file.size;
      for (let offset = 0; offset < file.size; offset += chunkSize) {
        const part = file.slice(offset, offset + chunkSize);
        const data = await encode(part);
        if (!await send('append', { token, name: file.name, size: part.size, data })) throw new Error('Entrega incompleta');
      }
    }
    if (!await send('open', { token })) throw new Error('No se pudo abrir la pestaña');
  } catch (error) {
    void send('discard', { token }).catch(() => {});
    throw error;
  }
}
