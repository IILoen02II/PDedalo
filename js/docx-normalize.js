// Ajustes acotados al XML de un DOCX antes de entregarlo a LibreOffice, para que
// pagine como Word en casos medidos contra PDF exportados por Word
// (docs/testing/motor-libreoffice.md). No cambia el texto ni el orden del contenido.
//
// 1. Índice con campo TOC y modificador \t (lo que exporta Google Docs): LibreOffice
//    lo reinterpreta, pierde el espaciado directo de los títulos y agrupa los títulos
//    vacíos con keepNext. Se conserva el resultado ya calculado del índice como texto
//    (con sus hipervínculos) y se quitan solo los marcadores de ese campo.
// 2. Altura mínima de fila (trHeight atLeast o sin hRule): Word la aplica al contenido
//    y suma los márgenes de celda superior e inferior; LibreOffice no. Se suman esos
//    márgenes a la altura mínima.

const FIELD = /<w:fldChar\b[^>]*?(?:\/>|>[\s\S]*?<\/w:fldChar>)|<w:instrText\b[^>]*?(?:\/>|>[\s\S]*?<\/w:instrText>)/g;
const TABLE = /<w:tbl(?:\s[^>]*)?>|<\/w:tbl>|<w:tr(?:\s[^>]*)?>|<\/w:tr>|<w:tc(?:\s[^>]*)?>|<\/w:tc>|<w:trHeight\b[^>]*\/>|<w:tcMar>[\s\S]*?<\/w:tcMar>|<w:tblPr>[\s\S]*?<\/w:tblPr>/g;

const attr = (tag, name) => tag.match(new RegExp(`\\sw:${name}="([^"]*)"`))?.[1];

function replaceRanges(text, ranges) {
  let out = '', last = 0;
  for (const [start, end, value = ''] of ranges.sort((a, b) => a[0] - b[0])) {
    out += text.slice(last, start) + value;
    last = end;
  }
  return out + text.slice(last);
}

function staticTocFields(xml) {
  const stack = [], ranges = [];
  let count = 0;
  for (const m of xml.matchAll(FIELD)) {
    const token = m[0], range = [m.index, m.index + token.length];
    if (token.startsWith('<w:instrText')) {
      const top = stack.at(-1);
      if (top && !top.separated) { top.instr += token.replace(/<[^>]*>/g, ''); top.ranges.push(range); }
      continue;
    }
    const type = attr(token, 'fldCharType');
    if (type === 'begin') stack.push({ instr: '', ranges: [range], separated: false });
    else if (type === 'separate' && stack.length) { stack.at(-1).separated = true; stack.at(-1).ranges.push(range); }
    else if (type === 'end' && stack.length) {
      const field = stack.pop();
      if (/^\s*TOC\b/.test(field.instr) && /\\t\s/.test(field.instr)) { ranges.push(...field.ranges, range); count++; }
    }
  }
  return { xml: count ? replaceRanges(xml, ranges) : xml, count };
}

// Márgenes superior e inferior (en twips) de un bloque tblCellMar/tcMar; null si no se indican.
function verticalMargins(block) {
  const side = name => {
    const tag = block?.match(new RegExp(`<w:${name}\\b[^>]*\\/>`))?.[0];
    if (!tag) return null;
    const type = attr(tag, 'type') ?? 'dxa';
    if (type === 'nil') return 0;
    const value = Number.parseFloat(attr(tag, 'w'));
    return type === 'dxa' && Number.isFinite(value) ? value : null;
  };
  return { top: side('top'), bottom: side('bottom') };
}

