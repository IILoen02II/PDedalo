import assert from 'node:assert/strict';

export async function checkBranding({ openPopup, openFrom, until, close, beta, id, send, connect }) {
  const run = await openPopup();
  const definition = await run('chrome.runtime.getManifest()');
  assert.equal(definition.name, beta ? 'PDedalo Beta' : 'PDedalo');
  assert.equal(await run('chrome.action.getTitle({})'), definition.name);
  assert.deepEqual(definition.icons, definition.action.default_icon);
  async function inspect() {
    for (const theme of ['light', 'dark']) {
      await run(`if (document.documentElement.dataset.theme !== '${theme}') document.querySelector('[data-theme-toggle]').click()`);
      await run('document.fonts.ready');
      const measurement = await run(`(() => {
        const title = document.querySelector('.brand-name h1');
        const range = document.createRange();
        range.selectNodeContents(title);
        const card = document.querySelector('.popup-card');
        const titleStyle = getComputedStyle(title);
        return {
          title: title.textContent, lines: range.getClientRects().length,
          titleWidth: range.getBoundingClientRect().width, availableWidth: title.clientWidth,
          titleRight: document.querySelector('.brand-name > span').getBoundingClientRect().right, pageScroll: document.scrollingElement.scrollWidth,
          cardWidth: card.clientWidth, cardScroll: card.scrollWidth,
          titleFont: titleStyle.fontFamily, titleWeight: titleStyle.fontWeight,
          actionFont: getComputedStyle(document.querySelector('[data-tool-docx]')).fontFamily,
          labelFont: getComputedStyle(document.querySelector('.brand-name > span')).fontFamily
        };
      })()`);
      console.log(JSON.stringify({ theme, ...measurement }));
      assert.equal(measurement.title, 'PDedalo');
      assert.equal(measurement.lines, 1);
      assert.ok(measurement.titleWidth <= measurement.availableWidth);
      // El titular completo, con «PDF», cabe en la ventana y nada se desplaza de lado.
      assert.ok(measurement.titleRight <= measurement.cardWidth);
      assert.ok(measurement.pageScroll <= measurement.cardWidth);
      assert.ok(measurement.cardScroll <= measurement.cardWidth);
      assert.match(measurement.titleFont, /Familjen Grotesk/);
      assert.match(measurement.actionFont, /Poppins/);
      assert.match(measurement.labelFont, /Familjen Grotesk/);
      assert.ok(Number(measurement.titleWeight) >= 600);
      assert.equal(await run("getComputedStyle(document.querySelector('[data-tool-docx]')).fontWeight"), '600');
      assert.equal(await run("getComputedStyle(document.querySelector('.popup-link')).fontWeight"), '600');
      assert.match(await run("getComputedStyle(document.querySelector('.popup-link')).fontFamily"), /Poppins/);
      await run.command('DOM.enable');
      await run.command('CSS.enable');
      const { root } = await run.command('DOM.getDocument');
      for (const [selector, family] of [
        ['.brand-name h1', 'Familjen Grotesk'],
        ['[data-tool-docx] > span:last-child', 'Poppins'],
        ['.brand-name > span', 'Familjen Grotesk']
      ]) {
        const { nodeId } = await run.command('DOM.querySelector', { nodeId: root.nodeId, selector });
        const { fonts } = await run.command('CSS.getPlatformFontsForNode', { nodeId });
        assert.ok(fonts.some(font => font.isCustomFont && font.familyName.startsWith(family) && font.glyphCount > 0),
          `${selector}: ${JSON.stringify(fonts)}`);
      }
      await run('document.activeElement.blur()');
      await run.capture(`cabecera-${theme}`);
    }
  }
  await run.command('Network.enable');
  await run.command('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
  await run.reload();
  await until(() => run("document.querySelector('[data-tool-docx]') && navigator.onLine === false"), 'popup sin conexión');
  await inspect();
  const tool = await openFrom(run, 'popup-open-home', 'tool.html');
  await until(() => tool.view("document.querySelector('[data-tool-docx]') !== null"), 'herramienta');
  assert.equal(await tool.view('document.title'), 'PDedalo');
  await tool.view("document.querySelector('[data-tool-docx]').click()");
  await until(() => tool.view("document.title === 'DOCX a PDF · PDedalo'"), 'título DOCX');
  await close(tool.target);

  const target = await send('Target.createTarget', { url: 'chrome://extensions/' });
  const manager = await connect(target);
  await until(() => manager(`Boolean(document.querySelector('extensions-manager')?.shadowRoot
    ?.querySelector('extensions-item-list')?.shadowRoot?.querySelector('#${id}'))`), 'ficha en chrome://extensions');
  const metadata = await manager(`(() => {
    const card = document.querySelector('extensions-manager').shadowRoot.querySelector('extensions-item-list').shadowRoot.querySelector('#${id}');
    const root = card.shadowRoot;
    return { name: root.querySelector('#name').textContent.trim(),
      description: root.querySelector('#description').textContent.trim(),
      images: [...root.querySelectorAll('img')].map(img => ({complete: img.complete, width: img.naturalWidth, local: img.src.startsWith('data:')})) };
  })()`);
  console.log(JSON.stringify({ extensionsPage: metadata }));
  assert.equal(metadata.name, beta ? 'PDedalo Beta' : 'PDedalo');
  assert.match(metadata.description, /Convierte DOCX e imágenes a PDF/);
  assert.ok(metadata.images.some(img => img.complete && img.width > 0));
  await manager.capture('ficha-extension');
  await close(target);
}
