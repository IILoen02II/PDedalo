import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

export async function checkNavigation({ openPopup, openFrom, until, close }) {
  let popup = await openPopup();
  const main = await openFrom(popup, 'popup-open-home', 'tool.html');
  const view = main.view;
  await until(() => view("document.querySelectorAll('#main-tools a[data-tool-route]').length === 11"), 'menú completo preparado');
  const initial = await view('(async () => ({ id: (await chrome.tabs.getCurrent()).id, count: (await chrome.tabs.query({})).length }))()');
  await view.command('Emulation.setDeviceMetricsOverride', { width: 850, height: 460, deviceScaleFactor: 1, mobile: false });
  async function singleScroller(id) {
    await until(() => view(`(() => {
      const frame = document.getElementById('${id}');
      const content = frame?.contentDocument;
      return frame.clientHeight > 0 && content &&
        content.documentElement.scrollHeight <= frame.clientHeight + 1 &&
        (frame.id === 'merge-editor' || frame.id === 'image-editor' || document.scrollingElement.scrollHeight > innerHeight);
    })()`), 'desplazamiento principal único: ' + id);
  }
  async function choose(route) {
    await view(`document.querySelector('#main-tools a[data-tool-route="${route}"]').click()`);
    await until(() => view(`location.hash === '#${route}' &&
      document.querySelector('#main-tools [aria-current="page"]')?.dataset.toolRoute === '${route}'`), route);
    const state = await view(`(async () => ({
      id: (await chrome.tabs.getCurrent()).id, count: (await chrome.tabs.query({})).length,
      menuVisible: document.querySelector('#main-tools').offsetHeight > 0,
      links: [...document.querySelectorAll('#main-tools a')].every(link => !link.target),
      back: [...document.querySelectorAll('a,button')].some(node => /Volver al menú/.test(node.textContent))
    }))()`);
    assert.equal(state.id, initial.id);
    assert.equal(state.count, initial.count);
    assert.equal(state.menuVisible, true);
    assert.equal(state.links, true);
    assert.equal(state.back, false);
  }
  const editor = expression => view(`(() => {
    const window = globalThis.document.querySelector('#number-editor').contentWindow;
    const document = window.document;
    return (${expression});
  })()`);
  await choose('single-title');
  assert.equal(await view("document.querySelector('#docx-view').hidden"), false);
  assert.equal(await view("document.querySelector('#preview-panel').hidden"), true);
  await choose('organizar');
  await until(() => editor("document.querySelector('#pdf-file')?.disabled === false"), 'editor preparado');
  const bytes = (await readFile(new URL('../tests/fixtures/paginas-sintetico.pdf', import.meta.url))).toString('base64');
  await editor(`(() => {
    window.navigationSentinel = 'PDF conservado';
    const data = new DataTransfer();
    data.items.add(new File([Uint8Array.fromBase64('${bytes}')], 'navegacion-sintetico.pdf'));
    const input = document.querySelector('#pdf-file');
    input.files = data.files;
    input.dispatchEvent(new Event('change'));
  })()`);
  await until(() => editor("document.querySelectorAll('#pdf-pages li').length === 7"), 'siete páginas');
  await singleScroller('number-editor');
  await editor(`(() => {
    for (const [action, page] of [['up', 2], ['rotate', 1], ['remove', 3]]) {
      document.querySelector('[data-page="' + page + '"] .page-select').click();
      document.querySelector('#page-commands [data-action="' + action + '"]').click();
    }
  })()`);
  const originals = () => editor("[...document.querySelectorAll('#pdf-pages strong')].map(node => node.textContent)");
  const expected = await originals();
  assert.equal(expected.length, 6);
  assert.ok(expected[0].endsWith('original 2'));
  await choose('extraer');
  await until(() => editor("document.querySelector('#editor-title').textContent === 'Extraer páginas'"), 'Extraer sin recargar');
  await editor(`(() => {
    const range = document.querySelector('#page-range');
    range.value = '2–3'; range.dispatchEvent(new Event('input'));
  })()`);
  assert.equal(await editor("document.querySelectorAll('#pdf-pages :checked').length"), 2);
  await singleScroller('number-editor');
  await choose('numerar');
  await until(() => editor("document.querySelector('#editor-title').textContent === 'Numerar páginas'"), 'Numerar sin recargar');
  await editor(`(() => {
    for (const [id,value] of [['number-start','5'],['number-position','right']]) {
      const input = document.getElementById(id); input.value=value; input.dispatchEvent(new Event('input'));
    }
  })()`);
  await singleScroller('number-editor');
  await choose('unir');
  await until(() => view("document.querySelector('#merge-editor')?.contentDocument?.querySelector('#compose-title')?.textContent === 'Unir PDF'"), 'Unir');
  await singleScroller('merge-editor');
  await choose('imagenes');
  await until(() => view("document.querySelector('#image-editor')?.contentDocument?.querySelector('#compose-title')?.textContent === 'Imágenes a PDF'"), 'Imágenes');
  await singleScroller('image-editor');
  await choose('organizar');
  await until(() => editor("document.querySelector('#editor-title').textContent === 'Organizar páginas'"), 'volver a Organizar');
  assert.deepEqual(await originals(), expected);
  assert.equal(await editor("window.navigationSentinel"), 'PDF conservado');
  assert.match(await editor("document.querySelector('#pdf-info').textContent"), /navegacion-sintetico\.pdf/);
  assert.equal(await editor("document.querySelectorAll('#pdf-pages strong')[1].title"), 'Giro: 90°');
  await choose('extraer');
  await until(() => editor("!document.querySelector('#extract-options').hidden"), 'selección conservada');
  assert.equal(await editor("document.querySelector('#page-range').value"), '2–3');
  await choose('numerar');
  assert.equal(await editor("document.querySelector('#number-start').value"), '5');
  assert.equal(await editor("document.querySelector('#number-position').value"), 'right');
  await view('history.back()');
  await until(() => view("location.hash === '#extraer' && document.querySelector('[aria-current=page]')?.dataset.toolRoute === 'extraer'"), 'Atrás conserva la herramienta activa');
  await until(() => editor("document.querySelector('#editor-title').textContent === 'Extraer páginas'"), 'Atrás conserva el editor');
  assert.deepEqual(await originals(), expected);
  await view('history.forward()');
  await until(() => view("location.hash === '#numerar'"), 'Adelante');
  await choose('single-title');
  for (const route of ['organizar', 'extraer', 'numerar']) {
    assert.equal(await view(`document.querySelector('#main-tools a[data-tool-route="${route}"]').target`), '');
  }
  await close(main.target);
  popup = await openPopup();
  await popup("document.querySelector('[data-tool-docx]').click(); document.querySelector('#popup-back').click()");
  assert.equal(await popup("document.querySelector('#popup-tools').hidden"), false);
  for (const name of ['popup-organize', 'popup-extract', 'popup-number', 'popup-merge']) {
    assert.equal(await popup(`document.getElementById('${name}').target`), '_blank');
  }
  assert.equal(await popup("document.getElementById('popup-images').tagName"), 'BUTTON');
  console.log('Navegación: once herramientas en una sola pestaña, editores sin barra vertical propia y estado conservado.');
}
