import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { buildExtension } from './build-extension.mjs';
import { checkCompose } from './check-compose.mjs';
import { checkBranding } from './check-branding.mjs';
import { checkNavigation } from './check-navigation.mjs';
import { checkApply } from './check-apply.mjs';

const temp = await mkdtemp(path.join(os.tmpdir(), 'pdedalo-popup-'));
const { JSZip, loadPdfLib } = createRequire(import.meta.url)('./fixture-utils.cjs');
const { PDFDocument } = loadPdfLib();
const betaPath = process.env.PDEDALO_BETA_ZIP;
const storePath = process.env.PDEDALO_STORE_DIR;
const upgradeFrom = process.env.PDEDALO_UPGRADE_FROM;
const offline = { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 };
assert.ok(!betaPath || !storePath, 'Elige un único paquete');
const candidate = storePath ? path.resolve(storePath)
  : betaPath ? path.join(temp, 'PDedalo Beta') : await buildExtension(temp);
if (betaPath) {
  const zip = await JSZip.loadAsync(await readFile(betaPath), { checkCRC32: true });
  const files = Object.values(zip.files).filter(entry => !entry.dir);
  assert.ok(files.every(entry => ['GUIA.md', 'PRUEBAS.md'].includes(entry.name) || /^(PDedalo Beta|Ejemplos)\//.test(entry.name)));
  assert.ok(files.some(entry => entry.name === 'PDedalo Beta/manifest.json'));
  assert.ok(files.some(entry => entry.name === 'GUIA.md'));
  assert.ok(files.some(entry => entry.name === 'PRUEBAS.md'));
  const examples = files.filter(entry => entry.name.startsWith('Ejemplos/'));
  assert.deepEqual(['DOCX', 'PDF', 'Imagenes'].map(type => examples.filter(entry => entry.name.startsWith(`Ejemplos/${type}/`)).length), [2, 4, 3]);
  assert.ok(examples.every(entry => /-sintetico\.(docx|pdf|jpg|png)$/.test(entry.name)));
  assert.ok(files.every(entry => !/(?:license\.local\.json|\.git\/|(?:^|\/)\.env|\.(?:key|pem|pfx|p12|zip)$)/i.test(entry.name)));
  assert.ok(files.filter(entry => entry.name.startsWith('PDedalo Beta/') && !entry.name.startsWith('PDedalo Beta/assets/')).every(entry => !/\.(?:docx|pdf|jpg|png)$/.test(entry.name)));
  for (const entry of files.filter(entry => entry.name.startsWith('PDedalo Beta/'))) {
    const target = path.join(temp, entry.name);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, await entry.async('nodebuffer'));
  }
}
const extension = upgradeFrom ? path.join(temp, 'upgrade') : candidate;
if (upgradeFrom) await cp(path.resolve(upgradeFrom), extension, { recursive: true });
const chrome = process.argv[2] ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const child = spawn(chrome, ['--remote-debugging-pipe', '--enable-unsafe-extension-debugging', '--no-first-run',
  '--disable-background-networking', '--disable-background-timer-throttling',
  '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
  '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND',
  `--user-data-dir=${path.join(temp, 'profile')}`, 'about:blank'],
{ stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
let sequence = 0, buffer = '';
const waiting = new Map();
const observers = new Set();
const pageErrors = new Set();
const webRequests = new Set();
child.stdio[4].setEncoding('utf8');
child.stdio[4].on('data', chunk => {
  buffer += chunk;
  let end;
  while ((end = buffer.indexOf('\0')) >= 0) {
    const message = JSON.parse(buffer.slice(0, end));
    buffer = buffer.slice(end + 1);
    waiting.get(message.id)?.(message);
    for (const observe of observers) observe(message);
  }
});
function send(method, params = {}, sessionId) {
  const id = ++sequence;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      waiting.delete(id);
      reject(new Error(`Tiempo agotado: ${method}`));
    }, method === 'Runtime.evaluate' ? 30_000 : 10_000);
    waiting.set(id, ({ result, error }) => {
      clearTimeout(timer);
      waiting.delete(id);
      error ? reject(new Error(`${method}: ${error.message}`)) : resolve(result);
    });
    child.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0');
  });
}
async function until(read, label, attempts = 180) {
  for (let n = 0; n < attempts; n++) {
    const value = await read();
    if (value) return value;
    await delay(100);
  }
  throw new Error(`No apareció ${label}`);
}
async function findTarget(url) {
  return until(async () => (await send('Target.getTargets')).targetInfos.find(t => t.url.startsWith(url)), url);
}
async function audit(sessionId, page = false) {
  observers.add(message => {
    if (message.sessionId !== sessionId) return;
    const { method, params } = message;
    if (method === 'Runtime.exceptionThrown') {
      pageErrors.add(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
    } else if (method === 'Runtime.consoleAPICalled' && params.type === 'error') {
      pageErrors.add(params.args.map(arg => arg.value ?? arg.description).join(' '));
    } else if (method === 'Log.entryAdded' && params.entry.level === 'error') {
      pageErrors.add(params.entry.text);
    } else if (method === 'Network.requestWillBeSent' && /^https?:/i.test(params.request.url)) {
      webRequests.add(params.request.url);
    }
  });
  await send('Runtime.enable', {}, sessionId);
  await send('Network.enable', {}, sessionId);
  if (page) await send('Log.enable', {}, sessionId);
}

async function connect(target) {
  const { sessionId } = await send('Target.attachToTarget', { targetId: target.targetId, flatten: true });
  await send('Page.enable', {}, sessionId);
  await audit(sessionId, true);
  await send('Network.emulateNetworkConditions', offline, sessionId);
  const dialogs = [];
  // Las pruebas que abandonan una vista aceptan su aviso nativo de trabajo pendiente.
  observers.add(message => {
    if (message.sessionId === sessionId && message.method === 'Page.javascriptDialogOpening' &&
        message.params.type === 'beforeunload') {
      dialogs.push(message.params);
      void send('Page.handleJavaScriptDialog', { accept: true }, sessionId).catch(() => {});
    }
  });
  async function evaluate(expression) {
    const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId)
      .catch(error => { throw new Error(`${target.url}: ${expression.slice(0, 150)}`, { cause: error }); });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  }
  evaluate.capture = async name => {
    if (!process.env.PDEDALO_SCREENSHOTS) return;
    try {
      await evaluate('document.fonts.ready.then(() => true)');
      const { data } = await send('Page.captureScreenshot', { format: 'png' }, sessionId);
      await writeFile(path.join(process.env.PDEDALO_SCREENSHOTS, name + '.png'), Buffer.from(data, 'base64'));
    } catch (error) { console.warn(`Captura ${name}: ${error.message}`); }
  };
  evaluate.command = (method, params) => send(method, params, sessionId);
  evaluate.reload = async () => {
    const previous = await evaluate('performance.timeOrigin');
    await evaluate.command('Page.reload', { ignoreCache: true });
    await until(async () => {
      try {
        return await evaluate(`performance.timeOrigin !== ${previous} && document.readyState === 'complete'`);
      } catch (error) {
        if (!/Inspected target navigated or closed|Cannot find context|Execution context was destroyed/.test(error.cause?.message)) throw error;
        return false;
      }
    }, 'recarga finalizada');
  };
  evaluate.dialogs = dialogs;
  return evaluate;
}

