// Se imprime el marco del documento; la interfaz de la herramienta queda fuera.
export function configurePrint(pages, sizes, styleRoot) {
  styleRoot.querySelector('#print-sizes')?.remove();
  const style = document.createElement('style');
  style.id = 'print-sizes';
  const rules = sizes.map(({ width, height }, i) => {
    const name = `sheet${i}`;
    pages[i].style.page = name;
    return `@page ${name} { size: ${width * 25.4 / 96}mm ${height * 25.4 / 96}mm; margin: 0; }`;
  });
  style.textContent = rules.join('\n');
  styleRoot.append(style);
}
export function printDocument() {
  return new Promise(resolve => {
    // Chrome envía afterprint también al cancelar. No afirmamos que se guardó.
    window.addEventListener('afterprint', resolve, { once: true });
    window.focus();
    window.print();
  });
}
