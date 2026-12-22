// Interfaz común del motor DOCX para tool.html, el lote y el popup (globalThis.engine).
// Usa LibreOffice cuando la página es de la extensión y está aislada (pestaña completa) y
// el motor básico en el resto de casos (?motor=basico, fuera de la extensión o si
// LibreOffice falla o no responde a tiempo).
import { createClassicEngine } from './engine-classic.js';
import { T } from './texts.js';

document.title = T.preview;
window.addEventListener('dragover', event => {
  if (event.dataTransfer?.types.includes('Files')) event.preventDefault();
});
window.addEventListener('drop', event => {
  if (event.dataTransfer?.files.length) event.preventDefault();
});

const root = document.getElementById('document');
const styles = document.getElementById('document-styles');
for (const type of ['click', 'auxclick', 'submit', 'dragstart', 'drop']) {
  root.addEventListener(type, event => event.preventDefault(), true);
}
const classic = createClassicEngine(root, styles);
const wantsLibreOffice = location.protocol === 'chrome-extension:' && globalThis.crossOriginIsolated === true &&
  new URLSearchParams(location.search).get('motor') !== 'basico';
// El módulo (con PDF.js) solo se carga donde puede usarse.
let libreOffice = null;
const loadLibreOffice = wantsLibreOffice
  ? () => (libreOffice ??= import('./engine-lo.js').then(module => module.createLibreOfficeEngine(root, styles)))
  : null;
let failures = 0, active = classic;

globalThis.engine = Object.freeze({
  get kind() { return active.kind; },
  // Arranca LibreOffice antes de la primera conversión para ocultar su inicio.
  prepare() { loadLibreOffice?.().then(engine => engine.prepare()).catch(() => {}); },
  clear() { active.clear(); },
  async render(buffer, progress, stage) {
    active.clear();
    // Tras dos fallos seguidos del motor se deja de intentar en esta página.
    if (loadLibreOffice && failures < 2) {
      try {
        // Si el módulo no carga, se trata como un fallo del motor.
        active = await loadLibreOffice().catch(error => { libreOffice = null; throw Object.assign(new Error(String(error)), { fallback: true }); });
        const result = await active.render(buffer, progress, stage);
        failures = 0;
        return result;
      } catch (error) {
        if (!error?.fallback) throw error;
        failures++;
        active.clear();
      }
      active = classic;
      const result = await classic.render(buffer, progress, stage);
      result.warnings.unshift(T.loFallback);
      return result;
    }
    active = classic;
    return classic.render(buffer, progress, stage);
  },
  pdf(progress) { return active.pdf(progress); },
  print() { return active.print(); }
});
window.dispatchEvent(new Event('engine-ready'));
