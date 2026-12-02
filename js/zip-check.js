import { LIMITS as L } from './config.js';
import { PrototypeError as E } from './texts.js';

// Inspeccionamos el directorio central ANTES de pedir a JSZip que descomprima.
// No se admiten ZIP64, volúmenes múltiples, rutas ambiguas ni entradas duplicadas.
export function inspectZip(buffer) {
  const v = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  const u16 = p => v.getUint16(p, true);
  const u32 = p => v.getUint32(p, true);
  if (v.byteLength < 22 || u32(0) !== 0x04034b50) throw new E('notZip');
  let end = -1;
  for (let p = v.byteLength - 22; p >= Math.max(0, v.byteLength - 65557); p--) {
    if (u32(p) === 0x06054b50 && p + 22 + u16(p + 20) === v.byteLength) { end = p; break; }
  }
  if (end < 0) throw new E('zip');
  const count = u16(end + 10), size = u32(end + 12), start = u32(end + 16);
  if (u16(end + 4) || u16(end + 6) || u16(end + 8) !== count || count === 65535 || start + size !== end) throw new E('zip');
  if (count > L.entries) throw new E('zipLimit');
  let p = start, expanded = 0;
  const entries = new Map();
  for (let i = 0; i < count; i++) {
    if (p + 46 > end || u32(p) !== 0x02014b50) throw new E('zip');
    const flags = u16(p + 8), method = u16(p + 10), crc = u32(p + 16);
    const packed = u32(p + 20), unpacked = u32(p + 24);
    const nl = u16(p + 28), xl = u16(p + 30), cl = u16(p + 32), offset = u32(p + 42);
    if (flags & 1) throw new E('encrypted');
    if (![0, 8].includes(method) || u16(p + 34) || [packed, unpacked, offset].includes(0xffffffff) || p + 46 + nl + xl + cl > end) throw new E('zip');
    let name;
    try { name = new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(p + 46, p + 46 + nl)); }
    catch { throw new E('zip'); }
    if (!name || /[\x00-\x1f\\:#?%]/.test(name) || name.startsWith('/') || name.split('/').some(x => x === '..' || x === '.') || entries.has(name)) throw new E('zip');
    // La cabecera local debe corresponder a la central (evita dos interpretaciones).
    if (offset + 30 > start || u32(offset) !== 0x04034b50 || u16(offset + 6) !== flags || u16(offset + 8) !== method) throw new E('zip');
    const localNameLength = u16(offset + 26), localExtra = u16(offset + 28);
    const dataStart = offset + 30 + localNameLength + localExtra;
    if (dataStart + packed > start || localNameLength !== nl || !bytes.subarray(offset + 30, offset + 30 + nl).every((b, j) => b === bytes[p + 46 + j])) throw new E('zip');
    if (!(flags & 8) && (u32(offset + 14) !== crc || u32(offset + 18) !== packed || u32(offset + 22) !== unpacked)) throw new E('zip');
    expanded += unpacked;
    if (unpacked > L.entryBytes || expanded > L.expandedBytes || (/\.(xml|rels)$/i.test(name) && unpacked > L.xmlBytes)) throw new E('zipLimit');
    entries.set(name, { unpacked, packed, crc, directory: name.endsWith('/') });
    p += 46 + nl + xl + cl;
  }
  if (p !== end) throw new E('zip');
  for (const required of ['[Content_Types].xml', '_rels/.rels', 'word/document.xml']) {
    if (!entries.has(required)) throw new E('structure');
  }
  return entries;
}

const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = (n & 1) ? (0xedb88320 ^ (n >>> 1)) : (n >>> 1);
  return n >>> 0;
});
export function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = crcTable[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// El flujo público permite contar los bytes reales. pause() no es un aborto duro:
// sigue habiendo trabajo síncrono y asignaciones internas fuera de nuestro control.
export function readBounded(entry, expected, budget) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let length = 0, stopped = false;
    const stream = entry.internalStream('uint8array');
    const fail = code => { stopped = true; stream.pause(); chunks.length = 0; reject(new E(code)); };
    stream.on('data', chunk => {
      if (stopped) return;
      length += chunk.length;
      budget.actual += chunk.length;
      if (length > expected.unpacked || length > L.entryBytes || budget.actual > L.expandedBytes) { fail('zipLimit'); return; }
      chunks.push(chunk);
    });
    stream.on('error', () => { if (!stopped) fail('zip'); });
    stream.on('end', () => {
      if (stopped) return;
      if (length !== expected.unpacked) { fail('zip'); return; }
      const bytes = new Uint8Array(length);
      let p = 0;
      for (const chunk of chunks) { bytes.set(chunk, p); p += chunk.length; }
      chunks.length = 0;
      if (crc32(bytes) !== expected.crc) { fail('zip'); return; }
      resolve(bytes);
    });
    stream.resume();
  });
}
