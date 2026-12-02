import { LIMITS as L } from './config.js';
import { T, PrototypeError as E } from './texts.js';
import { paginateOverflow } from './pagination.js';

export const yieldBrowser = () => new Promise(resolve => setTimeout(resolve, 0));
function timeout(promise) {
  let timer;
  return Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(new E('assetError')), L.assetWaitMs); })]).finally(() => clearTimeout(timer));
}
export async function waitForAssets(root) {
  await timeout(Promise.all([
    document.fonts.ready,
    ...[...root.querySelectorAll('img')].map(async image => {
      if (!image.complete) await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = reject; });
      if (!image.naturalWidth) throw new E('assetError');
      if (image.decode) await image.decode();
    })
  ]));
  await yieldBrowser();
}

function safeElement(props) {
  if (props && typeof props === 'object' && !(props instanceof Node)) {
    if (['script', 'iframe', 'object', 'embed', 'link', 'meta', 'base', 'form', 'input', 'button', 'textarea', 'foreignobject'].includes(props.tagName?.toLowerCase())) return document.createTextNode('');
    props = { ...props };
    for (const key of Object.keys(props)) if (/^on/i.test(key) || ['href', 'srcdoc', 'action', 'formaction'].includes(key.toLowerCase())) delete props[key];
  }
  const node = globalThis.docx.defaultOptions.h(props);
  if (node instanceof Element) {
    for (const attr of [...node.attributes]) if (/^on/i.test(attr.name) || attr.localName === 'href') node.removeAttributeNode(attr);
    if (node.localName === 'a') { node.removeAttribute('target'); node.setAttribute('aria-disabled', 'true'); }
  }
  return node;
}

export function getPages(root) { return [...root.querySelectorAll('.docx-wrapper > section.docx')]; }
export function measurePages(root) {
  const pages = getPages(root);
  if (!pages.length) throw new E('empty');
  if (pages.length > L.pages) throw new E('pageLimit');
  let fallback = false;
  const overflow = [];
  const sizes = pages.map((page, index) => {
    const rect = page.getBoundingClientRect();
    const css = getComputedStyle(page);
    // docx-preview fija min-height, NO height. No convertir la altura desbordada
    // en un tamaño de papel aparentemente válido sin avisar.
    const nominalHeight = parseFloat(css.minHeight);
    const width = rect.width;
    const height = Number.isFinite(nominalHeight) && nominalHeight > 0 ? nominalHeight : rect.height;
    if (!(nominalHeight > 0)) fallback = true;
    if (!Number.isFinite(width + height) || width <= 0 || height <= 0) throw new E('captureLimit');
    const t = L.overflowTolerancePx;
    let spills = rect.height > height + t || page.scrollWidth > width + t || page.scrollHeight > height + t;
    for (const child of page.querySelectorAll('*')) {
      const r = child.getBoundingClientRect();
      if (r.width && r.height && (r.right > rect.left + width + t || r.left < rect.left - t || r.bottom > rect.top + height + t || r.top < rect.top - t)) spills = true;
    }
    const article = page.querySelector(':scope > article');
    const footer = page.querySelector(':scope > footer');
    if (article && footer && article.getBoundingClientRect().bottom > footer.getBoundingClientRect().top + t) spills = true;
    if (spills) overflow.push(index + 1);
    return { width, height };
  });
  return { pages, sizes, overflow, warnings: [...(overflow.length ? [T.overflow(overflow)] : []), ...(fallback ? [T.fallback] : [])] };
}

export async function renderDocument(data, root, styleRoot) {
  try {
    function render(buffer, content, styles) { return globalThis.docx.renderAsync(buffer, content, styles, {
      className: 'docx', inWrapper: true, hideWrapperOnPrint: true,
      ignoreWidth: false, ignoreHeight: false, ignoreFonts: true,
      breakPages: true, ignoreLastRenderedPageBreak: true,
      experimental: false, useBase64URL: true,
      renderHeaders: true, renderFooters: true, renderFootnotes: true, renderEndnotes: true,
      renderChanges: false, renderComments: false, renderAltChunks: false, debug: false,
      h: safeElement
    }); }
    await render(data, root, styleRoot);
    // Defensa posterior para enlaces generados por otras rutas del motor.
    for (const link of root.querySelectorAll('a')) { link.removeAttribute('href'); link.removeAttribute('target'); }
    if (!root.textContent.trim() && !root.querySelector('img, svg, math')) throw new E('empty');
    await waitForAssets(root);
    const layout = measurePages(root);
    if (!layout.overflow.length) return layout;
    const added = await paginateOverflow(layout, data, async (...args) => {
      await render(...args);
      await waitForAssets(args[1]);
    });
    if (!added) return layout;
    await waitForAssets(root);
    const paginated = measurePages(root);
    paginated.warnings.unshift(T.autoPages(added));
    return paginated;
  } catch (error) {
    if (error instanceof E) throw error;
    throw new E('renderError', { cause: error });
  }
}
