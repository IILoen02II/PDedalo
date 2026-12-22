import { formatBytes } from './texts.js';

// Nombre del archivo en una línea; tamaño y páginas en la siguiente.
export function fileLine(node, file, count) {
  const name = document.createElement('strong'), detail = document.createElement('span');
  name.textContent = file.name;
  detail.textContent = `${formatBytes(file.size)}, ${count} ${count === 1 ? 'página' : 'páginas'}`;
  node.replaceChildren(name, ' ', detail);
}
