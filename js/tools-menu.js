const icons = [
  'M6 3h8l4 4v14H6z M14 3v5h4 M9 12h6m-6 4h6',
  'M7 2h13v15H7z M4 7H2v15h13v-2 M10 7h7m-7 4h7',
  'M5 3h11v8M5 3v18h11v-5 M9 13h12m-4-4 4 4-4 4',
  'M6 3h12v18H6z M10 10l2-2v8m-2 0h4',
  'M4 3h8v12H4z M15 8h5v13H9v-3 M14 8h6',
  'M3 4h18v16H3z M3 17l5-5 4 4 3-3 6 5 M15 8h1'
];
const tools = [
  ['DOCX a PDF', 'tool.html#single-title'],
  ['Organizar páginas', 'tool.html#organizar'],
  ['Extraer páginas', 'tool.html#extraer'],
  ['Numerar páginas', 'tool.html#numerar'],
  ['Unir PDF', 'tool.html#unir'],
  ['Imágenes a PDF', 'tool.html#imagenes']
];

for (const menu of document.querySelectorAll('[data-tools-menu]')) {
  const inEditor = location.pathname.endsWith('/organizar.html');
  const inPopup = menu.id === 'popup-tools';
  const prefix = location.pathname.endsWith('/batch/batch.html') ? '../' : '';
  const grid = document.createElement('div');
  grid.className = 'tools-grid';
  for (const [index, [name, href]] of tools.entries()) {
    const popupLocal = inPopup && [0, 5].includes(index);
    const item = document.createElement(href && !popupLocal ? 'a' : 'button');
    item.className = 'button tool-option';
    if (index === 0) item.dataset.toolDocx = '';
    if (popupLocal) {
      item.type = 'button';
      if (index === 5) item.id = 'popup-images';
    } else if (href) {
      const editorMode = inEditor && index >= 1 && index <= 3;
      item.href = editorMode ? ['#organizar', '#extraer', '#numerar'][index - 1]
        : inPopup && index <= 2 ? ['tool.html#single-title', 'organizar.html', 'organizar.html#extraer'][index]
          : prefix + href;
      if (inPopup && index >= 1) {
        item.id = ['popup-organize', 'popup-extract', 'popup-number', 'popup-merge', 'popup-images'][index - 1];
      }
      if (inPopup) {
        item.target = '_blank';
        item.rel = 'noopener';
      }
    } else {
      item.type = 'button';
      item.disabled = true;
    }
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('viewBox', '0 0 24 24');
    icon.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(icon.namespaceURI, 'path');
    path.setAttribute('d', icons[index]);
    icon.append(path);
    const label = document.createElement('span');
    label.textContent = name;
    if (!href) {
      const badge = document.createElement('small');
      badge.textContent = 'Próximamente';
      label.append(badge);
    }
    item.append(icon, label);
    item.dataset.toolRoute = ['single-title', 'organizar', 'extraer', 'numerar', 'unir', 'imagenes'][index];
    grid.append(item);
  }
  menu.querySelector('h2').after(grid);
  function highlight() {
    const hash = location.hash.slice(1);
    const active = location.pathname.endsWith('/batch/batch.html') ? 'single-title'
      : inEditor ? (['organizar', 'extraer', 'numerar'].includes(hash) ? hash : 'organizar')
        : location.pathname.endsWith('/componer.html') ? new URLSearchParams(location.search).get('modo')
          : hash.startsWith('document=') ? 'single-title' : hash;
    for (const item of grid.children) {
      if (!inPopup && item.dataset.toolRoute === active) item.setAttribute('aria-current', 'page');
      else item.removeAttribute('aria-current');
    }
  }
  highlight();
  window.addEventListener('hashchange', highlight);
}
