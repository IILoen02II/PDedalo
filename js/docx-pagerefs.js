// Números de página de los campos PAGEREF (índices de Word, tablas de ilustraciones y
// referencias «ver página»). El DOCX guarda el último resultado que calculó Word, que
// puede estar desfasado; Word los vuelve a calcular al exportar a PDF y LibreOffice no.
// Regenerar el índice en LibreOffice cambia su formato (aplica de nuevo los estilos TDC),
// así que se hace lo mismo que Word: se conserva el texto del índice y solo se rellenan
// los números.
//
// 1. planPageRefs añade un marcador propio junto a cada marcador citado por un PAGEREF
//    y otro al principio de cada sección (para saber dónde reinicia la numeración).
// 2. El documento marcado se convierte una vez; el PDF trae esos marcadores como
//    destinos con nombre, de los que se obtiene la hoja física de cada uno.
// 3. finish calcula el número impreso de cada hoja (inicio y formato de cada sección)
//    y escribe ese número como resultado de cada PAGEREF del documento original.

export const MARK = 'PDedaloRef', SECTION = 'PDedaloSec';

const FIELD = /<w:fldChar\b[^>]*?(?:\/>|>[\s\S]*?<\/w:fldChar>)|<w:instrText\b[^>]*?(?:\/>|>[\s\S]*?<\/w:instrText>)/g;
const FIELD_OR_TEXT = new RegExp(`${FIELD.source}|<w:t(?:\\s[^>]*)?>[^<]*<\\/w:t>|<w:t(?:\\s[^>]*)?\\/>`, 'g');
const attr = (tag, name) => tag.match(new RegExp(`\\sw:${name}="([^"]*)"`))?.[1];
const decode = text => text.replace(/<[^>]*>/g, '').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const escapeXml = text => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

function replaceRanges(text, ranges) {
  let out = '', last = 0;
  for (const [start, end, value = ''] of ranges.sort((a, b) => a[0] - b[0])) {
    out += text.slice(last, start) + value;
    last = end;
  }
  return out + text.slice(last);
}

// Destino de un PAGEREF, o null si usa modificadores que no se calculan aquí
// (\p «encima/debajo» o un formato numérico propio).
export function pageRefTarget(instr) {
  const m = instr.match(/^\s*PAGEREF\s+(?:"([^"]+)"|(\S+))([\s\S]*)$/);
  if (!m) return null;
  const switches = m[3];
  if (/\\p\b/.test(switches)) return null;
  for (const [, format] of switches.matchAll(/\\\*\s*(\S+)/g)) if (!/^(?:MERGEFORMAT|CHARFORMAT)$/i.test(format)) return null;
  return m[1] ?? m[2];
}

// Recorre los campos con una pila (los PAGEREF van anidados dentro del campo TOC).
// Para cada campo terminado llama a onField con su instrucción, sus marcas y los
// elementos w:t de su resultado que no pertenecen a un campo anidado.
function scanFields(xml, onField) {
  const stack = [];
  for (const m of xml.matchAll(FIELD_OR_TEXT)) {
    const token = m[0], top = stack.at(-1), range = [m.index, m.index + token.length];
    if (token.startsWith('<w:t')) { if (top?.separated) top.texts.push({ range, token }); continue; }
    if (token.startsWith('<w:instrText')) { if (top && !top.separated) top.instr += decode(token); continue; }
    const type = attr(token, 'fldCharType');
    if (type === 'begin') stack.push({ instr: '', separated: false, texts: [] });
    else if (type === 'separate' && top) top.separated = true;
    else if (type === 'end' && top) onField(stack.pop(), range);
  }
}

// Inserta contenido al principio de un párrafo, después de su w:pPr.
function paragraphInsertion(xml, from) {
  const open = /<w:p(?:\s[^>]*)?(\/?)>/g;
  open.lastIndex = from;
  const m = open.exec(xml);
  if (!m) return null;
  const tagEnd = m.index + m[0].length;
  if (m[1]) return { at: m.index, end: tagEnd, wrap: true };
  if (!xml.startsWith('<w:pPr', tagEnd) || xml.startsWith('<w:pPrChange', tagEnd)) return { at: tagEnd };
  let depth = 0;
  const tags = /<w:pPr\b[^>]*?(\/?)>|<\/w:pPr>/g;
  tags.lastIndex = tagEnd;
  for (let t; (t = tags.exec(xml));) {
    if (t[0] === '</w:pPr>') depth--;
    else if (!t[1]) depth++;
    if (depth === 0) return { at: t.index + t[0].length };
  }
  return null;
}

function sections(xml) {
  const list = [];
  for (const m of xml.matchAll(/<w:sectPr\b[^>]*?(?:\/>|>[\s\S]*?<\/w:sectPr>)/g)) {
    const before = xml.lastIndexOf('<w:sectPrChange', m.index), closed = xml.lastIndexOf('</w:sectPrChange>', m.index);
    if (before > closed) continue; // versión anterior guardada por el control de cambios
    const pg = m[0].match(/<w:pgNumType\b[^>]*\/>/)?.[0] ?? '';
    const start = Number.parseInt(attr(pg, 'start'), 10);
    // Una sección que termina en un párrafo: la siguiente empieza en el párrafo posterior.
    const pEnd = xml.indexOf('</w:p>', m.index);
    const bodyLevel = pEnd < 0 || xml.indexOf('</w:pPr>', m.index) > pEnd || xml.indexOf('</w:pPr>', m.index) < 0;
    list.push({ start: Number.isFinite(start) ? start : null, fmt: attr(pg, 'fmt') ?? 'decimal', next: bodyLevel ? null : pEnd + 6 });
  }
  return list;
}

