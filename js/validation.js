import { LIMITS as L } from './config.js';
import { T, PrototypeError as E } from './texts.js';
import { inspectZip, readBounded } from './zip-check.js';

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const VML = 'urn:schemas-microsoft-com:vml';
const MAIN = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml';
export function validateFile(file) {
  if (!file || !/\.docx$/i.test(file.name)) throw new E('extension');
  if (!file.size || file.size > L.inputBytes) throw new E('inputLimit');
}
function parseXml(bytes) {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw new E('xml');
  const xml = new DOMParser().parseFromString(text, 'application/xml');
  if (xml.querySelector('parsererror')) throw new E('xml');
  return xml;
}
function internalTarget(name, target) {
  if (!target || /[\\:#?%\x00-\x1f]/.test(target) || target.startsWith('//')) return null;
  const base = name === '_rels/.rels' ? '' : name.replace(/_rels\/[^/]+\.rels$/, '');
  const parts = (target.startsWith('/') ? target.slice(1) : base + target).split('/');
  const resolved = [];
  for (const part of parts) {
    if (part === '..') { if (!resolved.length) return null; resolved.pop(); }
    else if (part && part !== '.') resolved.push(part);
  }
  return resolved.join('/');
}
const raster = /\.(png|jpe?g|gif|webp|bmp)$/i;
// Con keepLayout (LibreOffice) también se conservan imágenes vectoriales y fuentes incrustadas.
const layoutMedia = /\.(emf|wmf|svg|tiff?|odttf|ttf|otf)$/i;
async function inspectImage(bytes, name) {
  const type = /\.jpe?g$/i.test(name) ? 'image/jpeg' : `image/${name.split('.').pop().toLowerCase()}`;
  // Decodificar también puede consumir memoria antes de conocer las dimensiones.
  // El límite de píxeles no es una protección absoluta contra imágenes hostiles.
  let bitmap;
  try {
    bitmap = await createImageBitmap(new Blob([bytes], { type }));
    if (bitmap.width * bitmap.height > L.imagePixels || bitmap.width > L.canvasSide || bitmap.height > L.canvasSide) throw new E('captureLimit');
  } catch (error) { throw error instanceof E ? error : new E('assetError'); }
  finally { bitmap?.close(); }
}

// keepLayout: el destino es LibreOffice, que representa cuadros de texto VML, imágenes
// vectoriales, vistas previas de objetos OLE y fuentes incrustadas. Se mantienen las mismas
// protecciones (límites, relaciones externas, HTML incrustado, controles y binarios OLE),
// pero no se aplanan ni se descartan esos elementos, y no se decodifican las imágenes.
export async function prepareDocument(buffer, onProgress = () => {}, { keepLayout = false } = {}) {
  if (buffer.byteLength > L.inputBytes) throw new E('inputLimit');
  const entries = inspectZip(buffer);
  let zip;
  try { zip = await globalThis.JSZip.loadAsync(buffer, { createFolders: false }); }
  catch { throw new E('zip'); }
  if (Object.keys(zip.files).length !== entries.size) throw new E('zip');
  const clean = new globalThis.JSZip();
  const xmlParts = new Map();
  const removedRelationships = new Map();
  const budget = { actual: 0 };
  let external = 0, omitted = 0, images = 0, textBoxes = 0, index = 0, mainFound = false, officeFound = false, contentFound = false;
  for (const [name, meta] of entries) {
    onProgress(++index, entries.size);
    if (meta.directory) continue;
    const bytes = await readBounded(zip.file(name), meta, budget);
    if (/\.(xml|rels)$/i.test(name)) {
      let xml;
      try { xml = parseXml(bytes); } catch { throw new E('xml'); }
      if (name === '[Content_Types].xml') {
        mainFound = [...xml.getElementsByTagNameNS('*', 'Override')].some(n => n.getAttribute('PartName') === '/word/document.xml' && n.getAttribute('ContentType') === MAIN);
      }
      if (name.endsWith('.rels')) {
        const removed = new Set();
        removedRelationships.set(name.replace(/_rels\/([^/]+)\.rels$/, '$1'), removed);
        for (const rel of [...xml.getElementsByTagNameNS('*', 'Relationship')]) {
          const target = internalTarget(name, rel.getAttribute('Target'));
          if (rel.getAttribute('TargetMode')?.toLowerCase() === 'external' || !target) { removed.add(rel.getAttribute('Id')); rel.remove(); external++; continue; }
          if (name === '_rels/.rels' && /\/officeDocument$/.test(rel.getAttribute('Type')) && target === 'word/document.xml') officeFound = true;
          const kind = rel.getAttribute('Type') || '';
          const blocked = keepLayout ? /\/(aFChunk|oleObject|package|control|attachedTemplate)$/ : /\/(aFChunk|oleObject|package|control|font|attachedTemplate)$/;
          const image = keepLayout ? raster.test(target) || layoutMedia.test(target) : raster.test(target);
          if (!entries.has(target) || blocked.test(kind) || (/\/image$/.test(kind) && !image)) { removed.add(rel.getAttribute('Id')); rel.remove(); omitted++; }
        }
      } else {
        // El renderizador delega los cuadros VML en foreignObject, excluido
        // del marco local. Conserva su texto en el flujo de Word.
        for (const picture of keepLayout ? [] : [...xml.getElementsByTagNameNS(W, 'pict')]) {
          const boxes = [...picture.getElementsByTagNameNS(VML, 'textbox')];
          if (!boxes.length) continue;
          const text = xml.createElementNS(W, 'w:t');
          text.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve');
          text.textContent = boxes.flatMap(box => [...box.getElementsByTagNameNS(W, 'p')]
            .map(paragraph => [...paragraph.getElementsByTagNameNS(W, 't')].map(run => run.textContent).join('')))
            .filter(Boolean).join(' ');
          picture.replaceWith(text);
          textBoxes += boxes.length;
        }
        for (const node of [...xml.getElementsByTagName('*')]) {
          // Con keepLayout se conserva w:object (su imagen de vista previa) sin el objeto OLE.
          if ((keepLayout ? ['altChunk', 'control', 'OLEObject', 'script', 'iframe'] : ['altChunk', 'object', 'control', 'OLEObject', 'script', 'iframe']).includes(node.localName)) { node.remove(); omitted++; continue; }
          // VML y otros XML pueden incluir referencias que no usan .rels.
          for (const attr of [...node.attributes]) {
            if (['src', 'href'].includes(attr.localName.toLowerCase())) { node.removeAttributeNode(attr); external++; }
          }
        }
      }
      if (name === 'word/document.xml') {
        if (xml.documentElement.namespaceURI !== W || xml.documentElement.localName !== 'document') throw new E('structure');
        contentFound = [...xml.getElementsByTagNameNS(W, 't')].some(n => n.textContent.trim()) || xml.getElementsByTagNameNS(W, 'drawing').length > 0 || xml.getElementsByTagNameNS(W, 'pict').length > 0;
      }
      xmlParts.set(name, xml);
    } else if (raster.test(name)) {
      if (!keepLayout) await inspectImage(bytes, name);
      images++;
      clean.file(name, bytes);
    } else if (keepLayout && layoutMedia.test(name)) {
      clean.file(name, bytes);
    } else { omitted++; }
    // Mantiene la interfaz receptiva entre partes, sin prometer cancelar XML/ZIP síncrono.
    await new Promise(resolve => setTimeout(resolve, 0));
  }
  zip = null;
  if (!mainFound || !officeFound) throw new E('structure');
  if (!contentFound) throw new E('empty');
  for (const [name, xml] of xmlParts) {
    const removed = removedRelationships.get(name);
    if (removed?.size) {
      for (const node of [...xml.getElementsByTagName('*')]) {
        for (const attr of [...node.attributes]) {
          if (!/\/relationships$/.test(attr.namespaceURI || '') || !removed.has(attr.value)) continue;
          // Mantener texto de hipervínculos; retirar imágenes bloqueadas en vez
          // de dejarlas como <img src="null"> y fallar la espera de recursos.
          if (node.localName === 'hyperlink') node.removeAttributeNode(attr);
          else {
            let visual = node;
            while (visual.parentElement && !['drawing', 'pict', 'object'].includes(visual.localName) && visual.parentElement !== xml.documentElement) visual = visual.parentElement;
            if (['drawing', 'pict', 'object'].includes(visual.localName)) visual.remove();
            else node.remove();
          }
        }
      }
    }
    clean.file(name, new XMLSerializer().serializeToString(xml));
  }
  const warnings = keepLayout ? [T.loFontWarning, T.loPaginationWarning] : [T.fontWarning, T.paginationWarning];
  if (external) warnings.push(T.external(external));
  if (omitted) warnings.push(T.omitted(omitted));
  if (images && !keepLayout) warnings.push(T.images(images));
  if (textBoxes) warnings.push(T.textBoxes(textBoxes));
  // Paquete temporal saneado solo en memoria. STORE evita recomprimir contenido.
  const data = await clean.generateAsync({ type: 'arraybuffer', compression: 'STORE' });
  return { data, warnings };
}
