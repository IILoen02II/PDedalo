import { LIMITS } from './config.js';

const WORD = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

// Identidad de la maqueta, sin incluir el contenido del cuerpo. Dos secciones
// solo comparten continuaciones si coinciden papel, márgenes y encabezados/pies.
function pageTemplateKey(page) {
  return JSON.stringify([
    page.getAttribute('style'), page.querySelector(':scope > article')?.getAttribute('style'),
    [...page.querySelectorAll(':scope > header, :scope > footer')].map(node => node.outerHTML)
  ]);
}

// Obtiene los márgenes y encabezados/pies efectivos de las páginas de
// continuación, incluidas las variantes de primera, par e impar de Word.
async function continuationTemplates(data, render) {
  const zip = await globalThis.JSZip.loadAsync(data);
  const file = 'word/document.xml';
  const xml = new DOMParser().parseFromString(await zip.file(file).async('string'), 'application/xml');
  const body = xml.getElementsByTagNameNS(WORD, 'body')[0];
  const sections = [...xml.getElementsByTagNameNS(WORD, 'sectPr')]
    .filter(node => node.parentNode === body || node.parentNode.localName === 'pPr')
    .map(node => node.cloneNode(true));
  if (!body || !sections.length || sections.length > LIMITS.pages) return [];
  const catalog = [];
  for (const section of sections) {
    body.replaceChildren();
    for (let i = 0; i < 3; i++) {
      const paragraph = xml.createElementNS(WORD, 'w:p');
      if (i > 0) {
        const settings = xml.createElementNS(WORD, 'w:pPr');
        settings.append(xml.createElementNS(WORD, 'w:pageBreakBefore'));
        paragraph.append(settings);
      }
      const run = xml.createElementNS(WORD, 'w:r');
      const text = xml.createElementNS(WORD, 'w:t');
      text.textContent = '\u00a0';
      run.append(text);
      paragraph.append(run);
      body.append(paragraph);
    }
    body.append(section);
    zip.file(file, new XMLSerializer().serializeToString(xml));
    const probe = await zip.generateAsync({ type: 'arraybuffer', compression: 'STORE' });
    const staging = document.createElement('div');
    const styles = document.createElement('div');
    staging.className = 'pagination-probe';
    document.body.append(staging);
    staging.append(styles);
    const papers = document.createElement('div');
    staging.append(papers);
    try {
      await render(probe, papers, styles);
      const variants = [...papers.querySelectorAll('.docx-wrapper > section.docx')];
      if (variants.length !== 3) continue;
      const pages = variants.slice(1);
      const margins = page => [...page.querySelectorAll(':scope > header, :scope > footer')]
        .map(element => element.outerHTML).join('');
      catalog.push({ pages, keys: variants.map(pageTemplateKey), alternating: margins(pages[0]) !== margins(pages[1]) });
    } finally { staging.remove(); }
  }
  return catalog;
}

function startPage(page, height) {
  const article = page.querySelector(':scope > article');
  const footer = page.querySelector(':scope > footer');
  article.replaceChildren();
  const top = page.getBoundingClientRect().top;
  const bottom = height - parseFloat(getComputedStyle(page).paddingBottom);
  return { page, article, limit: footer ? Math.min(height, footer.getBoundingClientRect().top - top) : bottom };
}

function fits({ page, article, limit }) {
  return article.getBoundingClientRect().bottom - page.getBoundingClientRect().top <= limit + LIMITS.overflowTolerancePx;
}

function tableRows(table) {
  const columns = [...table.querySelectorAll(':scope > colgroup > col')];
  const rows = [...table.rows];
  const parent = rows[0]?.parentNode;
  if (!columns.length || rows.length < 2 || rows.some(row => row.parentNode !== parent) ||
      ![...table.children].every(element => ['COLGROUP', 'TR', 'TBODY'].includes(element.tagName))) return null;
  const copy = table.cloneNode(false);
  copy.style.width = `${table.getBoundingClientRect().width}px`;
  copy.style.tableLayout = 'fixed';
  const grid = document.createElement('colgroup');
  grid.append(...columns.map(column => {
    const result = column.cloneNode(false);
    result.style.width = `${column.getBoundingClientRect().width}px`;
    return result;
  }));
  copy.append(grid);
  const groups = [];
  for (let from = 0; from < rows.length;) {
    let to = from + 1;
    for (let row = from; row < to && row < rows.length; row++) {
      for (const cell of rows[row].cells) to = Math.max(to, cell.rowSpan === 0 ? rows.length : row + cell.rowSpan);
    }
    groups.push({ table: copy, nodes: rows.slice(from, to) });
    from = to;
  }
  return groups.length > 1 ? { groups, restore: () => parent.append(...rows) } : null;
}

