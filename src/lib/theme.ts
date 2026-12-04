export type ThemePref = 'system' | 'light' | 'dark';

const KEY = 'theme';
const darkQuery = () => window.matchMedia('(prefers-color-scheme: dark)');

/** Preferencia guardada en este dispositivo; sin preferencia se sigue al sistema. */
export function themePref(): ThemePref {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}

function apply(pref: ThemePref) {
  const dark = pref === 'dark' || (pref === 'system' && darkQuery().matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#000000' : '#0B4FA8');
}

export function setThemePref(pref: ThemePref) {
  try {
    if (pref === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, pref);
  } catch { /* modo privado */ }
  apply(pref);
}

/** Con "Sistema", sigue el cambio claro/oscuro del iPhone en vivo. index.html aplica el tema inicial. */
export function watchSystemTheme() {
  darkQuery().addEventListener('change', () => {
    if (themePref() === 'system') apply('system');
  });
}
