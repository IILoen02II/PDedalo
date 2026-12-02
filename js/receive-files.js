export const deliveryToken = () => globalThis.location?.hash.match(/^#document=([\da-f-]{36})$/i)?.[1];

export async function receiveFiles(token, destinationHash = '') {
  const files = [];
  let parts = [];
  let incoming;
  try {
    do {
      incoming = await chrome.runtime.sendMessage({ type: 'pdedalo-take-file', token });
      if (!incoming) throw new Error('Entrega incompleta');
      const bytes = typeof Uint8Array.fromBase64 === 'function'
        ? Uint8Array.fromBase64(incoming.data)
        : Uint8Array.from(atob(incoming.data), character => character.charCodeAt(0));
      if (bytes.length !== incoming.size) throw new Error('Tamaño incorrecto');
      if (incoming.mode === 'pdf-compose') {
        parts.push(bytes);
        if (incoming.lastPart) {
          files.push(new File(parts, incoming.name));
          parts = [];
        }
      } else files.push(new File([bytes], incoming.name));
    } while (incoming.remaining);
    if (parts.length) throw new Error('Entrega incompleta');
    return { files, mode: incoming.mode, options: incoming.options };
  } finally {
    history.replaceState(null, '', location.pathname + location.search + destinationHash);
  }
}