const bookmark = (id, name) => `<w:bookmarkStart w:id="${id}" w:name="${name}"/><w:bookmarkEnd w:id="${id}"/>`;

function roman(n) {
  if (n < 1 || n > 3999) return null;
  let out = '';
  for (const [value, digits] of [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']]) {
    while (n >= value) { out += digits; n -= value; }
  }
  return out;
}
// Formato de número de página de Word (w:pgNumType w:fmt); null si no se admite.
export function formatPageNumber(n, fmt = 'decimal') {
  if (fmt === 'decimal') return String(n);
  if (fmt === 'decimalZero') return n >= 0 && n < 10 ? `0${n}` : String(n);
  if (fmt === 'lowerRoman' || fmt === 'upperRoman') {
    const text = roman(n);
    return text && (fmt === 'upperRoman' ? text.toUpperCase() : text);
  }
  if (fmt === 'lowerLetter' || fmt === 'upperLetter') {
    if (n < 1) return null;
    // Word repite la letra: 27 → AA, 53 → AAA.
    const text = String.fromCharCode(97 + (n - 1) % 26).repeat(Math.floor((n - 1) / 26) + 1);
    return fmt === 'upperLetter' ? text.toUpperCase() : text;
  }
  return null;
}

// Número impreso de cada hoja física. firstPages[k] es la hoja (desde 0) donde empieza
// la sección k; null si no se pudo localizar.
export function pageLabels(sectionList, firstPages, pageCount) {
  if (!sectionList.length || firstPages.some((page, k) => page == null || (k && page < firstPages[k - 1]))) return null;
  const labels = [];
  let number = 0;
  for (let page = 0; page < pageCount; page++) {
    let active = 0;
    while (active + 1 < firstPages.length && firstPages[active + 1] <= page) active++;
    const section = sectionList[active];
    number = page === firstPages[active] && section.start != null ? section.start : number + 1;
    labels.push(formatPageNumber(number, section.fmt));
  }
  return labels;
}

// Prepara la primera conversión. Devuelve null si el documento no tiene PAGEREF.
export function planPageRefs(xml) {
  const targets = new Set();
  scanFields(xml, field => {
    const target = /^\s*PAGEREF\b/.test(field.instr) && pageRefTarget(field.instr);
    if (target) targets.add(target);
  });
  if (!targets.size) return null;
  const ids = [...xml.matchAll(/<w:bookmark(?:Start|End)\b[^>]*\sw:id="(-?\d+)"/g)].map(m => Number(m[1]));
  let id = Math.max(0, ...ids) + 1;
  const ranges = [], marks = new Map();
  for (const target of targets) {
    const start = xml.match(new RegExp(`<w:bookmarkStart\\b[^>]*\\sw:name="${escapeXml(target).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*\\/>`));
    if (!start) continue;
    const name = `${MARK}${marks.size + 1}`;
    marks.set(target, name);
    const end = start.index + start[0].length;
    ranges.push([end, end, bookmark(id++, name)]);
  }
  const sectionList = sections(xml);
  sectionList.forEach((section, k) => {
    section.marker = k ? `${SECTION}${k}` : null;
    if (!k) return;
    const previous = sectionList[k - 1].next;
    const insertion = previous == null ? null : paragraphInsertion(xml, previous);
    if (!insertion) { section.marker = null; return; }
    const mark = bookmark(id++, section.marker);
    if (insertion.wrap) ranges.push([insertion.at, insertion.end, xml.slice(insertion.at, insertion.end).replace(/\/>$/, '>') + mark + '</w:p>']);
    else ranges.push([insertion.at, insertion.at, mark]);
  });
  return {
    xml: replaceRanges(xml, ranges),
    markers: [...marks.values(), ...sectionList.map(s => s.marker).filter(Boolean)],
    // pageOf(nombre) devuelve la hoja física (desde 0) de un marcador, o null.
    finish(pageOf, pageCount) {
      const firstPages = sectionList.map((section, k) => k ? (section.marker ? pageOf(section.marker) : null) : 0);
      const labels = pageLabels(sectionList, firstPages, pageCount);
      if (!labels) return { xml, updated: 0 };
      const result = [];
      let updated = 0;
      scanFields(xml, (field, end) => {
        const target = /^\s*PAGEREF\b/.test(field.instr) && pageRefTarget(field.instr);
        const page = target && marks.has(target) ? pageOf(marks.get(target)) : null;
        const label = page == null ? null : labels[page];
        if (!label || !field.separated) return;
        const value = escapeXml(label);
        if (field.texts.length) {
          field.texts.forEach(({ range, token }, i) => {
            const open = token.endsWith('/>') ? token.slice(0, -2) + '>' : token.slice(0, token.indexOf('>') + 1);
            result.push([...range, `${open}${i ? '' : value}</w:t>`]);
          });
        } else {
          // Resultado vacío: se añade una ejecución antes de la que cierra el campo.
          let run = end[0];
          do run = xml.lastIndexOf('<w:r', run - 1); while (run > 0 && !/^<w:r[\s>]/.test(xml.slice(run, run + 5)));
          if (run < 0) return;
          result.push([run, run, `<w:r><w:t>${value}</w:t></w:r>`]);
        }
        updated++;
      });
      return { xml: updated ? replaceRanges(xml, result) : xml, updated };
    }
  };
}
