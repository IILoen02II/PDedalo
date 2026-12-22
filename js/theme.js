const storage = globalThis.chrome?.storage?.local;
const system = matchMedia('(prefers-color-scheme: dark)');
const button = document.querySelector('[data-theme-toggle]');
let preference;

function apply() {
  const theme = preference ?? (system.matches ? 'dark' : 'light');
  document.documentElement.dataset.theme = theme;
  if (button) {
    const label = theme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro';
    button.setAttribute('aria-label', label);
    button.title = label;
    const visible = button.querySelector('[data-theme-label]');
    if (visible) visible.textContent = theme === 'dark' ? 'Tema claro' : 'Tema oscuro';
  }
}
function set(value) {
  preference = value === 'light' || value === 'dark' ? value : undefined;
  apply();
}
system.addEventListener('change', apply);
apply();
if (storage) {
  storage.get('theme').then(result => set(result.theme)).catch(() => {});
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.theme) set(changes.theme.newValue);
  });
} else {
  set(localStorage.getItem('pdedalo-theme'));
  window.addEventListener('storage', event => {
    if (event.key === 'pdedalo-theme') set(event.newValue);
  });
}
button?.addEventListener('click', () => {
  set(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
  if (storage) void storage.set({ theme: preference }).catch(() => {});
  else localStorage.setItem('pdedalo-theme', preference);
});
