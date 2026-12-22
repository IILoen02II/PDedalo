// Prueba local en Chrome sin ventana. --batch y --ui comprueban la interfaz y las descargas.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { buildExtension } from './build-extension.mjs';
import { createRequire } from 'node:module';

const root = fileURLToPath(new URL('../', import.meta.url));
const batch = process.argv.includes('--batch');
const ui = process.argv.includes('--ui');
const chrome = process.argv.slice(2).find(arg => !arg.startsWith('--')) || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const temp = await mkdtemp(path.join(os.tmpdir(), batch ? 'dedalo-batch-' : 'dedalo-phase3-'));
const served = batch || ui ? await buildExtension(temp, 'development') : root;
const manifest = JSON.parse(await readFile(path.join(served, 'manifest.json')));
const server = http.createServer(async (req, res) => {
  const name = new URL(req.url, 'http://localhost').pathname;
  // Solo recursos de las páginas de prueba, nunca DOCX ni archivos privados.
  if (!/^\/(?:preview\.(?:html|css)|styles\.css|assets\/identity\.css|js\/[a-z-]+\.js|lib\/[a-z0-9-]+\/vendor\.js)$/.test(name)
    && !(batch && /^\/batch\/[a-z]+\.(?:html|js)$/.test(name))
    && !(ui && name === '/tool.html')) {
    res.writeHead(404).end();
    return;
  }
  try {
    const type = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css' }[path.extname(name)];
    res.writeHead(200, { 'Content-Type': type, 'Content-Security-Policy': manifest.content_security_policy.extension_pages });
    res.end(await readFile(path.join(served, name.slice(1))));
  } catch { res.end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const address = `http://127.0.0.1:${server.address().port}/${ui ? 'tool.html' : batch ? 'batch/batch.html' : 'preview.html'}`;
const child = spawn(chrome, ['--headless', '--disable-gpu', '--no-first-run', '--disable-background-networking',
  '--remote-debugging-port=0', `--user-data-dir=${path.join(temp, 'profile')}`, address],
{ windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
child.stderr.resume();
let ws;
try {
  let port;
  for (let i = 0; i < 100 && !port; i++) {
    try { [port] = (await readFile(path.join(temp, 'profile', 'DevToolsActivePort'), 'utf8')).trim().split(/\s+/); }
    catch { await delay(100); }
  }
  assert.ok(port, 'Chrome no abrió DevTools');
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const target = targets.find(item => item.type === 'page');
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  let next = 0;
  const pending = new Map();
  ws.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    const { id, result, error } = message;
    if (message.method === 'Page.javascriptDialogOpening' && message.params.type === 'beforeunload') {
      void send('Page.handleJavaScriptDialog', { accept: true });
    }
    const listener = pending.get(id);
    if (listener) { pending.delete(id); listener(error, result); }
  });
  function send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++next;
      const timer = setTimeout(() => { pending.delete(id); reject(new Error(`Tiempo agotado: ${method}`)); }, 90_000);
      pending.set(id, (error, result) => {
        clearTimeout(timer);
        error ? reject(new Error(error.message)) : resolve(result);
      });
      ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async function evaluate(expression) {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  }
  async function waitFor(expression) {
    for (let i = 0; i < 300; i++) {
      if (await evaluate(expression)) return;
      await delay(100);
    }
    throw new Error(`Tiempo agotado: ${expression} (estado: ${await evaluate("document.querySelector('#status')?.textContent")})`);
  }
  async function checkBatch() {
    const { JSZip } = createRequire(import.meta.url)('./fixture-utils.cjs');
    const fixture = async (name, output = name) => [output + '.docx',
      (await readFile(path.join(root, 'tests/fixtures', name + '-sintetico.docx'))).toString('base64')];
    async function select(entries, drop = false) {
      await evaluate(`(() => {
        const transfer = new DataTransfer();
        for (const [name, bytes] of ${JSON.stringify(entries)}) {
          transfer.items.add(new File([Uint8Array.from(atob(bytes), c => c.charCodeAt(0))], name));
        }
        ${drop ? "document.querySelector('#drop-zone').dispatchEvent(new DragEvent('drop', {bubbles:true, cancelable:true, dataTransfer:transfer}));"
        : "const input = document.querySelector('#files'); input.files = transfer.files; input.dispatchEvent(new Event('change'));"}
      })()`);
    }
    await waitFor("document.querySelector('#files')?.disabled === false");
    await send('Network.enable');
    await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: temp });
    const same = 'Informe ñ';
    const first = await fixture('01-simple', same), second = await fixture('03-saltos', same);
    await select([first, await fixture('08-danado'), await fixture('13-imagen-fuera-de-hoja'), second], true);
    await evaluate("document.querySelector('#start').click()");
    await waitFor("!document.querySelector('#download').disabled");
    const rows = await evaluate("[...document.querySelectorAll('#results li')].map(li => li.textContent)");
    assert.match(rows[0], /Listo: Informe ñ\.pdf/);
    assert.match(rows[1], /Error:.*dañado/);
    assert.match(rows[2], /Error:.*posible recorte/);
    assert.match(rows[3], /Listo: Informe ñ \(2\)\.pdf/);
    assert.equal(await evaluate("document.querySelector('#preview').contentDocument.querySelector('#document').childElementCount"), 0);
    await evaluate("document.querySelector('#download').click()");
    let bytes;
    for (let i = 0; i < 100 && !bytes; i++) {
      try { bytes = await readFile(path.join(temp, 'PDedalo-lote.zip')); } catch { await delay(100); }
    }
    const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
    assert.deepEqual(Object.keys(zip.files), ['Informe ñ.pdf', 'Informe ñ (2).pdf']);
    for (const entry of Object.values(zip.files)) assert.match(await entry.async('string'), /^%PDF-/);
    console.log('Lote Offline: ZIP descargado con dos PDF válidos; dañado y recorte excluidos; DOM limpio.');

    const long = await fixture('05-cincuenta-paginas'), simple = await fixture('01-simple');
    const queuedRows = () => evaluate("[...document.querySelectorAll('#results li')].map(li => li.textContent)");
    await select([long]);
    await select([simple], true);
    const queue = await queuedRows();
    assert.equal(queue.length, 2);
    assert.ok(queue[0].startsWith(long[0]));
    assert.ok(queue[1].startsWith(simple[0]));
    await select(Array(19).fill(simple));
    assert.match(await evaluate("document.querySelector('#status').textContent"), /máximo es 20/);
    assert.deepEqual(await queuedRows(), queue);
    await evaluate(`(() => {
      const transfer = new DataTransfer();
      const chunk = new Blob([new Uint8Array(1024 ** 2)]);
      transfer.items.add(new File(Array(80).fill(chunk), 'entrada-limite.docx'));
      document.querySelector('#drop-zone').dispatchEvent(new DragEvent('drop', {
        bubbles: true, cancelable: true, dataTransfer: transfer
      }));
    })()`);
    assert.match(await evaluate("document.querySelector('#status').textContent"), /tamaño total supera 80/);
    assert.deepEqual(await queuedRows(), queue);
    await evaluate("document.querySelector('#start').click()");
    await waitFor("document.querySelector('#results li').textContent.includes('Capturando página')");
    assert.match((await queuedRows())[1], /Pendiente$/);
    await evaluate("document.querySelector('#cancel').click()");
    await waitFor("document.querySelector('#status').textContent.startsWith('Lote cancelado.')");
    assert.equal(await evaluate("document.querySelector('#download').disabled"), true);
    assert.match(await evaluate("document.querySelector('#results li:last-child').textContent"), /Cancelado$/);
    assert.equal(await evaluate("document.querySelector('#preview').contentDocument.querySelector('#document').childElementCount"), 0);
    await select([simple]);
    assert.equal((await queuedRows()).length, 1);
    await evaluate("document.querySelector('#start').click()");
    await waitFor("!document.querySelector('#download').disabled");
    console.log('Cola acumulada en orden, rechazo por cantidad y tamaño sin modificarla, cancelación y reinicio verificados.');

    const external = await fixture('11-recurso-externo'), embedded = await fixture('extra-html-incrustado');
    const warnings = () => evaluate(`({
      general: [...document.querySelectorAll('#batch-warnings li')].map(li => li.textContent),
      rows: [...document.querySelectorAll('#results li')].map(li => li.querySelector('.queue-warnings')?.textContent ?? '')
    })`);
    const none = { general: [], rows: ['', ''] };
    await select([external, embedded]);
    await evaluate("document.querySelector('#start').click()");
    await waitFor("!document.querySelector('#download').disabled");
    const shown = await warnings();
    assert.equal(shown.general.length, 2, JSON.stringify(shown));
    assert.match(shown.rows[0], /Se bloquearon/);
    assert.match(shown.rows[1], /Se omitieron/);
    assert.doesNotMatch(shown.rows.join(), /fuentes incrustadas|paginación de PDedalo/);
    await select([external, embedded]);
    assert.deepEqual(await warnings(), none);
    // Se cancela desde la propia página: con un DOCX de una hoja, el lote podría terminar antes de que llegue la orden.
    const beforeCancel = await evaluate(`new Promise(resolve => {
      const results = document.querySelector('#results');
      new MutationObserver((_, observer) => {
        if (!results.lastElementChild.textContent.includes('Capturando página')) return;
        observer.disconnect();
        const text = results.querySelector('.queue-warnings')?.textContent ?? '';
        document.querySelector('#cancel').click();
        resolve(text);
      }).observe(results, { childList: true, subtree: true, characterData: true });
      document.querySelector('#start').click();
    })`);
    assert.match(beforeCancel, /Se bloquearon/);
    await waitFor("document.querySelector('#status').textContent.startsWith('Lote cancelado.')");
    assert.deepEqual(await warnings(), none);
    console.log('Avisos del lote: generales una vez, propios en su fila, limpieza al cambiar la selección y al cancelar.');
  }
  async function checkUi() {
    await waitFor("Boolean(document.querySelector('#main-tools [data-tool-docx]'))");
    for (const theme of ['light', 'dark']) {
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: theme }] });
      const palette = await evaluate(`Object.fromEntries(['--text','--surface','--page','--muted','--accent','--on-primary','--primary','--info',
        '--error','--error-text','--success','--success-text','--warning','--warning-text'].map(name =>
        [name, getComputedStyle(document.documentElement).getPropertyValue(name).trim()]))`);
      const luminance = hex => {
        const value = hex.length === 4 ? hex.slice(1).replace(/./g, c => c + c) : hex.slice(1);
        return [0, 2, 4].reduce((sum, i) => {
          const s = parseInt(value.slice(i, i + 2), 16) / 255;
          return sum + [0.2126, 0.7152, 0.0722][i / 2] * (s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4);
        }, 0);
      };
      for (const [fg, bg, min = 4.5] of [
        ['text','surface'], ['text','info'], ['muted','page'], ['accent','page'], ['accent','info'],
        ['on-primary','primary'], ['error-text','error'], ['error-text','surface'],
        ['success-text','success'], ['warning-text','warning'], ['accent','surface', 4.5]
      ]) {
        const values = [fg, bg].map(name => luminance(palette['--' + name])).sort((a, b) => b - a);
        assert.ok((values[0] + .05) / (values[1] + .05) >= min, `${theme}: ${fg} / ${bg}`);
      }
    }
    async function key(name, code) {
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key: name, code: name, windowsVirtualKeyCode: code,
        ...(name === 'Enter' ? { text: '\r', unmodifiedText: '\r' } : {}) });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key: name, code: name, windowsVirtualKeyCode: code });
    }
    await key('Tab', 9);
    assert.equal(await evaluate("document.activeElement.classList.contains('brand')"), true);
    await key('Tab', 9);
    assert.equal(await evaluate("document.activeElement.hasAttribute('data-theme-toggle')"), true);
    await key('Tab', 9);
    assert.equal(await evaluate("document.activeElement.matches('.tool-sheet[data-tool-docx]')"), true);
    assert.equal(await evaluate("getComputedStyle(document.activeElement).outlineWidth"), '2px');
    await key('Enter', 13);
    await waitFor("document.querySelector('#docx-view')?.hidden === false");
    await waitFor("document.querySelector('#file')?.disabled === false");
    const simple = await readFile(path.join(root, 'tests/fixtures/01-simple-sintetico.docx'));
    await evaluate(`(() => {
      const input = document.querySelector('#file');
      const transfer = new DataTransfer();
      transfer.items.add(new File([Uint8Array.from(atob('${simple.toString('base64')}'), c => c.charCodeAt(0))], 'simple.docx'));
      input.files = transfer.files;
      input.dispatchEvent(new Event('change'));
      document.querySelector('#render').focus();
    })()`);
    await key('Enter', 13);
    await waitFor("document.activeElement.id === 'download'");
    await send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: temp });
    await key('Enter', 13);
    await waitFor("document.querySelector('#status').textContent.startsWith('PDF preparado')");
    let downloaded;
    for (let i = 0; i < 100 && !downloaded; i++) {
      try { downloaded = await readFile(path.join(temp, 'simple.pdf')); } catch { await delay(100); }
    }
    assert.match(downloaded?.toString('ascii', 0, 5) ?? '', /^%PDF-/);
    await evaluate(`(() => {
      const frame = document.querySelector('#preview').contentWindow;
      frame.print = () => { window.printCalled = true; frame.dispatchEvent(new frame.Event('afterprint')); };
      document.querySelector('#print').focus();
    })()`);
    await key('Enter', 13);
    await waitFor("window.printCalled && document.activeElement.id === 'print'");
    assert.equal(await evaluate("document.querySelector('#docx-open-batch').hidden"), false);
    console.log('Interfaz: teclado, contraste claro y oscuro, descarga individual e invocación de impresión.');
  }
  if (ui) await checkUi();
  else if (batch) await checkBatch();
  else {
  for (let i = 0; i < 100 && !await evaluate('Boolean(globalThis.engine)'); i++) await delay(100);
  assert.ok(await evaluate('Boolean(globalThis.engine)'), 'El motor de la página no se inició');
  if (process.env.PDEDALO_DOCX_DIAGNOSTICS) {
    const folder = process.env.PDEDALO_DOCX_DIAGNOSTICS;
    const files = (await readdir(folder, { withFileTypes: true }))
      .filter(entry => entry.isFile() && /\.docx$/i.test(entry.name) &&
        (!process.env.PDEDALO_DOCX_NAME || entry.name === process.env.PDEDALO_DOCX_NAME))
      .sort((a, b) => a.name.localeCompare(b.name));
    assert.ok(files.length, 'La carpeta local no contiene DOCX');
    for (const width of [360, 900]) {
      await send('Emulation.setDeviceMetricsOverride', { width, height: 780, deviceScaleFactor: 1, mobile: false });
      for (const [index, file] of files.entries()) {
        const bytes = await readFile(path.join(folder, file.name));
        const report = await evaluate(String.raw`(async () => {
          const root = document.querySelector('#document');
          const originalRender = docx.renderAsync;
          const contents = () => ({
            text: [...root.querySelectorAll('.docx-wrapper > section.docx > article')].map(article => article.textContent).join(''),
            rows: root.querySelectorAll('.docx-wrapper > section.docx > article tr').length
          });
          let before;
          docx.renderAsync = async (...args) => {
            const result = await originalRender(...args);
            if (args[1] === root) before = contents();
            return result;
          };
          try {
            const { measurePages } = await import('./js/rendering.js');
            await engine.render(Uint8Array.fromBase64('${bytes.toString('base64')}').buffer, () => {}, () => {});
            const { pages, sizes, overflow } = measurePages(root);
            const geometry = pages.map((page, i) => {
              const box = page.getBoundingClientRect();
              const content = [...page.querySelectorAll(':scope > article')];
              const footer = page.querySelector(':scope > footer');
              return {
                left: Math.round(box.left), paper: Math.round(sizes[i].height), height: Math.round(box.height),
                width: Math.round(box.width), scrollWidth: page.scrollWidth, scrollHeight: page.scrollHeight,
                outside: [...page.querySelectorAll('*')].flatMap(element => {
                  const r = element.getBoundingClientRect();
                  if (!r.width || !r.height || (r.right <= box.right + 3 && r.left >= box.left - 3 &&
                      r.bottom <= box.top + sizes[i].height + 3 && r.top >= box.top - 3)) return [];
                  return [{tag:element.tagName,left:Math.round(r.left-box.left),top:Math.round(r.top-box.top),
                    width:Math.round(r.width),height:Math.round(r.height),position:getComputedStyle(element).position,
                    transform:getComputedStyle(element).transform}];
                }).slice(0, 8),
                blocks: content.map(article => article.children.length),
                largest: overflow.includes(i + 1) ? content.flatMap(article => [...article.children]).map(element => ({
                  tag: element.tagName, height: Math.round(element.getBoundingClientRect().height),
                  rows: element.rows?.length, images: element.querySelectorAll('img').length
                })).sort((a, b) => b.height - a.height).slice(0, 3) : undefined,
                structures: [...page.children].map(element => element.tagName),
                footerOverlap: Boolean(footer && content.some(article =>
                  article.getBoundingClientRect().bottom > footer.getBoundingClientRect().top + 3))
              };
            });
            const after = contents();
            let exportStatus = 'ok';
            try {
              const pdf = await engine.pdf(() => {});
              if (${Boolean(process.env.PDEDALO_DOCX_OUTPUT)}) {
                const data = await new Promise(resolve => {
                  const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.readAsDataURL(pdf);
                });
                globalThis.diagnosticPdf=data;
              }
              if (await pdf.slice(0, 5).text() !== '%PDF-' || !(await pdf.slice(-16).text()).includes('%%EOF')) {
                exportStatus = 'invalidPdf';
              }
            } catch (error) { exportStatus = error.code ?? 'error'; }
            return { pages: pages.length, overflow, geometry, exportStatus,
              bodyPreserved: before?.text === after.text && before?.rows === after.rows };
          } catch (error) {
            const original = error.cause ?? error;
            return { error: error.code ?? 'error', exception: original.name,
              knownDetail: original.message.match(/Cannot read properties of (?:null|undefined) \(reading '[\w-]+'\)|Maximum call stack size exceeded|Invalid character|is not a function/)?.[0],
              vendorFrame: original.stack?.match(/\bat [\w.]+ \([^\n]+\/vendor\.js:\d+:\d+\)/)?.[0]?.replace(/\(.*\/vendor\.js:/, '(vendor.js:') };
          }
          finally { docx.renderAsync = originalRender; if (!${Boolean(process.env.PDEDALO_DOCX_OUTPUT)}) engine.clear(); }
        })()`);
        if(process.env.PDEDALO_DOCX_OUTPUT) {
          await writeFile(path.join(process.env.PDEDALO_DOCX_OUTPUT,`documento-${index+1}-${width}-report.json`),JSON.stringify(report,null,2));
          if(width===900) {
            const printed=await send('Page.printToPDF',{preferCSSPageSize:true,printBackground:true});
            await writeFile(path.join(process.env.PDEDALO_DOCX_OUTPUT,`documento-${index+1}-${width}-print.pdf`),Buffer.from(printed.data,'base64'));
          }
        }
        console.log(JSON.stringify({ document: index + 1, viewport: width, ...report,geometry:report.geometry?.filter((_,i)=>report.overflow?.includes(i+1)||i===0) }));
        if(process.env.PDEDALO_DOCX_OUTPUT && report.exportStatus==='ok') {
          await writeFile(path.join(process.env.PDEDALO_DOCX_OUTPUT,`documento-${index+1}-${width}-pdedalo.pdf`),Buffer.from(await evaluate('globalThis.diagnosticPdf'),'base64'));
          await evaluate('delete globalThis.diagnosticPdf');
        }
        if(process.env.PDEDALO_DOCX_OUTPUT) await evaluate('engine.clear()');
      }
    }
  } else {
  if (process.env.PDEDALO_DOCX_WIDTH) {
    await send('Emulation.setDeviceMetricsOverride', { width: Number(process.env.PDEDALO_DOCX_WIDTH), height: 780, deviceScaleFactor: 1, mobile: false });
  }
  const names = ['02-tabla-imagen-lista', '03-saltos', '04-largo-sin-saltos', '06-a4', '06-carta',
    '06-horizontal', '06-mixto', '07-fuente-ausente', '12-paginacion-mixta', '13-imagen-fuera-de-hoja',
    '14-texto-vml', '15-repaginacion-entre-saltos', '16-secciones-vertical-horizontal-vertical', '17-dibujos-anclados'];
  const expectedSections = [1, 3, null, 1, 1, 1, 2, 1, null, 1, 1, 5, null, 4];
  const { PDFDocument } = createRequire(import.meta.url)('./fixture-utils.cjs').loadPdfLib();
  console.log(`PDF de prueba: ${temp}`);
  for (const [index, name] of names.entries()) {
    if (process.env.PDEDALO_SECTION_ONLY && !name.startsWith('16-')) continue;
    if (process.env.PDEDALO_ANCHOR_ONLY && !name.startsWith('17-')) continue;
    const input = await readFile(path.join(root, 'tests/fixtures', `${name}-sintetico.docx`));
    const info = await evaluate(`(async () => {
      const input = Uint8Array.from(atob(${JSON.stringify(input.toString('base64'))}), c => c.charCodeAt(0));
      const result = await engine.render(input.buffer, () => {}, () => {});
      const pages = [...document.querySelectorAll('.docx-wrapper > section.docx')];
      const layout = pages.map(p => [p.clientWidth, parseFloat(getComputedStyle(p).minHeight), p.scrollHeight]);
      const offsets = pages.map(page => Math.round(page.getBoundingClientRect().left));
      const sections = pages.map(page => {
        const css=getComputedStyle(page);
        return {header:page.querySelector('header')?.textContent,footer:page.querySelector('footer')?.textContent,
          margins:['paddingTop','paddingRight','paddingBottom','paddingLeft'].map(key=>parseFloat(css[key])),
          markers:[...page.querySelectorAll('article > p')].flatMap(p=>p.textContent.match(/S[123]-\\d{2}/g)||[]),
          tables:page.querySelectorAll('article table').length,images:page.querySelectorAll('article img').length,
          drawings:[...page.querySelectorAll('article img')].map(img=>{
            const r=img.getBoundingClientRect(),box=page.getBoundingClientRect(),s=getComputedStyle(img.parentElement);
            return {x:r.left-box.left,y:r.top-box.top,width:r.width,height:r.height,
              float:s.cssFloat,position:s.position,left:s.left,top:s.top};
          })};
      });
      const text = document.getElementById('document').innerText;
      const paragraphs = [...document.querySelectorAll('#document article > p')];
      const paragraphOrder = paragraphs.map(node => Number(node.textContent.match(/^Párrafo sintético (\\d+)/)?.[1])).filter(Boolean);
      const textInsidePaper = pages.every((page, i) => [...page.querySelectorAll(':scope > article *')].every(element => {
        if (!Array.from(element.childNodes).some(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim())) return true;
        const range = document.createRange();
        range.selectNodeContents(element);
        const top = page.getBoundingClientRect().top;
        return [...range.getClientRects()].every(rect => !rect.height || rect.top >= top && rect.bottom <= top + layout[i][1] + 1);
      }));
      const features = {
        table: !!document.querySelector('#document table'), image: [...document.images].some(img => img.naturalWidth > 0),
        header: text.includes('ENCABEZADO SINTÉTICO'), footer: text.includes('PIE SINTÉTICO'),
        last: text.includes('Párrafo sintético 240'), accents: text.includes('áéíóú ñÑ'),
        orderedParagraphs: paragraphOrder.length === 240 && paragraphOrder.every((n, index) => n === index + 1),
        textInsidePaper,
        rows: document.querySelectorAll('#document article table tr').length,
        orderedRows: [...document.querySelectorAll('#document article table tr')].every((row, i) => row.textContent.includes('Columna B, fila ' + (i + 1) + '.')),
        titlePages: pages.filter(page => page.querySelector('header')?.textContent.includes('ENCABEZADO ÚNICO DE PRIMERA')).length,
        continuationPages: pages.filter(page => page.querySelector('header')?.textContent.includes('ENCABEZADO DE CONTINUACIÓN')).length,
        footerPages: pages.filter(page => page.querySelector('footer')?.textContent.includes('PIE DE CONTINUACIÓN')).length,
        footerOffsets: pages.map(page => {
          const footer = page.querySelector('footer');
          return footer ? Math.round(footer.getBoundingClientRect().top - page.getBoundingClientRect().top) : null;
        }),
        finalMarker: text.includes('FINAL SINTÉTICO COMPLETO'), vmlText: text.includes('TEXTO VML CONSERVADO'),
        explicitBookends: (pages[0].querySelector('article')?.textContent ?? '').trim() === 'PORTADA SINTÉTICA' &&
          (pages.at(-1).querySelector('article')?.textContent ?? '').trim() === 'ÚLTIMA HOJA EXPLÍCITA'
      };
      const paint = globalThis.html2canvas;
      const paintedFooters = [];
      if (/^(12|15|16)-/.test(${JSON.stringify(name)})) globalThis.html2canvas = async (page, options) => {
        const footer = page.querySelector('footer');
        const delta = footer.getBoundingClientRect().top - page.getBoundingClientRect().top;
        const canvas = await paint(page, options);
        const pixels = canvas.getContext('2d').getImageData(0, Math.floor(delta * options.scale), canvas.width, 24 * options.scale).data;
        paintedFooters.push(pixels.some((channel, i) => i % 4 === 0 && channel < 64));
        return canvas;
      };
      try {
        const blob = await engine.pdf(() => {});
        const data = await new Promise(resolve => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result.split(',')[1]);
          reader.readAsDataURL(blob);
        });
        return { ...result, layout, offsets, features, sections, paintedFooters, data };
      } catch (error) { return { ...result, layout, offsets, features, sections, error: error.code || error.message }; }
      finally { globalThis.html2canvas = paint; }
    })()`);
    const { data, ...report } = info;
    if (expectedSections[index]) assert.equal(report.layout.length, expectedSections[index], name);
    else assert.ok(report.layout.length > 1, name);
    assert.ok(report.offsets.every(left => left >= 0), name + ': las hojas deben quedar dentro del origen del visor');
    if (name === '04-largo-sin-saltos') {
      assert.ok(report.features.last, 'La vista previa conserva el párrafo final');
      assert.ok(report.features.orderedParagraphs);
    }
    if (/^(12|15)-/.test(name)) {
      assert.equal(report.features.rows, 16);
      assert.ok(report.features.orderedRows && report.features.image && report.features.finalMarker);
      assert.equal(report.features.titlePages, 1);
      assert.equal(report.features.continuationPages, report.layout.length - 1);
      assert.equal(report.features.footerPages, report.layout.length);
      assert.deepEqual(report.paintedFooters, Array(report.layout.length).fill(true), 'todos los pies están pintados en el PDF por imágenes');
    }
    if (name === '15-repaginacion-entre-saltos') assert.ok(report.features.explicitBookends);
    if (name === '14-texto-vml') assert.ok(report.features.vmlText);
    if (name === '13-imagen-fuera-de-hoja' || name.startsWith('17-')) {
      assert.equal(report.error, 'captureOverflow', 'No se debe generar un PDF recortado');
      assert.equal(data, undefined);
    } else {
      assert.ok(data, `${name}: ${report.error || 'falta el PDF por imágenes'}`);
      assert.ok(report.features.textInsidePaper, name + ': el papel no cruza líneas de texto');
      assert.equal((await PDFDocument.load(Buffer.from(data, 'base64'))).getPageCount(), report.layout.length);
    }
    if (data) await writeFile(path.join(temp, `${name}-raster.pdf`), Buffer.from(data, 'base64'));
    // Imprime el documento del marco directamente; no verifica el diálogo de Chrome.
    const printed = await send('Page.printToPDF', { preferCSSPageSize: true, printBackground: true });
    await writeFile(path.join(temp, `${name}-print.pdf`), Buffer.from(printed.data, 'base64'));
    if(name.startsWith('17-')) {
      // Documenta el fallo sin dar la fidelidad por aprobada. Solo pasa la defensa.
      assert.deepEqual(report.sections.map(page=>page.images),[1,1,0,1]);
      assert.ok(report.sections[0].drawings[0].x>500,'El ancla de página se interpreta con un origen incorrecto');
      assert.equal(report.sections[1].drawings[0].left,'0px','El desplazamiento negativo se pierde');
      assert.equal(report.sections[1].drawings[0].float,'left','wrapSquare se degrada a float');
      assert.equal((await PDFDocument.load(Buffer.from(printed.data,'base64'))).getPageCount(),4);
      await writeFile(path.join(temp,'anchors-report.json'),JSON.stringify(report,null,2));
      console.log('LIMITACION REPRODUCIDA: descarga automática bloqueada; la impresión diagnóstica no demuestra fidelidad de anclajes.');
    }
    if (name.startsWith('16-')) {
      const expected = [
        {size:[11906/20,16838/20],margins:[720,1260,1080,900]},
        {size:[15840/20,12240/20],margins:[1008,1584,864,1296]},
        {size:[12240/20,15840/20],margins:[1440,1080,1080,720]}
      ];
      assert.equal(report.layout.length,6,'Dos hojas por sección, como la referencia Word');
      assert.deepEqual(report.paintedFooters,Array(6).fill(true),'Pie pintado en cada hoja rasterizada');
      for(const [i,entry] of report.sections.entries()) {
        const section=Math.floor(i/2), spec=expected[section];
        assert.equal(entry.header,`S${section+1} HEADER SINTETICO`);
        assert.equal(entry.footer,`S${section+1} FOOTER SINTETICO`);
        entry.margins.forEach((n,j)=>assert.ok(Math.abs(n-spec.margins[j]/15)<.1,'Margen conservado'));
      }
      for(let s=0;s<3;s++) {
        const group=report.sections.slice(s*2,s*2+2);
        assert.deepEqual(group.flatMap(page=>page.markers),Array.from({length:20},(_,n)=>`S${s+1}-${String(n+1).padStart(2,'0')}`));
        assert.equal(group.reduce((n,page)=>n+page.tables,0),1);
        assert.equal(group.reduce((n,page)=>n+page.images,0),1);
      }
      for(const [kind,bytes]of [['raster',Buffer.from(data,'base64')],['print',Buffer.from(printed.data,'base64')]]) {
        const output=await PDFDocument.load(bytes);
        assert.equal(output.getPageCount(),6,kind);
        output.getPages().forEach((page,i)=>{
          const {width,height}=page.getSize(), [w,h]=expected[Math.floor(i/2)].size;
          assert.ok(Math.abs(width-w)<.6&&Math.abs(height-h)<.6,kind+': tamaño y orientación de hoja '+(i+1));
        });
      }
      await writeFile(path.join(temp,'sections-report.json'),JSON.stringify(report,null,2));
    }
    console.log(JSON.stringify({ name, ...report }));
  }
  }
  }
} finally {
  ws?.close();
  child.kill();
  server.close();
}
