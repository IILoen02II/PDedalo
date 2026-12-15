// Crea copias modificadas de un DOCX para aislar causas de paginación. No toca el original.
// Uso: node variants.mjs <docx> <salida.docx> <regla[,regla...]>
//   keep   : el primer párrafo tras el índice (w:sdt) empieza página, como hace Word con la cadena keepNext.
//   cover2 : dos párrafos vacíos más antes del índice, como la portada que desborda en Word.
//   sect   : un párrafo vacío que solo lleva sectPr cede el sectPr al párrafo anterior y desaparece.
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const { JSZip } = createRequire(import.meta.url)('../../../tools/fixture-utils.cjs');
const [input, output, rules = ''] = process.argv.slice(2);
const zip = await JSZip.loadAsync(await readFile(input));
let xml = await zip.file('word/document.xml').async('string');
const applied = {};
const stylesRules = [];

for (const rule of rules.split(',').filter(Boolean)) {
  if (rule === 'keep') {
    const end = xml.indexOf('</w:sdt>') + '</w:sdt>'.length;
    const pPr = xml.indexOf('<w:pPr>', end);
    xml = xml.slice(0, pPr + 7) + '<w:pageBreakBefore w:val="1"/>' + xml.slice(pPr + 7);
    applied.keep = 1;
  } else if (rule === 'cover2') {
    const sdt = xml.indexOf('<w:sdt>');
    const start = xml.lastIndexOf('<w:p ', sdt);
    const paragraph = xml.slice(start, sdt);
    xml = xml.slice(0, start) + paragraph + paragraph + xml.slice(start);
    applied.cover2 = 2;
  } else if (rule === 'sect') {
    let count = 0;
    xml = xml.replace(/(<w:p [^>]*>)(<w:pPr>(?:(?!<\/w:pPr>).)*<\/w:pPr>)((?:(?!<\/w:p>).)*?)<\/w:p>(<w:p [^>]*><w:pPr>(?:(?!<\/w:pPr>|<w:sectPr).)*)(<w:sectPr>(?:(?!<\/w:sectPr>).)*<\/w:sectPr>)((?:(?!<\/w:pPr>).)*<\/w:pPr>)((?:(?!<\/w:p>).)*?)<\/w:p>/gs,
      (match, open, pPr, body, nextOpen, sectPr, nextRest, nextBody) => {
        if (/<w:t[ >]/.test(nextBody) || /<w:sectPr/.test(pPr)) return match;
        count++;
        return open + pPr.replace('</w:pPr>', sectPr + '</w:pPr>') + body + '</w:p>';
      });
    applied.sect = count;
  } else if (rule === 'nostyle') {
    // Quita el estilo de título y conserva el formato directo del párrafo.
    let count = 0;
    xml = xml.replace(/<w:pStyle w:val="Heading[1-6]"\/>/g, () => { count++; return ''; });
    applied.nostyle = count;
  } else if (rule === 'chapter') {
    // Como keep, pero el salto va en el primer párrafo con texto tras el índice.
    const end = xml.indexOf('</w:sdt>');
    const text = xml.indexOf('<w:t', end);
    const start = xml.lastIndexOf('<w:p ', text);
    const pPr = xml.indexOf('<w:pPr>', start);
    xml = xml.slice(0, pPr + 7) + '<w:pageBreakBefore w:val="1"/>' + xml.slice(pPr + 7);
    applied.chapter = 1;
  } else if (rule === 'emptykeep') {
    // Un párrafo sin texto no se mantiene con el siguiente.
    let count = 0;
    xml = xml.replace(/<w:p [^>]*>(?:(?!<\/w:p>).)*?<\/w:p>/gs, p => {
      if (/<w:t[ >]|<w:drawing|<w:pict|<w:sectPr/.test(p) || !/<w:keepNext w:val="1"\/>|<w:keepNext\/>/.test(p)) return p;
      count++;
      return p.replace(/<w:keepNext(?: w:val="1")?\/>/, '<w:keepNext w:val="0"/>');
    });
    applied.emptykeep = count;
  } else if (rule === 'decimals') {
    // Google Docs escribe medidas enteras con «.0» (w:w="60.0"); OOXML exige enteros.
    let count = 0;
    xml = xml.replace(/(\sw:[A-Za-z]+=")(-?\d+)\.0+"/g, (match, attribute, number) => { count++; return `${attribute}${number}"`; });
    applied.decimals = count;
  } else if (rule.startsWith('slice:')) {
    // slice:<texto>:<n>: deja solo n párrafos/tablas del cuerpo desde el que contiene el texto (tras el índice).
    const [, text, n] = rule.split(':');
    const bodyStart = xml.indexOf('<w:body>') + 8, bodyEnd = xml.lastIndexOf('<w:sectPr');
    const blocks = [];
    const re = /<w:p\b[^>]*\/>|<w:p\b[^>]*>(?:(?!<\/w:p>).)*?<\/w:p>|<w:tbl>(?:(?!<\/w:tbl>).)*?<\/w:tbl>|<w:sdt>(?:(?!<\/w:sdt>).)*?<\/w:sdt>/gs;
    for (const m of xml.slice(bodyStart, bodyEnd).matchAll(re)) blocks.push(m[0]);
    const tocIndex = blocks.findIndex(b => b.startsWith('<w:sdt>'));
    const first = blocks.findIndex((b, i) => i > tocIndex && b.includes(text));
    const kept = blocks.slice(first, first + Number(n)).map(b => b.replace(/<w:sectPr>(?:(?!<\/w:sectPr>).)*<\/w:sectPr>/gs, ''));
    xml = xml.slice(0, bodyStart) + kept.join('') + xml.slice(bodyEnd);
    applied.slice = kept.length;
  } else if (rule === 'nobookmarks') {
    let count = 0;
    xml = xml.replace(/<w:bookmark(?:Start|End)\b[^>]*\/>/g, () => { count++; return ''; });
    applied.nobookmarks = count;
  } else if (rule.startsWith('toc:')) {
    // toc:not   quita el modificador \t "estilos" del campo TOC.
    // toc:comma quita solo la coma final de la lista de \t.
    // toc:static convierte el índice en texto: sin fldChar ni instrText.
    // toc:nosdt conserva el campo, pero sin el contenedor w:sdt.
    const mode = rule.split(':')[1];
    if (mode === 'not') xml = xml.replace(/ \\t &quot;[^<]*?&quot;/, '');
    else if (mode === 'comma') xml = xml.replace(/,&quot;<\/w:instrText>/, '&quot;</w:instrText>');
    else if (mode === 'static') xml = xml.replace(/<w:fldChar w:fldCharType="(?:begin|separate|end)"\/>|<w:instrText[^>]*>[^<]*<\/w:instrText>/g, '');
    else if (mode === 'nosdt') xml = xml.replace(/<w:sdt>(?:(?!<w:sdtContent>).)*<w:sdtContent>((?:(?!<\/w:sdtContent>).)*)<\/w:sdtContent><\/w:sdt>/s, '$1');
    else throw new Error(`Modo desconocido: ${mode}`);
    applied.toc = mode;
  } else if (rule === 'notoc') {
    // Sustituye el índice (w:sdt) por un párrafo vacío.
    const start = xml.indexOf('<w:sdt>'), end = xml.indexOf('</w:sdt>') + 8;
    xml = xml.slice(0, start) + '<w:p/>' + xml.slice(end);
    applied.notoc = 1;
  } else if (rule === 'rowheight') {
    // Word: la altura mínima de fila (atLeast) no incluye los márgenes de celda superior e inferior.
    const styles = await zip.file('word/styles.xml')?.async('string') ?? '';
    const marginOf = (xmlPart, side) => { const m = xmlPart?.match(new RegExp(`<w:${side} w:w="(\\d+)(?:\\.0+)?" w:type="dxa"/>`)); return m ? Number(m[1]) : null; };
    const styleMargins = id => {
      const style = styles.match(new RegExp(`<w:style [^>]*w:styleId="${id}"(?:(?!</w:style>).)*</w:style>`, 's'))?.[0];
      const mar = style?.match(/<w:tblCellMar>((?:(?!<\/w:tblCellMar>).)*)<\/w:tblCellMar>/s)?.[1];
      const own = { top: marginOf(mar, 'top'), bottom: marginOf(mar, 'bottom') };
      const parent = style?.match(/<w:basedOn w:val="([^"]+)"/)?.[1];
      const inherited = parent ? styleMargins(parent) : { top: 0, bottom: 0 };
      return { top: own.top ?? inherited.top, bottom: own.bottom ?? inherited.bottom };
    };
    const defaultTable = styles.match(/<w:style w:type="table" w:default="1" w:styleId="([^"]+)"|<w:style w:type="table" w:styleId="([^"]+)" w:default="1"/);
    let count = 0;
    xml = xml.replace(/<w:tbl>(?:(?!<\/w:tbl>).)*<\/w:tbl>/gs, table => {
      const tblPr = table.match(/<w:tblPr>(?:(?!<\/w:tblPr>).)*<\/w:tblPr>/s)?.[0] ?? '';
      const styleId = tblPr.match(/<w:tblStyle w:val="([^"]+)"/)?.[1] ?? defaultTable?.[1] ?? defaultTable?.[2];
      const base = styleId ? styleMargins(styleId) : { top: 0, bottom: 0 };
      const tblMar = tblPr.match(/<w:tblCellMar>((?:(?!<\/w:tblCellMar>).)*)<\/w:tblCellMar>/s)?.[1];
      const tableTop = marginOf(tblMar, 'top') ?? base.top, tableBottom = marginOf(tblMar, 'bottom') ?? base.bottom;
      return table.replace(/<w:tr\b[^>]*>(?:(?!<\/w:tr>).)*<\/w:tr>/gs, row => row.replace(/<w:trHeight w:val="(\d+)(?:\.0+)?"( w:hRule="atLeast")?\/>/, (m, value, rule) => {
        const extra = Math.max(...[...row.matchAll(/<w:tc>(?:(?!<\/w:tc>).)*?<\/w:tc>/gs)].map(cell => {
          const mar = cell[0].match(/<w:tcMar>((?:(?!<\/w:tcMar>).)*)<\/w:tcMar>/s)?.[1];
          return (marginOf(mar, 'top') ?? tableTop) + (marginOf(mar, 'bottom') ?? tableBottom);
        }), 0);
        count++;
        return `<w:trHeight w:val="${Number(value) + extra}"${rule ?? ''}/>`;
      }));
    });
    applied.rowheight = count;
  } else if (rule === 'notrheight') {
    let count = 0;
    xml = xml.replace(/<w:trHeight\b[^>]*\/>/g, () => { count++; return ''; });
    applied.notrheight = count;
  } else if (rule === 'tcmarint') {
    // Solo los márgenes de celda pasan a enteros (60.0 → 60).
    let count = 0;
    xml = xml.replace(/<w:tcMar>(?:(?!<\/w:tcMar>).)*<\/w:tcMar>/gs, mar => mar.replace(/w:w="(\d+)\.0+"/g, (m, n) => { count++; return `w:w="${n}"`; }));
    applied.tcmarint = count;
  } else if (rule === 'notcborders') {
    let count = 0;
    xml = xml.replace(/<w:tcBorders>(?:(?!<\/w:tcBorders>).)*<\/w:tcBorders>/gs, () => { count++; return ''; });
    applied.notcborders = count;
  } else if (rule === 'notcmar') {
    let count = 0;
    xml = xml.replace(/<w:tcMar>(?:(?!<\/w:tcMar>).)*<\/w:tcMar>/gs, () => { count++; return ''; });
    applied.notcmar = count;
  } else if (rule === 'tcmarstyle') {
    // Sustituye los márgenes de celda por los del estilo TableNormal (lo que parece aplicar Word).
    const styles = await zip.file('word/styles.xml').async('string');
    const normal = styles.match(/w:styleId="TableNormal"(?:(?!<\/w:style>).)*<w:tblCellMar>((?:(?!<\/w:tblCellMar>).)*)<\/w:tblCellMar>/s);
    let count = 0;
    if (normal) xml = xml.replace(/<w:tcMar>(?:(?!<\/w:tcMar>).)*<\/w:tcMar>/gs, () => { count++; return `<w:tcMar>${normal[1]}</w:tcMar>`; });
    applied.tcmarstyle = count;
  } else if (rule === 'tcmar2tbl') {
    // Copia los márgenes de la primera celda a los márgenes de celda de la tabla.
    let count = 0;
    xml = xml.replace(/<w:tbl>(?:(?!<\/w:tbl>).)*<\/w:tbl>/gs, table => {
      const mar = table.match(/<w:tcMar>((?:(?!<\/w:tcMar>).)*)<\/w:tcMar>/s);
      if (!mar || /<w:tblCellMar>/.test(table)) return table;
      count++;
      return table.replace('</w:tblPr>', `<w:tblCellMar>${mar[1]}</w:tblCellMar></w:tblPr>`);
    });
    applied.tcmar2tbl = count;
  } else if (rule === 'rename') {
    // Conserva los estilos de título, pero LibreOffice deja de asociarlos a sus «Heading N» integrados.
    applied.rename = 1;
    stylesRules.push('__rename');
  } else if (rule.startsWith('stylestrip:')) {
    // Quita un elemento del pPr de los estilos Heading1-6 en styles.xml (p. ej. stylestrip:spacing).
    const element = rule.split(':')[1];
    applied[rule] = element;
    stylesRules.push(element);
  } else throw new Error(`Regla desconocida: ${rule}`);
}
zip.file('word/document.xml', xml);
if (stylesRules.length || applied.decimals) {
  let styles = await zip.file('word/styles.xml').async('string');
  if (applied.decimals) styles = styles.replace(/(\sw:[A-Za-z]+=")(-?\d+)\.0+"/g, '$1$2"');
  styles = styles.replace(/<w:style [^>]*w:styleId="Heading[1-6]"(?:(?!<\/w:style>).)*<\/w:style>/gs, style => {
    if (stylesRules.includes('__rename')) style = style.replace(/<w:name w:val="heading ([1-6])"\/>/, '<w:name w:val="PDedalo heading $1"/>');
    for (const element of stylesRules.filter(rule => rule !== '__rename')) style = style.replace(new RegExp(`<w:${element}\\b[^>]*/>|<w:${element}\\b[^>]*>(?:(?!</w:${element}>).)*</w:${element}>`, 'gs'), '');
    return style;
  });
  zip.file('word/styles.xml', styles);
}
await writeFile(output, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));
console.log(JSON.stringify({ output, applied }));
