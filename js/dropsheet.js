// Hojas para elegir archivos. El campo nativo cubre la hoja: clic, teclado y soltar archivos funcionan sin más código.
const hasFiles = event => event.dataTransfer?.types.includes('Files');
const sheetOf = event => event.target.closest?.('.dropsheet');
const clear = () => { for (const sheet of document.querySelectorAll('.dropsheet.is-dragging')) sheet.classList.remove('is-dragging'); };

window.addEventListener('dragover', event => {
  if (!hasFiles(event)) return;
  const sheet = sheetOf(event);
  clear();
  if (sheet && !sheet.querySelector('input:disabled')) sheet.classList.add('is-dragging');
  // Fuera de un campo de archivos, Chrome abriría el documento y se perdería el trabajo.
  else if (event.target.type !== 'file') {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'none';
  }
});
window.addEventListener('dragleave', event => { if (!event.relatedTarget) clear(); });
window.addEventListener('drop', event => {
  if (!hasFiles(event)) return;
  clear();
  if (event.target.type !== 'file') event.preventDefault();
});
for (const button of document.querySelectorAll('[data-pick]')) {
  button.addEventListener('click', () => document.getElementById(button.dataset.pick).click());
}
