import { TOOLS } from './tools-list.js';

const inEditor = location.pathname.endsWith('/organizar.html');
const inBatch = location.pathname.endsWith('/batch/batch.html');
const prefix = inBatch ? '../' : '';

function toolIcon(name) {
  const icon = document.createElement('span');
  icon.className = 'icon';
  icon.style.setProperty('--icon', `var(--icon-${name})`);
  icon.setAttribute('aria-hidden', 'true');
  return icon;
}

function toolLabel(item, visible, full) {
  const label = document.createElement('span');
  label.textContent = visible;
  item.append(label);
  // El nombre completo se conserva para lectores de pantalla y como ayuda al pasar el cursor.
  if (visible !== full) {
    item.setAttribute('aria-label', full);
    item.title = full;
  }
}

function activeRoute() {
  const hash = location.hash.slice(1);
  if (inBatch) return 'single-title';
  if (inEditor) return ['organizar', 'extraer', 'numerar'].includes(hash) ? hash : 'organizar';
  if (location.pathname.endsWith('/componer.html')) return new URLSearchParams(location.search).get('modo');
  return hash.startsWith('document=') ? 'single-title' : hash;
}

for (const menu of document.querySelectorAll('[data-tools-menu]')) {
  const inPopup = menu.id === 'popup-tools';
  const grid = document.createElement('div');
  grid.className = 'tools-grid';
  for (const tool of TOOLS) {
    const popupLocal = inPopup && tool.popupLocal;
    const item = document.createElement(popupLocal ? 'button' : 'a');
    item.className = 'tool-option';
    if (tool.route === 'single-title') item.dataset.toolDocx = '';
    if (popupLocal) {
      item.type = 'button';
      if (tool.popupId) item.id = tool.popupId;
    } else {
      item.href = inEditor && tool.editorHref ? tool.editorHref
        : inPopup && tool.popupHref ? tool.popupHref
          : prefix + 'tool.html#' + tool.route;
      if (inPopup && tool.popupId) item.id = tool.popupId;
      if (inPopup) {
        item.target = '_blank';
        item.rel = 'noopener';
      }
    }
    if (inPopup) item.append(toolIcon(tool.icon));
    toolLabel(item, inPopup ? tool.popupName ?? tool.name : tool.short, tool.name);
    item.dataset.toolRoute = tool.route;
    grid.append(item);
  }
  menu.querySelector('h2').after(grid);
  function highlight() {
    const active = activeRoute();
    for (const item of grid.children) {
      if (!inPopup && item.dataset.toolRoute === active) {
        item.setAttribute('aria-current', 'page');
        // En pantallas chicas la barra se desliza: la herramienta activa queda a la vista.
        if (grid.scrollWidth > grid.clientWidth) grid.scrollLeft = item.offsetLeft - (grid.clientWidth - item.offsetWidth) / 2;
      } else item.removeAttribute('aria-current');
    }
  }
  highlight();
  window.addEventListener('hashchange', highlight);
}

// Portada: las mismas herramientas como hojas sobre la mesa.
for (const list of document.querySelectorAll('[data-tool-sheets]')) {
  for (const tool of TOOLS) {
    const row = document.createElement('li'), link = document.createElement('a');
    link.className = 'tool-sheet';
    link.href = 'tool.html#' + tool.route;
    if (tool.route === 'single-title') link.dataset.toolDocx = '';
    link.append(toolIcon(tool.icon));
    toolLabel(link, tool.name, tool.name);
    row.append(link);
    list.append(row);
  }
}
