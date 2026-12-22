import assert from 'node:assert/strict';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';

export async function checkCompose({ openPopup, openFrom, findTarget, connect, close, until, base, temp }) {
  const offline = { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 };
  async function goOffline(view) {
    await view.command('Network.enable');
    await view.command('Network.emulateNetworkConditions', offline);
  }
  const inFrame = (view, id) => expression => view(`(() => {
    const document = window.document.querySelector('#${id}').contentDocument;
    return (${expression});
  })()`);
  async function changeFiles(view, files) {
    await view(`(() => {
      const data = new DataTransfer();
      for (const [name, source] of ${JSON.stringify(files)}) data.items.add(new File([Uint8Array.fromBase64(source)], name));
      const input = document.querySelector('#compose-files');
      input.files = data.files;
      input.dispatchEvent(new Event('change'));
    })()`);
    await until(() => view("!document.querySelector('#compose-files').disabled"), 'validación de archivos');
  }
  const rows = view => view("[...document.querySelectorAll('#compose-list strong')].map(row => row.textContent)");
  const click = (view, selector) => view(`document.querySelector(${JSON.stringify(selector)}).click()`);
  async function output(view, name, label, raster = false) {
    const downloaded = path.join(temp, name);
    const pdf = await until(async () => {
      const bytes = await readFile(downloaded).catch(() => null);
      return bytes && bytes.subarray(-16).includes('%%EOF') ? bytes : null;
    }, name);
    await unlink(downloaded);
    if (process.env.PDEDALO_PDF_SAMPLES) {
      await mkdir(process.env.PDEDALO_PDF_SAMPLES, { recursive: true });
      await writeFile(path.join(process.env.PDEDALO_PDF_SAMPLES, label + '.pdf'), pdf);
    }
    return view(`(async () => {
      await import('./lib/pdfjs/pdf.worker.mjs');
      const { getDocument } = await import('./lib/pdfjs/pdf.mjs');
      const task = getDocument({ data: Uint8Array.fromBase64('${pdf.toString('base64')}'), useWasm: false });
      const documentPdf = await task.promise, pages = [];
      for (let number = 1; number <= documentPdf.numPages; number++) {
        const page = await documentPdf.getPage(number);
        if (${raster}) {
          const viewport = page.getViewport({ scale: .65 });
          const canvas = document.createElement('canvas');
          canvas.width = Math.ceil(viewport.width);
          canvas.height = Math.ceil(viewport.height);
          await page.render({canvas, viewport}).promise;
          const ctx = canvas.getContext('2d');
          const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
          let left = canvas.width, right = 0, top = canvas.height, bottom = 0;
          for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) {
            const i = 4 * (y * canvas.width + x);
            if (Math.min(...pixels.subarray(i, i + 3)) > 210) continue;
            left = Math.min(left,x); right = Math.max(right,x); top = Math.min(top,y); bottom = Math.max(bottom,y);
          }
          const sample = (x,y) => Array.from(ctx.getImageData(x,y,1,1).data.subarray(0,3));
          const middle = sample(Math.round((left + right) / 2), Math.round((top + bottom) / 2));
          const corners = [[left+4,top+4],[right-4,top+4],[left+4,bottom-4],[right-4,bottom-4]]
            .map(([x,y]) => Math.max(...sample(x,y)) < 65);
          pages.push({ channel: middle.indexOf(Math.max(...middle)), ratio: (right-left+1)/(bottom-top+1),
            inset: Math.min(left,top,canvas.width-1-right,canvas.height-1-bottom), corners });
        } else pages.push((await page.getTextContent()).items.map(item => item.str).join(''));
      }
      await task.destroy();
      return pages;
    })()`);
  }
  function verifyImages(pages, expected) {
    assert.equal(pages.length, expected.length);
    for (const [i, page] of pages.entries()) {
      assert.equal(page.channel, expected[i][0], 'orden por color');
      assert.ok(Math.abs(page.ratio - expected[i][1]) < .06, 'proporciones');
      assert.ok(page.inset >= 14, 'márgenes visibles');
      assert.deepEqual(page.corners, [true, true, true, true], 'esquinas completas');
    }
  }
  async function detached(view, mode) {
    await click(view, '#compose-new a').catch(() => {});
    const target = await findTarget(base + 'componer.html?modo=' + mode);
    const tab = await connect(target);
    await until(() => tab("!document.querySelector('#compose-files')?.disabled && document.querySelectorAll('#compose-list li').length > 0"), 'archivos transferidos');
    assert.equal(await tab(`(async () => {
      const own = await chrome.tabs.getCurrent();
      const [selected] = await chrome.tabs.query({ active: true, currentWindow: true });
      return own.id === selected?.id;
    })()`), true);
    await goOffline(tab);
    return { target, tab };
  }

  const popup = await openPopup();
  const merge = await openFrom(popup, 'popup-merge', 'tool.html#unir');
  const embeddedMerge = inFrame(merge.view, 'merge-editor');
  await goOffline(merge.view);
  await merge.view.reload();
  await until(() => merge.view("document.querySelector('#merge-editor')?.contentDocument?.querySelector('#compose-limit')?.textContent.includes('20 PDF')"), 'Unir sin conexión');
  assert.equal(await embeddedMerge("document.querySelector('#compose-selection').hidden"), true);
  const samples = await merge.view(`(async () => {
    const { PDFDocument } = document.querySelector('#merge-editor').contentWindow.PDFLib;
    const pdfs = [];
    for (const [name, count] of [['A',1],['B',2],['C',3]]) {
      const pdf = await PDFDocument.create();
      for (let i=1; i<=count; i++) pdf.addPage().drawText(name+' '+i);
      pdfs.push([name+'.pdf', (await pdf.saveAsBase64())]);
    }
    const images = [];
    for (const [i,[width,height]] of [[300,130],[100,270],[160,160]].entries()) {
      const canvas = document.createElement('canvas');
      canvas.width = width; canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = ['#df1515','#14d120','#1415dc'][i];
      ctx.fillRect(0,0,width,height);
      ctx.fillStyle = '#000';
      for (const x of [0,width-20]) for (const y of [0,height-20]) ctx.fillRect(x,y,20,20);
      const jpeg = i === 1;
      images.push(['imagen-'+(i+1)+(jpeg?'.jpg':'.png'),canvas.toDataURL(jpeg?'image/jpeg':'image/png',.97).split(',')[1]]);
    }
    return { pdfs, images };
  })()`);
  if (process.env.PDEDALO_PDF_SAMPLES) {
    await mkdir(process.env.PDEDALO_PDF_SAMPLES, { recursive: true });
    for (const [name, data] of [...samples.pdfs, ...samples.images]) {
      await writeFile(path.join(process.env.PDEDALO_PDF_SAMPLES, name), Buffer.from(data, 'base64'));
    }
  }
  const [a,b,c] = samples.pdfs;
  const [red,green,blue] = samples.images;
  async function checkLimit(view, bytes, extension, message) {
    const before = await rows(view);
    const extra = Array.from({ length: 21 - before.length }, (_, index) => [`límite-${index}${extension}`, bytes]);
    await changeFiles(view, extra);
    assert.equal((await rows(view)).length, 20);
    assert.match(await view("document.querySelector('#compose-errors').textContent"), message);
    await view(`(() => {
      while (document.querySelector('#compose-list').children.length > ${before.length}) {
        document.querySelector('#compose-list li:last-child [data-action=remove]').click();
      }
    })()`);
    assert.deepEqual(await rows(view), before);
  }
  async function popupImages() {
    const view = await openPopup();
    const tabs = await view('chrome.tabs.query({}).then(tabs => tabs.length)');
    await click(view, '#popup-images');
    await until(() => view("document.querySelector('#compose-limit').textContent.includes('20 imágenes') && !document.querySelector('#compose-files').disabled"), 'Imágenes en popup');
    assert.equal(await view("document.querySelector('#popup-images-view').hidden"), false);
    assert.equal(await view("document.querySelector('#conversion-view').hidden"), true);
    await goOffline(view);
    await changeFiles(view, [['invalida.png', 'AA==']]);
    assert.deepEqual(await rows(view), []);
    assert.match(await view("document.querySelector('#compose-errors').textContent"), /JPG o PNG/);
    await changeFiles(view,[red]);
    assert.equal(await view("document.querySelector('#compose-drop').classList.contains('is-compact')"),true);
    // Una segunda suelta sobre el texto de la franja conserva el primer archivo.
    await view(`(() => {
      const dataTransfer=new DataTransfer();
      for(const [name,data] of ${JSON.stringify([green, blue])}) dataTransfer.items.add(new File([Uint8Array.fromBase64(data)],name));
      const target=document.querySelector('#compose-drop .upload-more');
      target.dispatchEvent(new DragEvent('dragover',{dataTransfer,bubbles:true,cancelable:true}));
      if(!document.querySelector('#compose-drop').classList.contains('is-dragging')) throw new Error('Falta señal de suelta');
      target.dispatchEvent(new DragEvent('drop',{dataTransfer,bubbles:true,cancelable:true}));
    })()`);
    await until(()=>view("!document.querySelector('#compose-files').disabled"),'Segunda selección de imágenes');
    assert.deepEqual(await rows(view), [red[0],green[0],blue[0]]);
    // Enter sobre el control de orden es la alternativa al arrastre.
    await view("document.querySelector('#compose-list li:last-child [data-action=up]').focus()");
    await view.command('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
    await view.command('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    assert.deepEqual(await rows(view), [red[0],blue[0],green[0]]);
    await checkLimit(view, red[1], '.png', /20 imágenes/);
    for (const theme of ['light','dark']) {
      await view(`if(document.documentElement.dataset.theme !== '${theme}') document.querySelector('[data-theme-toggle]').click()`);
      const dimensions = await view(`(() => {
        const card=document.querySelector('.popup-card'), title=document.querySelector('.brand-name h1');
        const range=document.createRange(); range.selectNodeContents(title);
        const nested=[...document.querySelectorAll('.popup-card *')].filter(node => {
          const style=getComputedStyle(node);
          return node.getClientRects().length && ['auto','scroll'].includes(style.overflowY) && node.scrollHeight > node.clientHeight+1;
        });
        return [document.body.clientWidth,innerHeight > 0 && innerHeight <= 600,
          card.scrollWidth <= card.clientWidth,range.getClientRects().length,nested.length];
      })()`);
      assert.deepEqual(dimensions,[400,true,true,1,0],JSON.stringify(await view(`({height:innerHeight,card:document.querySelector('.popup-card').clientHeight,scroll:document.querySelector('.popup-card').scrollHeight,minimum:getComputedStyle(document.querySelector('.popup-card')).minHeight})`)));
      await view.capture(`popup-imagenes-${theme}`);
    }
    await view("document.querySelector('#compose-save').scrollIntoView({block:'center'})");
    assert.equal(await view(`(() => { const r=document.querySelector('#compose-save').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; })()`),true,'Acción de conversión completa y alcanzable');
    await click(view, '#compose-save');
    verifyImages(await output(view, 'imagenes-pdedalo.pdf', 'popup-imagenes', true), [[0,300/130],[2,1],[1,100/270]]);
    assert.equal(await view('chrome.tabs.query({}).then(tabs => tabs.length)'),tabs,'Convertir imágenes no abre pestañas');
    await click(view,'#popup-images-back');
    assert.equal(await view("document.querySelector('#popup-tools').hidden"),false);
    await click(view,'#popup-images');
    assert.equal((await rows(view)).length,3,'El menú conserva la selección');
    assert.equal(await view("getComputedStyle(document.querySelector('.popup-card')).overflowY === 'visible' && getComputedStyle(document.documentElement).overflowY === 'auto'"),true,'Solo el documento gestiona el desplazamiento');
    const transferred = await detached(view,'imagenes');
    assert.deepEqual(await rows(transferred.tab),[red[0],blue[0],green[0]]);
    await close(transferred.target);
    console.log('Imágenes en el popup sin conexión: límite de 20, orden por teclado, PDF reabierto, temas, 400 px y transferencia.');
  }
  await changeFiles(embeddedMerge, [a, ['dañado.pdf', 'AA=='], b]);
  await until(() => merge.view(`(() => {
    const frame = document.querySelector('#merge-editor');
    return frame.contentDocument.documentElement.scrollHeight <= frame.clientHeight + 1;
  })()`), 'Unir ajustado a la lista de archivos');
  assert.deepEqual(await rows(embeddedMerge), ['A.pdf', 'B.pdf']);
  assert.match(await embeddedMerge("document.querySelector('#compose-errors').textContent"), /dañado\.pdf/);
  assert.deepEqual(await embeddedMerge("[...document.querySelectorAll('#compose-list small')].map(row => row.textContent)"), ['1 página', '2 páginas']);
  await click(embeddedMerge, '#compose-swap');
  assert.deepEqual(await rows(embeddedMerge), ['B.pdf', 'A.pdf']);
  await changeFiles(embeddedMerge, [c]);
  await click(embeddedMerge, '#compose-list li:last-child [data-action=up]');
  await click(embeddedMerge, '#compose-list li:nth-child(2) [data-action=up]');
  await click(embeddedMerge, '#compose-list li:last-child [data-action=up]');
  assert.deepEqual(await rows(embeddedMerge), ['C.pdf', 'A.pdf', 'B.pdf']);
  await checkLimit(embeddedMerge, a[1], '.pdf', /20 PDF/);
  const merged = await detached(embeddedMerge, 'unir');
  assert.deepEqual(await rows(merged.tab), ['C.pdf', 'A.pdf', 'B.pdf']);
  assert.equal(await merged.tab("document.querySelectorAll('.tool-option').length"), 11);
  await click(merged.tab, '#compose-save');
  assert.deepEqual(await output(merged.tab, 'pdf-unido-pdedalo.pdf', 'unir-C-A-B'), ['C 1', 'C 2', 'C 3', 'A 1', 'B 1', 'B 2']);
  await close(merged.target);

  await click(merge.view, '#main-tools a[href="tool.html#imagenes"]');
  const embeddedImage = inFrame(merge.view, 'image-editor');
  await until(() => merge.view("document.querySelector('#image-editor')?.contentDocument?.querySelector('#compose-limit')?.textContent.includes('20 imágenes')"), 'Imágenes en la pestaña');
  await changeFiles(embeddedImage, [red]);
  await click(embeddedImage, '#compose-save');
  verifyImages(await output(merge.view, 'imagenes-pdedalo.pdf', 'una-imagen', true), [[0, 300/130]]);
  await changeFiles(embeddedImage, [green, blue]);
  await until(() => merge.view(`(() => {
    const frame = document.querySelector('#image-editor');
    return frame.contentDocument.documentElement.scrollHeight <= frame.clientHeight + 1;
  })()`), 'Imágenes ajustado a la lista');
  assert.equal(await embeddedImage("document.querySelectorAll('#compose-list img').length"), 3);
  await embeddedImage(`(() => {
    const dataTransfer = new DataTransfer();
    const cards = document.querySelectorAll('#compose-list li');
    cards[2].dispatchEvent(new DragEvent('dragstart',{dataTransfer,bubbles:true}));
    cards[0].dispatchEvent(new DragEvent('drop',{dataTransfer,bubbles:true,cancelable:true}));
  })()`);
  const images = await detached(embeddedImage, 'imagenes');
  assert.deepEqual(await rows(images.tab), [blue[0], red[0], green[0]]);
  await click(images.tab, '#compose-save');
  verifyImages(await output(images.tab, 'imagenes-pdedalo.pdf', 'imagenes', true), [[2,1],[0,300/130],[1,100/270]]);
  await click(images.tab, '[data-tool-docx]');
  await until(() => images.tab("location.pathname.endsWith('/tool.html') && document.querySelector('#main-tools')?.hidden === false"), 'menú desde Imágenes en la misma pestaña');
  await close(images.target);
  await close(merge.target);
  await popupImages();
  console.log('Unir e Imágenes a PDF sin conexión: límite de 20, orden transferido y copias reabiertas.');
}
