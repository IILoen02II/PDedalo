// Chrome muestra su confirmación nativa al cerrar o abandonar una vista con trabajo.
// Cambiar solo el fragmento de la URL conserva la vista y no dispara beforeunload.
export function protectWork(hasWork) {
  window.addEventListener('beforeunload', event => {
    // Una pestaña recién abierta no puede mostrar el aviso hasta una interacción real.
    if (!hasWork() || !navigator.userActivation.hasBeenActive) return;
    event.preventDefault();
    event.returnValue = '';
  });
}
