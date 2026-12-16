(() => {
  if (globalThis.__themeScriptApplied) return;
  globalThis.__themeScriptApplied = true;

  const getStoredTheme = () => {
    try {
      const value = localStorage.getItem('theme');
      return value === 'dark' || value === 'light' ? value : null;
    } catch {
      return null;
    }
  };

  const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

  const resolveTheme = () => getStoredTheme() ?? (mediaQuery.matches ? 'dark' : 'light');

  const applyTheme = (root = document.documentElement) => {
    root.classList.toggle('dark', resolveTheme() === 'dark');
  };

  // Sync system theme changes only when the user has not explicitly picked a theme.
  mediaQuery.addEventListener('change', (event) => {
    if (getStoredTheme() !== null) return;
    document.documentElement.classList.toggle('dark', event.matches);
  });

  // Preserve theme across View Transitions by copying dark class to new document.
  document.addEventListener('astro:before-swap', (event) => {
    const isDark = document.documentElement.classList.contains('dark');
    event.newDocument.documentElement.classList.toggle('dark', isDark);
  });

  // Re-apply theme after View Transitions navigation (fallback).
  document.addEventListener('astro:after-swap', () => applyTheme());
})();