function addBlock(current, block) {
  const { article } = current;
  if (!block.table) {
    article.append(block.node);
    return () => block.node.remove();
  }
  if (current.table !== block.table || current.fragment !== article.lastChild) {
    const fragment = block.table.cloneNode(true);
    const body = fragment.createTBody();
    article.append(fragment);
    current.table = block.table;
    current.fragment = fragment;
    current.rows = body;
  }
  current.rows.append(...block.nodes);
  return () => {
    for (const row of block.nodes) row.remove();
    if (!current.rows.rows.length) current.fragment.remove();
  };
}

function paginatePage(page, article, height, templates, pageBudget) {
  const blocks = [...article.childNodes];
  const footer = page.querySelector(':scope > footer');
  const box = page.getBoundingClientRect();
  const margin = footer ? box.bottom - footer.getBoundingClientRect().top : parseFloat(getComputedStyle(page).paddingBottom);
  const available = height - margin - (article.getBoundingClientRect().top - box.top);
  const tables = [];
  const units = blocks.flatMap(node => {
    if (node.nodeName === 'TABLE' && node.getBoundingClientRect().height > available) {
      const table = tableRows(node);
      if (table) { tables.push(table); return table.groups; }
    }
    return { node };
  });
  const added = [];
  function restore() {
    for (const table of tables) table.restore();
    article.replaceChildren(...blocks);
    for (const extra of added) extra.remove();
    return 0;
  }
  let current = startPage(page, height);
  for (const block of units) {
    const remove = addBlock(current, block);
    if (fits(current)) continue;
    remove();
    if (!current.article.childNodes.length || added.length >= pageBudget) return restore();
    const template = templates[added.length % templates.length];
    const next = template.cloneNode(true);
    next.removeAttribute('id');
    current.page.after(next);
    added.push(next);
    current = startPage(next, height);
    addBlock(current, block);
    if (!fits(current)) return restore();
  }
  return added.length;
}

export async function paginateOverflow(layout, data, renderTemplates) {
  const { pages, sizes, overflow } = layout;
  const hasPageMargins = pages.some(page => page.querySelector(':scope > header, :scope > footer'));
  let continuation;
  let added = 0;
  for (const number of overflow) {
    const page = pages[number - 1];
    const { height } = sizes[number - 1];
    if (page.getBoundingClientRect().height <= height + LIMITS.overflowTolerancePx) continue;
    const articles = page.querySelectorAll(':scope > article');
    if (articles.length !== 1 || ![...page.children].every(node => ['HEADER', 'ARTICLE', 'FOOTER'].includes(node.tagName))) continue;
    const [article] = articles;
    if (article.children.length < 2 || Number(getComputedStyle(article).columnCount) > 1) continue;
    let templates = [page];
    if (hasPageMargins) {
      // Si la maqueta de continuación falla, se conserva la vista original y su bloqueo de recorte.
      continuation ??= continuationTemplates(data, renderTemplates).catch(() => []);
      const candidates = (await continuation).filter(item => item.keys.includes(pageTemplateKey(page)));
      // Si la sección no se puede identificar sin ambigüedad, no inventar su
      // formato. Se conserva la vista original y el bloqueo por posible recorte.
      const signatures = new Set(candidates.map(item => item.pages.map(pageTemplateKey).join('')));
      const variants = signatures.size === 1 ? candidates[0] : null;
      // Al insertar después de un salto explícito, cambiaría la paridad
      // de las páginas que el motor ya representó.
      if (pages.length > 1 && variants?.alternating) continue;
      templates = variants?.pages;
      if (!templates) continue;
    }
    added += paginatePage(page, article, height, templates, LIMITS.pages - pages.length - added);
  }
  return added;
}
