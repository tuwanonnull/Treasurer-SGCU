/* Isolated catalog: no authentication, database, or saved user preferences. */
(() => {
  const picker = document.getElementById('ds-theme');
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  const apply = () => {
    document.documentElement.dataset.theme = picker.value === 'system'
      ? (system.matches ? 'dark' : 'light') : picker.value;
  };
  picker.addEventListener('change', apply);
  system.addEventListener('change', apply);
  apply();
  for (const step of [1, 2, 3, 4, 5, 6, 8]) {
    const item = document.createElement('div');
    const label = document.createElement('code');
    label.textContent = `--space-${step}`;
    const bar = document.createElement('span');
    bar.style.width = `var(--space-${step})`;
    item.append(label, bar, `${step * 4}px`);
    document.getElementById('ds-spacing').append(item);
  }
  document.querySelectorAll('[data-demo]').forEach(button => {
    button.addEventListener('click', () => {
      document.getElementById('ds-feedback').textContent = button.dataset.demo;
    });
  });
})();