function tableStyles(stylesXml) {
  const styles = new Map();
  let fallback = null;
  for (const [block] of stylesXml.matchAll(/<w:style\b[^>]*>[\s\S]*?<\/w:style>/g)) {
    const open = block.match(/^<w:style\b[^>]*>/)[0];
    if (attr(open, 'type') !== 'table') continue;
    const id = attr(open, 'styleId');
    const own = block.split('<w:tblStylePr')[0];
    styles.set(id, { parent: own.match(/<w:basedOn w:val="([^"]+)"/)?.[1], margins: verticalMargins(own.match(/<w:tblCellMar>[\s\S]*?<\/w:tblCellMar>/)?.[0]) });
    if (['1', 'true', 'on'].includes(attr(open, 'default'))) fallback = id;
  }
  const resolve = (id, seen = new Set()) => {
    const style = styles.get(id);
    if (!style || seen.has(id)) return { top: 0, bottom: 0 };
    seen.add(id);
    const parent = style.parent ? resolve(style.parent, seen) : { top: 0, bottom: 0 };
    return { top: style.margins.top ?? parent.top, bottom: style.margins.bottom ?? parent.bottom };
  };
  return { fallback, resolve };
}

function rowHeightsWithMargins(xml, stylesXml) {
  const styles = tableStyles(stylesXml);
  const stack = [], ranges = [];
  let count = 0;
  for (const m of xml.matchAll(TABLE)) {
    const token = m[0], top = stack.at(-1);
    if (token.startsWith('<w:tblPr>')) {
      if (top?.kind !== 'tbl') continue;
      const own = verticalMargins(token.match(/<w:tblCellMar>[\s\S]*?<\/w:tblCellMar>/)?.[0]);
      const style = token.match(/<w:tblStyle w:val="([^"]+)"/)?.[1] ?? styles.fallback;
      const inherited = style ? styles.resolve(style) : { top: 0, bottom: 0 };
      top.margins = { top: own.top ?? inherited.top, bottom: own.bottom ?? inherited.bottom };
    } else if (/^<w:tbl[\s>]/.test(token)) stack.push({ kind: 'tbl', margins: styles.fallback ? styles.resolve(styles.fallback) : { top: 0, bottom: 0 } });
    else if (/^<w:tr[\s>]/.test(token)) stack.push({ kind: 'tr', extra: 0, height: null });
    else if (/^<w:tc[\s>]/.test(token)) stack.push({ kind: 'tc', margins: { top: null, bottom: null } });
    else if (token.startsWith('<w:tcMar>')) { if (top?.kind === 'tc') top.margins = verticalMargins(token); }
    else if (token.startsWith('<w:trHeight')) { if (top?.kind === 'tr') top.height = { start: m.index, end: m.index + token.length, token }; }
    else if (token === '</w:tc>' && top?.kind === 'tc') {
      stack.pop();
      const row = stack.at(-1), table = stack.at(-2);
      if (row?.kind === 'tr' && table?.kind === 'tbl') row.extra = Math.max(row.extra, (top.margins.top ?? table.margins.top) + (top.margins.bottom ?? table.margins.bottom));
    } else if (token === '</w:tr>' && top?.kind === 'tr') {
      stack.pop();
      const { height, extra } = top;
      const rule = height && (attr(height.token, 'hRule') ?? 'atLeast');
      const value = height && Number.parseFloat(attr(height.token, 'val'));
      if (rule === 'atLeast' && Number.isFinite(value) && extra > 0) {
        ranges.push([height.start, height.end, height.token.replace(/\sw:val="[^"]*"/, ` w:val="${Math.round(value + extra)}"`)]);
        count++;
      }
    } else if (token === '</w:tbl>' && top?.kind === 'tbl') stack.pop();
  }
  return { xml: count ? replaceRanges(xml, ranges) : xml, count };
}

export function normalizeDocumentXml(documentXml, stylesXml = '') {
  const toc = staticTocFields(documentXml);
  const rows = rowHeightsWithMargins(toc.xml, stylesXml);
  return { xml: rows.xml, applied: { staticToc: toc.count, rowHeights: rows.count } };
}

// Modifica word/document.xml dentro de un JSZip ya cargado y validado.
export async function normalizeDocx(zip) {
  const documentFile = zip.file('word/document.xml');
  if (!documentFile) return { staticToc: 0, rowHeights: 0 };
  const stylesXml = await zip.file('word/styles.xml')?.async('string') ?? '';
  const { xml, applied } = normalizeDocumentXml(await documentFile.async('string'), stylesXml);
  if (applied.staticToc || applied.rowHeights) zip.file('word/document.xml', xml);
  return applied;
}
