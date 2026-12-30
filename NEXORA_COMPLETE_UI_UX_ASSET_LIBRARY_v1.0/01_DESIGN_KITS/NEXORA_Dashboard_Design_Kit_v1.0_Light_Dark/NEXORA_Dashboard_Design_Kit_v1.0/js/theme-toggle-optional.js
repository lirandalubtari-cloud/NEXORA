// Optional theme toggle helper. Integrate only if the project has no existing theme manager.
(function () {
  const KEY = 'nexora-theme';
  const root = document.documentElement;
  function apply(theme) {
    root.dataset.theme = theme;
    try { localStorage.setItem(KEY, theme); } catch (_) {}
  }
  let saved = 'light';
  try { saved = localStorage.getItem(KEY) || 'light'; } catch (_) {}
  apply(saved === 'dark' ? 'dark' : 'light');
  window.NexoraTheme = {
    get: () => root.dataset.theme || 'light',
    set: (theme) => apply(theme === 'dark' ? 'dark' : 'light'),
    toggle: () => apply((root.dataset.theme || 'light') === 'dark' ? 'light' : 'dark')
  };
})();
