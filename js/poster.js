// Titular en dos voces: la última palabra va en cursiva.
export function setPoster(node, text) {
  const cut = text.lastIndexOf(' ') + 1;
  const accent = document.createElement('em');
  accent.textContent = text.slice(cut);
  node.replaceChildren(text.slice(0, cut), accent);
}