try {
  const { id } = await send('Extensions.loadUnpacked', { path: extension });
  const base = `chrome-extension://${id}/`;
  const { targetId } = await until(async () => {
    const { targetInfos } = await send('Target.getTargets', { filter: [{ type: 'tab' }] });
    return targetInfos.find(target => target.type === 'tab');
  }, 'pestaña de Chrome');
  const original = await until(async () => (await send('Target.getTargets')).targetInfos.find(
    target => target.type === 'page' && target.url === 'about:blank'), 'página inicial');
  await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: temp });
  let lastPopup;
  async function openPopup() {
    await send('Target.activateTarget', { targetId: original.targetId });
    await send('Extensions.triggerAction', { id, targetId });
    const target = await until(async () => (await send('Target.getTargets')).targetInfos.find(
      item => item.url === base + 'popup.html' && item.targetId !== lastPopup), 'popup nuevo');
    lastPopup = target.targetId;
    const run = await connect(target);
    await until(() => run(`document.querySelectorAll('#popup-tools .tool-option').length === 11 &&
      document.querySelector('#popup-preview')?.hasAttribute('aria-disabled') &&
      !document.querySelector('#popup-tools').hidden && document.querySelector('#conversion-view').hidden &&
      navigator.onLine === false`), 'menú inicial del popup sin conexión').catch(async error => {
      const state = await run(`({
        ready: document.readyState,
        online: navigator.onLine,
        tools: document.querySelectorAll('#popup-tools .tool-option').length,
        loaded: document.querySelector('#popup-preview')?.hasAttribute('aria-disabled')
      })`).catch(() => null);
      throw new Error(JSON.stringify(state), { cause: error });
    });
    return run;
  }
  async function checkUpgrade() {
    const sourceUrl = base + 'preview.html';
    const sourceTarget = await send('Target.createTarget', { url: sourceUrl });
    const previous = await connect(await findTarget(sourceUrl));
    assert.equal(await previous('chrome.runtime.getManifest().version'), '0.2.0');
    const preferences = { theme: 'dark', migrationSentinel: { keep: true } };
    await previous(`chrome.storage.local.set(${JSON.stringify({
      ...preferences, pdedaloActivation: { key: 'synthetic', instanceId: 'synthetic-instance' }
    })})`);
    assert.equal(await previous("chrome.storage.local.get('pdedaloActivation').then(data => data.pdedaloActivation?.key)"), 'synthetic');
    const replacement = path.join(temp, 'replacement');
    await cp(candidate, replacement, { recursive: true });
    await rename(extension, path.join(temp, 'previous'));
    await rename(replacement, extension);
    const updated = await send('Extensions.loadUnpacked', { path: extension });
    assert.equal(updated.id, id, 'La actualización conserva el ID de la instalación');
    await close(sourceTarget).catch(() => {});
    const upgraded = await openPopup();
    const version = JSON.parse(await readFile(path.join(candidate, 'manifest.json'), 'utf8')).version;
    assert.equal(await upgraded('chrome.runtime.getManifest().version'), version);
    await until(() => upgraded("chrome.storage.local.get(null).then(values => !Object.hasOwn(values, 'pdedaloActivation'))"), 'registro anterior retirado');
    assert.deepEqual(await upgraded('chrome.storage.local.get(null)'), preferences);
    assert.equal(await upgraded('document.documentElement.dataset.theme'), 'dark');
    await chooseDocx(upgraded);
    await add(upgraded, ['01-simple-sintetico.docx', '02-tabla-imagen-lista-sintetico.docx']);
    await until(() => upgraded("!document.querySelector('#popup-convert').disabled"), 'lote disponible inmediatamente tras actualizar');
    await click(upgraded, 'popup-convert');
    const zip = await downloadBatch(upgraded, ['01-simple-sintetico.pdf', '02-tabla-imagen-lista-sintetico.pdf']);
    assert.equal(Object.keys(zip.files).length, 2);
    await close({ targetId: lastPopup });
    console.log('Actualización desde 0.2.0 sin conexión: mismo ID, tema y otro dato intactos, solo se retiró el registro anterior, lote disponible.');
  }
  const simple = '01-simple-sintetico.docx';
  const second = '02-tabla-imagen-lista-sintetico.docx';
  const docxFiles = names => Promise.all(names.map(async name =>
    [name, (await readFile(new URL(`../tests/fixtures/${name}`, import.meta.url))).toString('base64')]));
  async function add(run, names, drop = false) {
    const files = await docxFiles(names);
    await run(`(() => {
      const transfer = new DataTransfer();
      for (const [name, data] of ${JSON.stringify(files)}) {
        transfer.items.add(new File([Uint8Array.fromBase64(data)], name));
      }
      if (${drop}) {
        document.querySelector('#drop-zone').dispatchEvent(new DragEvent('drop', {bubbles: true, cancelable: true, dataTransfer: transfer}));
      } else {
        const input = document.querySelector('#popup-file');
        input.files = transfer.files;
        input.dispatchEvent(new Event('change'));
      }
    })()`);
  }
  async function click(run, id) {
    await run(`document.getElementById(${JSON.stringify(id)}).click()`);
  }
  async function chooseDocx(run) {
    await run("document.querySelector('#popup-tools [data-tool-docx]').click()");
    assert.equal(await run("document.querySelector('#popup-tools').hidden"), true);
    assert.equal(await run("document.querySelector('#conversion-view').hidden"), false);
    assert.equal(await run("document.activeElement.id"), 'drop-zone');
  }
  async function openFrom(run, button, route) {
    const existing = new Set((await send('Target.getTargets')).targetInfos.map(item => item.targetId));
    await click(run, button).catch(() => {});
    const target = await until(async () => (await send('Target.getTargets')).targetInfos
      .find(item => item.url.startsWith(base + route) && !existing.has(item.targetId)), 'pestaña nueva: ' + route);
    const view = await connect(target);
    const state = () => view(`(async () => {
      if (!globalThis.chrome?.tabs) return false;
      const current = await chrome.tabs.getCurrent();
      const [active] = await chrome.tabs.query({ active: true, currentWindow: true });
      return Boolean(current && active?.id === current.id);
    })()`);
    await until(state, `pestaña activa: ${route}`).catch(async error => {
      const details = await view(`(async () => {
        const tab = await chrome.tabs.getCurrent();
        const tabs = await chrome.tabs.query({active:true});
        return { visibility:document.visibilityState, active:tab?.active,
          activeFound:tabs.some(item => item.id === tab?.id),
          status:document.querySelector('#status')?.textContent };
      })()`).catch(() => null);
      throw new Error(`${error.message} (${button}): ${JSON.stringify(details)}`);
    });
    return { target, view };
  }
  async function close(target) {
    await send('Target.closeTarget', { targetId: target.targetId });
  }
  async function browserTabs() {
    // Los targets internos de la barra de direcciones aparecen y desaparecen;
    // no son pestañas del usuario ni aperturas provocadas por la conversión.
    const { targetInfos } = await send('Target.getTargets');
    return targetInfos.filter(tab => tab.type === 'page' && tab.url !== base + 'popup.html')
      .map(tab => tab.targetId).sort();
  }
  async function checkPopupConvert(run, filename, pages) {
    const tabs = await browserTabs();
    await until(() => run("!document.querySelector('#popup-convert').disabled"), 'conversión del popup disponible');
    await click(run, 'popup-convert');
    await until(() => run("!document.querySelector('#popup-download').hidden"), 'PDF preparado dentro del popup', 420);
    await click(run, 'popup-download');
    const bytes = await verifyPdf(filename);
    const documentPdf=await PDFDocument.load(bytes);
    assert.equal(documentPdf.getPageCount(), pages);
    if(filename.startsWith('16-secciones-')) {
      const formats=[[11906/20,16838/20],[15840/20,12240/20],[12240/20,15840/20]];
      documentPdf.getPages().forEach((page,i)=>{
        const {width,height}=page.getSize(),[w,h]=formats[Math.floor(i/2)];
        assert.ok(Math.abs(width-w)<.6&&Math.abs(height-h)<.6,'Papel por sección en el popup');
      });
    }
    await unlink(path.join(temp, filename));
    assert.deepEqual(await browserTabs(), tabs, 'Convertir y descargar no abre pestañas: ' + JSON.stringify(
      (await send('Target.getTargets')).targetInfos.map(({type,url}) => ({type,url}))));
    const layout = await run(`(() => {
      const card = document.querySelector('.popup-card');
      const section = document.querySelector('#conversion-view');
      return [document.body.clientWidth, innerHeight <= 600,
        card.scrollWidth <= card.clientWidth, getComputedStyle(section).overflowY];
    })()`);
    assert.deepEqual(layout, [400, true, true, 'visible']);
  }
  async function checkPopupWarnings() {
    const external = '11-recurso-externo-sintetico.docx', embedded = 'extra-html-incrustado-sintetico.docx';
    const run = await openPopup();
    const warnings = () => run("[...document.querySelectorAll('#popup-warnings li')].map(li => li.textContent)");
    const count = (list, start) => list.filter(text => text.startsWith(start)).length;
    await chooseDocx(run);
    await add(run, [external, embedded]);
    await until(() => run("!document.querySelector('#popup-convert').disabled"), 'lote con avisos disponible');
    await click(run, 'popup-convert');
    await until(() => run("!document.querySelector('#popup-download').hidden"), 'ZIP con avisos preparado', 420);
    const batch = await warnings();
    assert.equal(count(batch, 'Las fuentes incrustadas'), 1, JSON.stringify(batch));
    assert.equal(count(batch, 'La paginación de PDedalo'), 1, JSON.stringify(batch));
    assert.equal(count(batch, `${external}: Se bloquearon`), 1, JSON.stringify(batch));
    assert.equal(count(batch, `${embedded}: Se omitieron`), 1, JSON.stringify(batch));
    await run("document.querySelector('#popup-files button').click()");
    assert.deepEqual(await warnings(), []);
    assert.equal(await run("document.querySelector('#popup-warnings').hidden"), true);
    await checkPopupConvert(run, embedded.replace('.docx', '.pdf'), 1);
    const single = await warnings();
    assert.equal(count(single, 'Se omitieron'), 1, JSON.stringify(single));
    await close({ targetId: lastPopup });
    console.log('Avisos en el popup: generales una vez, propios por archivo y limpieza al cambiar la selección.');
  }
  async function checkPopupClose() {
    const tabs = await browserTabs();
    const popup = await openPopup();
    await chooseDocx(popup);
    await add(popup, [simple]);
    await until(() => popup("!document.querySelector('#popup-convert').disabled"), 'motor del popup listo');
    await popup(`File.prototype.arrayBuffer = function () {
      window.conversionPaused = true;
      return new Promise(() => {});
    }`);
    await click(popup, 'popup-convert');
    await until(() => popup('window.conversionPaused === true'), 'conversión iniciada');
    assert.match(await popup("document.querySelector('#conversion-view').innerText"), /Mantén esta ventana abierta hasta descargar/);
    const popupTarget = { targetId: lastPopup };
    await close(popupTarget);
    await until(async () => !(await send('Target.getTargets')).targetInfos
      .some(target => target.targetId === popupTarget.targetId), 'popup cerrado');
    assert.deepEqual(await browserTabs(), tabs);
    const reopened = await openPopup();
    await chooseDocx(reopened);
    assert.equal(await reopened("document.querySelector('#popup-files').children.length"), 0);
    await add(reopened, [simple]);
    await checkPopupConvert(reopened, '01-simple-sintetico.pdf', 1);
    console.log('Cerrar el popup interrumpe el trabajo sin abrir pestañas. Reabrir, seleccionar de nuevo y descargar funcionó.');
  }
  async function verifyPdf(name) {
    const pdf = await until(async () => {
      const bytes = await readFile(path.join(temp, name)).catch(() => null);
      return bytes?.subarray(-16).includes('%%EOF') ? bytes : null;
    }, name);
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
    return pdf;
  }
  async function previewOne(run, name) {
    const { view, target } = await openFrom(run, 'popup-preview', 'tool.html');
    await until(() => view("document.querySelector('#status')?.textContent.startsWith('Vista previa lista')"), 'vista previa');
    assert.ok((await view("document.querySelector('#file-info').textContent")).includes(name));
    assert.equal(await view("document.querySelector('#main-tools').hidden"), false);
    assert.equal(await view("document.querySelector('#preview-panel').hidden"), false);
    assert.equal(await view("document.querySelector('#print').disabled"), false);
    await until(() => view(`(() => {
      const frame = document.querySelector('#preview');
      return frame.contentDocument.documentElement.scrollHeight <= frame.clientHeight + 1;
    })()`), 'vista previa DOCX sin barra vertical propia');
    return { view, target };
  }
  async function downloadBatch(view, expected, trigger = 'popup-download') {
    const selector = JSON.stringify('#' + trigger);
    await until(() => view(`!document.querySelector(${selector})?.hidden && !document.querySelector(${selector})?.disabled`), 'ZIP listo', 420);
    await click(view, trigger);
    const save = path.join(temp, 'PDedalo-lote.zip');
    const zip = await until(async () => {
      const bytes = await readFile(save).catch(() => null);
      return bytes ? JSZip.loadAsync(bytes, { checkCRC32: true }).catch(() => null) : null;
    }, 'descarga ZIP');
    assert.deepEqual(Object.keys(zip.files), expected);
    for (const file of Object.values(zip.files)) {
      assert.ok((await PDFDocument.load(await file.async('nodebuffer'))).getPageCount() > 0);
    }
    await unlink(save);
    return zip;
  }
  async function checkEditor(run) {
    const editor = await openFrom(run, 'popup-organize', 'organizar.html');
    const view = editor.view;
    await until(() => view("Boolean(document.querySelector('.tool-option'))"), 'menú del editor');
    await view.command('Network.enable');
    await view.command('Log.enable');
    const events = [];
    const collect = message => {
      if (message.method === 'Network.requestWillBeSent' && /^https?:/.test(message.params.request.url)) events.push('solicitud externa');
      if (message.method === 'Log.entryAdded' && message.params.entry.source === 'security') events.push(message.params.entry.text);
    };
    observers.add(collect);
    await view.command('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await view.reload();
    await until(() => view("Boolean(document.querySelector('.tool-option') && globalThis.PDFLib && document.querySelector('#pdf-file:enabled'))"), 'editor recargado sin conexión');
    assert.equal(await view("document.querySelectorAll('.tool-option').length"), 11);
    assert.equal(await view("document.querySelectorAll('.tool-option:disabled small').length"), 0);
    for (const theme of ['light', 'dark']) {
      await view(`if (document.documentElement.dataset.theme !== '${theme}') document.querySelector('[data-theme-toggle]').click()`);
      await until(() => view(`document.documentElement.dataset.theme === '${theme}'`), theme);
      for (const width of [390, 1000]) {
        await view.command('Emulation.setDeviceMetricsOverride', { width, height: 1200, deviceScaleFactor: 1, mobile: false });
        // En 390 px la barra se desliza; en 1000 px se ven todas.
        assert.equal(await view("(() => { const nav = document.querySelector('.tools-grid'); return nav.scrollWidth > nav.clientWidth + 1; })()"), width === 390);
        assert.equal(await view("document.documentElement.scrollWidth <= innerWidth"), true);
      }
    }
    await view(`(async () => {
      const pdf = await PDFLib.PDFDocument.create();
      const font = await pdf.embedFont(PDFLib.StandardFonts.Helvetica);
      for (const [i, color] of [[1, [0.9, 0.2, 0.1]], [2,[0.2,0.7,0.3]], [3,[0.1,0.2,0.8]]]) {
        const page = pdf.addPage([280 + i, 410]);
        page.drawRectangle({x: 35, y: 180, width: 180, height: 100, color: PDFLib.rgb(...color)});
        page.drawText('SINTETICA ' + i, { x: 40, y: 325, size: 20, font });
      }
      const original = await pdf.save();
      window.synthetic = original;
      const transfer = new DataTransfer();
      transfer.items.add(new File([original], 'editor-sintetico.pdf', { type: 'application/pdf' }));
      const input = document.querySelector('#pdf-file');
      input.files = transfer.files;
      input.dispatchEvent(new Event('change'));
    })()`);
    await until(() => view("document.querySelectorAll('#pdf-pages li').length === 3"), 'tres páginas');
    await view("document.querySelector('#pdf-pages').scrollIntoView({ block: 'center' })");
    await until(() => view("document.querySelectorAll('#pdf-pages canvas:not([hidden])').length === 3"), 'tres miniaturas');
    assert.equal(await view(`[...document.querySelectorAll('#pdf-pages canvas')].every(canvas =>
      canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data.some((byte, i) => i % 4 !== 3 && byte < 180))`), true);
    const labels = () => view("[...document.querySelectorAll('#pdf-pages strong')].map(node => Number(node.textContent.split(' ').at(-1)))");
    // Una hoja se elige y la barra única actúa sobre ella.
    const choosePage = page => view(`document.querySelector('[data-page="${page}"] .page-select').click()`);
    const command = name => `document.querySelector('#page-commands [data-action="${name}"]')`;
    const act = async (name, page) => { await choosePage(page); await view(`${command(name)}.click()`); };
    await choosePage(3);
    assert.deepEqual(await view("[...document.querySelectorAll('.page-select[aria-pressed=true]')].map(node => node.closest('li').dataset.page)"), ['3']);
    await view(`${command('up')}.focus()`);
    await view.command('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
    await view.command('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    assert.deepEqual(await labels(), [1, 3, 2]);
    await act('rotate', 3);
    await act('remove', 1);
    assert.deepEqual(await labels(), [3, 2]);
    await click(view, 'undo');
    assert.deepEqual(await labels(), [1, 3, 2]);
    await act('remove', 1);
    await click(view, 'restore-order');
    assert.deepEqual(await labels(), [2, 3]);
    await act('remove', 2);
    assert.equal(await view(`${command('remove')}.disabled`), true);
    await click(view, 'undo');
    // Arrastrar la hoja 3 delante de la 2 equivale a «Subir».
    await view(`(() => {
      const dataTransfer = new DataTransfer();
      const from = document.querySelector('[data-page="3"]'), to = document.querySelector('[data-page="2"]');
      const box = to.getBoundingClientRect(), at = { dataTransfer, bubbles: true, cancelable: true, clientX: box.left + 4, clientY: box.top + 40 };
      from.dispatchEvent(new DragEvent('dragstart', { dataTransfer, bubbles: true }));
      to.dispatchEvent(new DragEvent('dragover', at));
      to.dispatchEvent(new DragEvent('drop', at));
      from.dispatchEvent(new DragEvent('dragend', { dataTransfer, bubbles: true }));
    })()`);
    assert.deepEqual(await labels(), [3, 2]);
    await click(view, 'save-copy');
    const file = await until(() => readFile(path.join(temp, 'editor-sintetico-organizado.pdf')).catch(() => null), 'copia PDF');
    if (process.env.PDEDALO_PDF_SAMPLES) {
      const original = await view('Array.from(window.synthetic)');
      await mkdir(process.env.PDEDALO_PDF_SAMPLES, { recursive: true });
      await writeFile(path.join(process.env.PDEDALO_PDF_SAMPLES, 'editor-sintetico.pdf'), Buffer.from(original));
      await writeFile(path.join(process.env.PDEDALO_PDF_SAMPLES, 'editor-sintetico-organizado.pdf'), file);
    }
    const result = await view(`(async () => {
      const bytes = Uint8Array.fromBase64('${file.toString('base64')}');
      const { getDocument } = await import('./lib/pdfjs/pdf.mjs');
      const task = getDocument({ data: bytes, useWasm: false });
      const pdf = await task.promise;
      const copies = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const text = (await page.getTextContent()).items.map(item => item.str).join('');
        copies.push([text, page.rotate]);
      }
      await task.destroy();
      const original = await PDFLib.PDFDocument.load(window.synthetic);
      return { copies, original: original.getPages().map(page => [page.getWidth(), page.getRotation().angle]) };
    })()`);
    assert.deepEqual(result.copies, [['SINTETICA 3', 90], ['SINTETICA 2', 0]]);
    assert.deepEqual(result.original, [[281, 0], [282, 0], [283, 0]]);
    assert.deepEqual(events, []);
    observers.delete(collect);
    await view("document.querySelector('[data-tool-docx]').click()");
    await until(() => view("location.pathname.endsWith('/tool.html') && document.querySelector('#main-tools')?.hidden === false"), 'menú desde Organizar');
    await close(editor.target);
    console.log('Editor Offline: menú en ambos temas, miniaturas, teclado, deshacer y copia reabierta con orden 3/2 y giro 90°/0°.');
  }

  async function checkPdfTools() {
    const offline = { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 };
    let popup = await openPopup();
    const extract = await openFrom(popup, 'popup-extract', 'organizar.html');
    await until(() => extract.view("document.querySelector('#editor-title')?.textContent === 'Extraer páginas'"), 'Extraer desde el popup');
    await extract.view.command('Network.enable');
    await extract.view.command('Network.emulateNetworkConditions', offline);
    await extract.view.reload();
    await until(() => extract.view("document.querySelector('#editor-title')?.textContent === 'Extraer páginas' && Boolean(globalThis.PDFLib)"), 'Extraer sin conexión');
    const synthetic = Buffer.from(await extract.view(`(async () => {
      const pdf = await PDFLib.PDFDocument.create();
      const font = await pdf.embedFont(PDFLib.StandardFonts.Helvetica);
      for (const [i, angle] of [0, 0, 90, 180, 270, 90, 0].entries()) {
        const page = pdf.addPage(i === 1 ? [460, 310] : [310, 460]);
        if (i === 4) page.setCropBox(10, 20, 280, 410);
        page.setRotation(PDFLib.degrees(angle));
        page.drawText('ORIGINAL ' + (i + 1), { x: 70, y: 220, font, size: 20 });
      }
      return Array.from(await pdf.save());
    })()`));
    const load = (view, frame = false) => view(`(() => {
      const doc = ${frame ? "document.querySelector('#number-editor').contentDocument" : 'document'};
      const input = doc.querySelector('#pdf-file');
      const transfer = new DataTransfer();
      transfer.items.add(new File([Uint8Array.fromBase64('${synthetic.toString('base64')}')], 'paginas-sinteticas.pdf'));
      input.files = transfer.files;
      input.dispatchEvent(new Event('change'));
    })()`);
    const readOutput = async (view, suffix, label = suffix) => {
      const download = path.join(temp, `paginas-sinteticas-${suffix}.pdf`);
      const bytes = await until(async () => {
        const data = await readFile(download).catch(() => null);
        return data?.subarray(-16).includes('%%EOF') ? data : null;
      }, suffix);
      await unlink(download);
      if (process.env.PDEDALO_PDF_SAMPLES) {
        await mkdir(process.env.PDEDALO_PDF_SAMPLES, { recursive: true });
        await writeFile(path.join(process.env.PDEDALO_PDF_SAMPLES, 'paginas-sinteticas.pdf'), synthetic);
        await writeFile(path.join(process.env.PDEDALO_PDF_SAMPLES, `paginas-sinteticas-${label}.pdf`), bytes);
      }
      return view(`(async () => {
        const { getDocument } = await import('./lib/pdfjs/pdf.mjs');
        await import('./lib/pdfjs/pdf.worker.mjs');
        const task = getDocument({ data: Uint8Array.fromBase64('${bytes.toString('base64')}'), useWasm: false });
        const pdf = await task.promise;
        const pages = [];
        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i), viewport = page.getViewport({ scale: 1 });
          const items = (await page.getTextContent()).items.filter(item => item.str.trim());
          const last = items.at(-1);
          const [x,y] = viewport.convertToViewportPoint(...last.transform.slice(4));
          const [endX,endY] = viewport.convertToViewportPoint(last.transform[4] + last.transform[0], last.transform[5] + last.transform[1]);
          pages.push({ text: items.map(item => item.str), x, y, endX, endY,
            width: viewport.width, height: viewport.height, textWidth: last.width });
        }
        await task.destroy();
        return pages;
      })()`);
    };
    const setRange = value => extract.view(`(() => {
      const input = document.querySelector('#page-range'); input.value = '${value}'; input.dispatchEvent(new Event('input'));
    })()`);
    assert.equal(await extract.view("document.querySelector('#pdf-pages').hidden"), true);
    await load(extract.view);
    await until(() => extract.view("document.querySelectorAll('#pdf-pages li').length === 7"), 'PDF de siete páginas');
    await extract.view("document.querySelector('#pdf-pages .page-thumbnail').click()");
    assert.equal(await extract.view("document.querySelector('#page-range').value"), '1');
    await setRange('2–9');
    assert.equal(await extract.view("document.querySelector('#page-range').getAttribute('aria-invalid')"), 'true');
    assert.equal(await extract.view("document.querySelector('#save-copy').disabled"), true);
    await setRange('2–4, 7');
    assert.equal(await extract.view("document.querySelectorAll('#pdf-pages :checked').length"), 4);
    assert.match(await extract.view("document.querySelector('#range-status').textContent"), /4 páginas/);
    await click(extract.view, 'save-copy');
    assert.deepEqual((await readOutput(extract.view, 'extraido')).map(page => page.text[0]), [2, 3, 4, 7].map(i => 'ORIGINAL ' + i));
    await extract.view("location.hash = '#organizar'");
    await until(() => extract.view("document.querySelector('#editor-title').textContent === 'Organizar páginas'"), 'Organizar dentro del editor');
    await extract.view("document.querySelector('[data-page=\"2\"] .page-select').click(); document.querySelector('#page-commands [data-action=up]').click()");
    await extract.view("location.hash = '#extraer'");
    await until(() => extract.view("document.querySelector('#editor-title').textContent === 'Extraer páginas'"), 'volver a Extraer');
    assert.equal(await extract.view("document.querySelector('#page-range').value"), '1, 3–4, 7');
    await setRange('1–2');
    assert.deepEqual(await extract.view("[...document.querySelectorAll('#pdf-pages :checked')].map(box => box.closest('li').querySelector('strong').textContent)"),
      ['1. Página original 2', '2. Página original 1']);
    await click(extract.view, 'save-copy');
    assert.deepEqual((await readOutput(extract.view, 'extraido', 'extraido-reordenado')).map(page => page.text[0]), ['ORIGINAL 2', 'ORIGINAL 1']);
    await extract.view("document.querySelector('[data-tool-docx]').click()");
    await until(() => extract.view("location.pathname.endsWith('/tool.html') && document.querySelector('#main-tools')?.hidden === false"), 'menú desde Extraer');
    await close(extract.target);

    popup = await openPopup();
    const number = await openFrom(popup, 'popup-number', 'tool.html#numerar');
    await number.view.command('Network.enable');
    await number.view.command('Network.emulateNetworkConditions', offline);
    await number.view.reload();
    const inFrame = expression => number.view(`(() => {
      const document = window.document.querySelector('#number-editor').contentDocument;
      return (${expression});
    })()`);
    await until(() => number.view("document.querySelector('#number-editor')?.contentDocument?.querySelector('#editor-title')?.textContent === 'Numerar páginas'"), 'Numerar en la pestaña principal');
    assert.equal(await inFrame("document.querySelector('#pdf-pages').hidden"), true);
    await load(number.view, true);
    await until(() => inFrame("document.querySelectorAll('#pdf-pages li').length === 7"), 'PDF cargado en la pestaña principal');
    const setNumber = (evaluate, position, start) => evaluate(`(() => {
      for (const [id, value] of [['number-position', '${position}'], ['number-start', '${start}']]) {
        const field = document.getElementById(id);
        field.value = value;
        field.dispatchEvent(new Event('input'));
      }
    })()`);
    await setNumber(inFrame, 'left', '5');
    await inFrame("document.querySelector('#pdf-pages li').scrollIntoView({ block: 'center' })");
    await until(() => inFrame("document.querySelector('.page-number-overlay:not([hidden]) text')?.textContent === '5'"), 'número visible en la miniatura')
      .catch(async error => {
        const details = await inFrame(`({
          values: [document.querySelector('#number-start').value, document.querySelector('#number-position').value],
          status: document.querySelector('#editor-status').textContent,
          options: document.querySelector('#number-status').textContent,
          cards: Array.from(document.querySelectorAll('#pdf-pages li')).slice(0,3).map(card => card.innerText),
          svg: document.querySelector('.page-number-overlay').outerHTML
        })`);
        throw new Error(JSON.stringify(details), { cause: error });
      });
    await inFrame("document.querySelector('#save-copy').click()");
    const leftPages = await readOutput(number.view, 'numerado', 'numerado-izquierda');
    await setNumber(inFrame, 'right', '5');
    await inFrame("document.querySelector('#open-number-tab a').click()").catch(() => {});
    const detached = await findTarget(base + 'organizar.html?modo=numerar');
    const editor = await connect(detached);
    await until(() => editor("document.querySelectorAll('#pdf-pages li').length === 7"), 'PDF transferido a la nueva pestaña');
    assert.equal(await editor("document.querySelector('#number-start').value"), '5');
    assert.equal(await editor("document.querySelector('#number-position').value"), 'right');
    await click(editor, 'save-copy');
    const rightPages = await readOutput(editor, 'numerado');
    await setNumber(editor, 'center', '5');
    await click(editor, 'save-copy');
    const centerPages = await readOutput(editor, 'numerado', 'numerado-centro');
    for (const [group, offset] of [
      [leftPages, page => page.x - 24],
      [centerPages, page => page.x + page.textWidth / 2 - page.width / 2],
      [rightPages, page => page.width - page.x - page.textWidth - 24]
    ]) {
      assert.equal(group.length, 7);
      for (const [i, page] of group.entries()) {
        assert.deepEqual(page.text, ['ORIGINAL ' + (i + 1), String(i + 5)]);
        assert.ok(Math.abs(page.height - page.y - 24) < .1, 'número al pie visible');
        assert.ok(Math.abs(offset(page)) < .1, 'alineación visible');
        assert.ok(page.endX > page.x && Math.abs(page.endY - page.y) < .1, 'número horizontal');
      }
    }
    await editor("document.querySelector('[data-tool-docx]').click()");
    await until(() => editor("location.pathname.endsWith('/tool.html') && document.querySelector('#main-tools')?.hidden === false"), 'menú desde Numerar');
    await close(detached);
    await number.view("location.hash = ''");
    await until(() => number.view("document.querySelector('#main-tools').hidden === false"), 'menú principal');
    await number.view("document.querySelector('#main-tools a[href=\"tool.html#numerar\"]').click()");
    await until(() => number.view("document.querySelector('#number-view').hidden === false"), 'Numerar desde el menú principal');
    await number.view("location.hash = ''");
    await until(() => number.view("document.querySelector('#main-tools').hidden === false"), 'regreso al menú principal');
    await number.view("document.querySelector('#main-tools a[href=\"tool.html#extraer\"]').click()");
    await until(() => inFrame("document.querySelector('#editor-title').textContent === 'Extraer páginas'"), 'Extraer en la misma pestaña');
    await close(number.target);
    console.log('PDF: extracción 2–4, 7 reabierta; numeración 5–11 reabierta y verificada al pie; traslado y accesos en Chrome Offline.');
  }

  async function checkPopupSizing() {
    const run = await openPopup();
    await run('document.fonts.ready.then(() => true)');
    const measurements = [];
    async function uploadState(id, selected, keyboard = false) {
      assert.deepEqual(await run(`(() => {
        const zone=document.getElementById('${id}');
        return [zone.classList.contains('is-compact'),zone.querySelector('.upload-more').hidden,
          [...zone.querySelectorAll('.upload-initial')].every(node=>node.hidden),zone.offsetHeight];
      })()`).then(([compact,hidden,initial,height]) => [compact,hidden,initial,selected ? height <= 44 : height >= 100]),
      [selected,!selected,selected,true]);
      if (!selected) return;
      // Interceptar evita abrir un diálogo nativo durante la automatización.
      let opened = 0;
      const observe = message => { if(message.method==='Page.fileChooserOpened') opened++; };
      observers.add(observe);
      await run.command('Page.setInterceptFileChooserDialog',{enabled:true});
      try {
        await run(`document.getElementById('${id}').scrollIntoView({block:'center'})`);
        if(keyboard) {
          await run(`document.getElementById('${id}').focus()`);
          await run.command('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,text:'\r'});
          await run.command('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
        } else {
          const point=await run(`(() => {const r=document.getElementById('${id}').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
          await run.command('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...point});
          await run.command('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...point});
        }
        await until(()=>opened>0,'Selector accesible desde la franja');
      } finally {
        observers.delete(observe);
        await run.command('Page.setInterceptFileChooserDialog',{enabled:false});
      }
    }
    async function inspect(label) {
      const info = await run(`(() => {
        const root=document.scrollingElement, card=document.querySelector('.popup-card');
        const footer=document.querySelector('.popup-privacy').getBoundingClientRect();
        const title=document.createRange(); title.selectNodeContents(document.querySelector('.brand-name h1'));
        const nested=[...card.querySelectorAll('*')].filter(node => {
          const s=getComputedStyle(node);
          return s.visibility !== 'hidden' && node.getClientRects().length && ['auto','scroll'].includes(s.overflowY) && node.scrollHeight > node.clientHeight+1;
        });
        const engine=document.querySelector('#popup-engine');
        return {width:document.body.clientWidth,height:innerHeight,content:card.offsetHeight,
          bottomGap:root.scrollHeight-(footer.bottom+scrollY),horizontal:root.scrollWidth>root.clientWidth,
          nested:nested.length,titleLines:title.getClientRects().length,
          hiddenViews:[...document.querySelectorAll('[hidden]')].every(node=>node.getClientRects().length===0),
          overflow:[getComputedStyle(document.documentElement).overflowX,getComputedStyle(card).overflowY],
          engine:[engine.clientWidth,engine.clientHeight,engine.contentWindow.innerWidth,engine.contentWindow.innerHeight]};
      })()`);
      assert.equal(info.width,400);
      assert.ok(info.bottomGap >= 12 && info.bottomGap <= 16,JSON.stringify(info));
      assert.equal(info.horizontal,false,JSON.stringify(info));
      assert.equal(info.nested,0);
      assert.equal(info.titleLines,1);
      assert.equal(info.hiddenViews,true);
      assert.ok(!info.overflow.includes('hidden'));
      assert.deepEqual(info.engine,[1280,800,1280,800]);
      measurements.push({label,...info});
      await run.capture(label);
      return info;
    }
    for(const theme of ['light','dark']) {
      await run(`if(document.documentElement.dataset.theme!=='${theme}') document.querySelector('[data-theme-toggle]').click()`);
      const prefix=`tamano-${theme}`;
      const menu=await inspect(prefix+'-menu');
      assert.ok(menu.height < 560,'El menú no reserva los 540 px anteriores');
      async function back(id) {
        await click(run,id);
        await until(()=>run(`Math.abs(innerHeight-${menu.height}) <= 2 && scrollY===0`),'El popup reduce su altura al menú');
        await inspect(prefix+'-menu-regreso');
      }
      await chooseDocx(run);
      await uploadState('drop-zone',false);
      await inspect(prefix+'-docx-vacio');
      await back('popup-back');
      await click(run,'popup-images');
      await until(()=>run("!document.querySelector('#compose-files').disabled"),'Imágenes disponibles');
      await uploadState('compose-drop',false);
      await inspect(prefix+'-imagenes-vacio');
      await back('popup-images-back');
      await chooseDocx(run);
      await add(run,Array(8).fill(simple));
      await uploadState('drop-zone',true);
      await uploadState('drop-zone',true,true);
      await add(run,['10-Informe con espacios tildes y ñ-sintetico.docx'],true);
      assert.equal(await run("document.querySelector('#popup-files').children.length"),9,'La franja agrega sin reemplazar');
      const card=await run(`(() => {
        const row=document.querySelector('#popup-files li:last-child'),name=row.querySelector('.queue-file');
        const range=document.createRange();range.selectNode(name.firstChild);
        return [row.querySelector('button').offsetWidth < row.offsetWidth/2,range.getClientRects().length>1];
      })()`);
      assert.deepEqual(card,[true,true],'Nombre multilínea y Quitar compacto');
      const long=await inspect(prefix+'-docx-lista');
      assert.ok(long.content > long.height,'La lista larga usa desplazamiento principal');
      await back('popup-back');
      await chooseDocx(run);
      await run("while(document.querySelector('#popup-files').children.length>1)document.querySelector('#popup-files li:last-child button').click()");
      await checkPopupConvert(run,'01-simple-sintetico.pdf',1);
      assert.equal(await run("document.querySelector('#popup-warnings').getClientRects().length"),1,'Avisos visibles en el popup');
      await inspect(prefix+'-docx-convertido');
      await back('popup-back');
      await click(run,'popup-images');
      const png=(await readFile(new URL('../tests/fixtures/imagen-1-sintetico.png',import.meta.url))).toString('base64');
      await run(`(() => {const data=new DataTransfer(); data.items.add(new File([Uint8Array.fromBase64('${png}')],'Imagen sintética con nombre largo para revisar el ajuste de línea.png')); const input=document.querySelector('#compose-files');input.files=data.files;input.dispatchEvent(new Event('change'));})()`);
      await until(()=>run("!document.querySelector('#compose-files').disabled"),'Imagen cargada');
      await uploadState('compose-drop',true);
      await uploadState('compose-drop',true,true);
      assert.deepEqual(await run("(() => {const row=document.querySelector('#compose-list li');const name=document.createRange();name.selectNodeContents(row.querySelector('strong'));return [row.querySelector('[data-action=remove]').offsetWidth < row.offsetWidth/2,name.getClientRects().length>1];})()"),[true,true]);
      await inspect(prefix+'-imagenes-archivo');
      await click(run,'compose-save');
      await until(()=>run("document.querySelector('#compose-status').dataset.state==='success'"),'PDF de imágenes descargado');
      const bytes=await verifyPdf('imagenes-pdedalo.pdf');
      assert.equal((await PDFDocument.load(bytes)).getPageCount(),1);
      await unlink(path.join(temp,'imagenes-pdedalo.pdf'));
      await back('popup-images-back');
      // Cada recorrido vuelve a empezar sin archivos, en la misma ventanita.
      await chooseDocx(run);
      await run("document.querySelector('#popup-files button').click()");
      await uploadState('drop-zone',false);
      await back('popup-back');
      await click(run,'popup-images');
      await run("document.querySelector('#compose-list [data-action=remove]').click()");
      await uploadState('compose-drop',false);
      await back('popup-images-back');
    }
    await chooseDocx(run);
    await add(run,['16-secciones-vertical-horizontal-vertical-sintetico.docx']);
    await checkPopupConvert(run,'16-secciones-vertical-horizontal-vertical-sintetico.pdf',6);
    await writeFile(path.join(temp,'popup-sizing.json'),JSON.stringify(measurements,null,2));
    console.log('Medidas del popup: '+path.join(temp,'popup-sizing.json'));
    console.log('Popup adaptable: menú → DOCX → menú → Imágenes → menú, con y sin archivos, ambos temas, conversión local y viewport del papel intacto.');
  }

  if (upgradeFrom) {
    await checkUpgrade();
  } else if (process.env.PDEDALO_POPUP_SIZING_ONLY) {
    await checkPopupSizing();
  } else if (process.env.PDEDALO_POPUP_CLOSE_ONLY) {
    await checkPopupClose();
  } else if (process.env.PDEDALO_APPLY_ONLY) {
    await checkApply({ openPopup, openFrom, until, close, temp });
  } else if (process.env.PDEDALO_NAVIGATION_ONLY) {
    await checkNavigation({ openPopup, openFrom, until, close });
  } else if (process.env.PDEDALO_BRANDING_ONLY) {
    await checkBranding({ openPopup, openFrom, until, close, beta: Boolean(betaPath), id, send, connect });
  } else if (process.env.PDEDALO_COMPOSE_ONLY) {
    await checkCompose({ openPopup, openFrom, findTarget, connect, close, until, base, temp });
  } else if (process.env.PDEDALO_PDF_ONLY) {
    await checkPdfTools();
  } else {
  let run = await openPopup();
  assert.deepEqual(await run('chrome.storage.local.get(null)'), {}, 'Instalación limpia');
  for (const theme of ['light', 'dark']) {
    await run(`if (document.documentElement.dataset.theme !== '${theme}') document.querySelector('[data-theme-toggle]').click()`);
    assert.deepEqual(await run(`(() => {
      const grid = document.querySelector('.tools-grid');
      const card = document.querySelector('.popup-card');
      const style = getComputedStyle(grid);
      return [grid.children.length, grid.querySelectorAll('button:disabled small').length,
        style.gridTemplateColumns.split(' ').length, style.gridTemplateRows.split(' ').length,
        card.scrollWidth <= card.clientWidth, card.scrollHeight <= card.clientHeight,
        document.documentElement.scrollWidth <= innerWidth];
    })()`), [11, 0, 2, 6, true, true, true]);
    await run.capture(`menu-popup-${theme}`);
  }
  await chooseDocx(run);
  await click(run, 'popup-back');
  assert.equal(await run("document.querySelector('#popup-tools').hidden"), false);
  assert.equal(await run("document.querySelector('#conversion-view').hidden"), true);
  assert.equal(await run("document.activeElement.hasAttribute('data-tool-docx')"), true);
  const home = await openFrom(run, 'popup-open-home', 'tool.html');
  await until(() => home.view("document.querySelectorAll('#main-tools .tool-option').length === 11"), 'once herramientas');
  assert.deepEqual(await home.view(`(() => {
    const sheets = [...document.querySelectorAll('.tool-sheet')];
    return [location.hash, sheets.length, sheets.every(sheet => sheet.offsetHeight > 0),
      document.querySelector('#docx-view').hidden, document.querySelector('#preview-panel').hidden];
  })()`), ['', 11, true, true, true]);
  await close(home.target);
  run = await openPopup();
  await chooseDocx(run);
  assert.equal(await run("document.querySelector('.popup-card').scrollWidth <= document.querySelector('.popup-card').clientWidth"), true);
  assert.equal(await run("document.querySelector('#popup-convert').disabled"), true);
  const empty = await openFrom(run, 'popup-preview', 'tool.html');
  await until(() => empty.view("document.querySelector('#file')?.disabled === false"), 'carga sin selección');
  assert.equal(await empty.view("document.querySelector('#docx-view').hidden"), false);
  assert.equal(await empty.view("document.querySelector('#file-info').textContent"), '');
  assert.equal(await empty.view("getComputedStyle(document.querySelector('#preview-panel')).display"), 'none');
  assert.equal(await empty.view("document.querySelector('#main-tools').hidden"), false);
  await empty.view("document.querySelector('#main-tools [data-tool-docx]').click()");
  await until(() => empty.view("!document.querySelector('#main-tools').hidden && !document.querySelector('#docx-view').hidden"), 'formulario principal');
  await close(empty.target);

  run = await openPopup();
  await chooseDocx(run);
  await add(run, [simple]);
  await add(run, [second], true);
  assert.equal(await run("document.querySelectorAll('#popup-files li').length"), 2);
  assert.equal(await run("document.querySelector('#popup-convert').disabled"), false);
  assert.equal(await run("document.querySelector('#popup-convert').textContent"), 'Convertir 2 archivos');
  await run("document.querySelector('#popup-files li:last-child > button').click()");
  await checkPopupConvert(run, '01-simple-sintetico.pdf', 1);
  await run("document.querySelector('#popup-files button').click()");
  await add(run, ['08-danado-sintetico.docx']);
  await click(run, 'popup-convert');
  await until(() => run("document.querySelector('#popup-status').dataset.state === 'error'"), 'DOCX dañado en popup');
  assert.equal(await run("document.querySelector('#popup-download').hidden"), true);
  await run("document.querySelector('#popup-files button').click()");
  await add(run, [simple]);
  const individual = await previewOne(run, simple);
  if (storePath) {
    await individual.view(`(() => {
      const frame = document.querySelector('#preview').contentWindow;
      frame.print = () => {
        window.printInvoked = true;
        frame.dispatchEvent(new frame.Event('afterprint'));
      };
    })()`);
    await click(individual.view, 'print');
    await until(() => individual.view("window.printInvoked === true && document.querySelector('#status').textContent.startsWith('Diálogo de impresión cerrado')"), 'invocación de impresión y afterprint');
  }
  await click(individual.view, 'download');
  await verifyPdf('01-simple-sintetico.pdf');
  await click(individual.view, 'remove-file');
  assert.equal(await individual.view("getComputedStyle(document.querySelector('#preview-panel')).display"), 'none');
  assert.match(await individual.view("document.querySelector('#status').textContent"), /Selecciona un documento/);
  await individual.view(`(() => {
    const transfer = new DataTransfer();
    transfer.items.add(new File(['no es un documento'], 'danado.docx'));
    const input = document.querySelector('#file');
    input.files = transfer.files;
    input.dispatchEvent(new Event('change'));
    document.querySelector('#render').click();
  })()`);
  await until(() => individual.view("document.querySelector('#status').dataset.state === 'error'"), 'error de vista previa');
  assert.equal(await individual.view("getComputedStyle(document.querySelector('#preview-panel')).display"), 'none');
  await close(individual.target);

  run = await openPopup();
  await chooseDocx(run);
  await add(run, [simple, second]);
  await add(run, Array(18).fill(simple));
  assert.equal(await run("document.querySelectorAll('#popup-files li').length"), 20);
  await add(run, [simple]);
  assert.equal(await run("document.querySelectorAll('#popup-files li').length"), 20);
  assert.match(await run("document.querySelector('#popup-status').textContent"), /máximo es 20/);
  await run("while (document.querySelector('#popup-files').children.length > 2) document.querySelector('#popup-files li:last-child > button').click()");
  const tabsBeforeBatch = await browserTabs();
  await run("document.querySelector('#popup-files li:nth-child(2) .popup-order button').click()");
  await click(run, 'popup-convert');
  await downloadBatch(run, [second, simple].map(name => name.replace('.docx', '.pdf')));
  assert.deepEqual(await browserTabs(), tabsBeforeBatch);
  const queued = await openFrom(run, 'popup-preview', 'batch/batch.html');
  await until(() => queued.view("document.querySelectorAll('#results li').length === 2"), 'lote recibido desde el popup');
  assert.match(await queued.view("document.querySelector('#results').textContent"), /02-tabla-imagen-lista-sintetico\.docx.*01-simple-sintetico\.docx/);
  await until(() => queued.view("!document.querySelector('#start').disabled"), 'lote listo al llegar a la pestaña');
  await click(queued.view, 'start');
  await downloadBatch(queued.view, [second, simple].map(name => name.replace('.docx', '.pdf')), 'download');
  await close(queued.target);

  const full = await openPopup();
  const tool = await openFrom(full, 'popup-open-home', 'tool.html');
  await tool.view("document.querySelector('#main-tools [data-tool-docx]').click()");
  await until(() => tool.view("!document.querySelector('#file')?.disabled"), 'selección múltiple en la pestaña DOCX');
  await tool.view(`(() => {
    const transfer = new DataTransfer();
    const input = document.querySelector('#file');
    for (const [name, data] of ${JSON.stringify(await docxFiles([simple, second]))}) {
      transfer.items.add(new File([Uint8Array.fromBase64(data)], name));
    }
    input.files = transfer.files;
    input.dispatchEvent(new Event('change'));
  })()`);
  assert.equal(await tool.view("document.querySelectorAll('#received-files li').length"), 2);
  const fromTool = await openFrom(tool.view, 'docx-batch', 'batch/batch.html');
  await until(() => fromTool.view("document.querySelectorAll('#results li').length === 2"), 'lote recibido desde DOCX');
  await fromTool.view("document.querySelector('[data-tool-docx]').click()");
  await until(() => fromTool.view("location.pathname.endsWith('/tool.html') && document.querySelector('#main-tools')?.hidden === false"), 'menú desde el lote en la misma pestaña');
  await close(fromTool.target);
  await close(tool.target);

    run = await openPopup();
    await chooseDocx(run);
    await add(run, [second]);
    await checkPopupConvert(run, '02-tabla-imagen-lista-sintetico.pdf', 1);
    const direct = await previewOne(run, second);
    assert.ok((await direct.view("document.querySelector('#file-info').textContent")).includes(second));
    assert.equal(await direct.view("document.querySelector('#preview-panel').hidden"), false);
    await until(() => direct.view("!document.querySelector('#main-tools').hidden"), 'menú principal');
    assert.equal(await direct.view("document.querySelectorAll('.tool-option').length"), 11);
    assert.equal(await direct.view("document.querySelector('.tool-option[href=\"tool.html#organizar\"]').target"), '');
    for (const theme of ['light', 'dark']) {
      await direct.view(`if (document.documentElement.dataset.theme !== '${theme}') document.querySelector('[data-theme-toggle]').click()`);
      assert.equal(await direct.view("document.querySelectorAll('.tool-option:disabled small').length"), 0);
    }
    await close(direct.target);
    run = await openPopup();
    await checkEditor(run);
    await checkPdfTools();
    await checkCompose({ openPopup, openFrom, findTarget, connect, close, until, base, temp });
    await checkNavigation({ openPopup, openFrom, until, close });
    await checkApply({ openPopup, openFrom, until, close, temp });
    run = await openPopup();
    await chooseDocx(run);
    await add(run, ['03-saltos-sintetico.docx']);
    await checkPopupConvert(run, '03-saltos-sintetico.pdf', 3);
    await run("document.querySelector('#popup-files button').click()");
    await add(run, ['15-repaginacion-entre-saltos-sintetico.docx']);
    await checkPopupConvert(run, '15-repaginacion-entre-saltos-sintetico.pdf', 5);
    await close({ targetId: lastPopup });
    run = await openPopup();
    await chooseDocx(run);
    await add(run, ['11-recurso-externo-sintetico.docx']);
    const offlineDocx = await openFrom(run, 'popup-preview', 'tool.html');
    await offlineDocx.view.command('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await until(() => offlineDocx.view("document.querySelector('#status').textContent.startsWith('Vista previa lista')"), 'DOCX con recursos externos saneado sin conexión');
    await click(offlineDocx.view, 'download');
    await verifyPdf('11-recurso-externo-sintetico.pdf');
    await close(offlineDocx.target);
    await checkPopupWarnings();
  }
  assert.deepEqual([...pageErrors], []);
  assert.deepEqual([...webRequests], []);
  console.log('Chrome sin conexión: sin solicitudes HTTP ni errores JavaScript en las vistas verificadas.');
} finally { child.kill(); }
