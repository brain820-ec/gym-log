'use strict';
// Runs before the page is drawn, so the chosen theme never flashes the wrong colours.
function applyTheme(t) {
  const root = document.documentElement;
  if (t === 'light' || t === 'dark') root.dataset.theme = t; else delete root.dataset.theme;
  const dark = t === 'dark' || (t !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name=theme-color]').content = dark ? '#000000' : '#ffffff';
}
function savedTheme() { try { return JSON.parse(localStorage.getItem('gymlog3')).theme || 'dark'; } catch { return 'dark'; } }
applyTheme(savedTheme());
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyTheme(savedTheme()));
