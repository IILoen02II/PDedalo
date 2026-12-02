import { prepareDocument } from './validation.js';
import { renderDocument, waitForAssets, measurePages } from './rendering.js';
import { generatePdf } from './pdf.js';
import { configurePrint, printDocument } from './printing.js';
import { T, PrototypeError as E } from './texts.js';

document.title = T.preview;
window.addEventListener('dragover', event => {
  if (event.dataTransfer?.types.includes('Files')) event.preventDefault();
});
window.addEventListener('drop', event => {
  if (event.dataTransfer?.files.length) event.preventDefault();
});

const root = document.getElementById('document');
const styles = document.getElementById('document-styles');
let represented = false;
function clear() {
  represented = false;
  root.replaceChildren();
  styles.replaceChildren();
  document.querySelectorAll('iframe.html2canvas-container').forEach(frame => frame.remove());
  // useBase64URL evita URLs blob internas sin ciclo de liberación público.
  // Al retirar DOM/CSS se liberan referencias a imágenes y estilos del documento.
}
for (const type of ['click', 'auxclick', 'submit', 'dragstart', 'drop']) {
  root.addEventListener(type, event => event.preventDefault(), true);
}
globalThis.engine = Object.freeze({
  clear,
  async render(buffer, progress, stage) {
    clear();
    try {
      let prepared = await prepareDocument(buffer, progress);
      stage();
      const result = await renderDocument(prepared.data, root, styles);
      const warnings = [...prepared.warnings, ...result.warnings];
      prepared = null;
      configurePrint(result.pages, result.sizes, styles);
      represented = true;
      return { count: result.pages.length, warnings };
    } catch (error) { clear(); throw error; }
  },
  async pdf(progress) {
    if (!represented) throw new E('empty');
    return generatePdf(root, progress);
  },
  async print() {
    if (!represented) throw new E('empty');
    await waitForAssets(root);
    const result = measurePages(root);
    configurePrint(result.pages, result.sizes, styles);
    await printDocument();
  }
});
window.dispatchEvent(new Event('engine-ready'));
