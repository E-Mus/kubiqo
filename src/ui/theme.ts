/**
 * Erscheinungsbild der Oberfläche. Gilt fürs ganze Gerät, nicht je Projekt,
 * und liegt deshalb unter einem eigenen localStorage-Schlüssel.
 * Die Farben selbst stehen als Tokens in styles.css (:root und :root[data-theme="leinen"]).
 */
export type ThemeChoice = 'abendlicht' | 'leinen' | 'system';
export type Theme = Exclude<ThemeChoice, 'system'>;

export const THEME_STORAGE_KEY = 'kubiqo.theme.v1';

export const THEME_OPTIONS: { id: ThemeChoice; label: string; description: string; swatches: string[] }[] = [
  { id: 'abendlicht', label: 'Abendlicht', description: 'Dunkel und warm, Holz als Akzent', swatches: ['#15120f', '#25201b', '#d4a373', '#e8c79a'] },
  { id: 'leinen', label: 'Leinen', description: 'Hell und sandig, Salbei als Akzent', swatches: ['#ece7df', '#f7f4ef', '#5a7761', '#8a5f38'] },
  { id: 'system', label: 'Automatisch', description: 'Folgt dem hellen oder dunklen Modus des Geräts', swatches: ['#15120f', '#d4a373', '#ece7df', '#5a7761'] },
];

const listeners = new Set<(theme: Theme) => void>();
const darkQuery = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;

export function themeChoice(): ThemeChoice {
  try {
    const v = localStorage.getItem(THEME_STORAGE_KEY);
    if (v === 'abendlicht' || v === 'leinen' || v === 'system') return v;
  } catch { /* Speicher gesperrt: Standard verwenden */ }
  return 'abendlicht';
}

export function resolveTheme(choice = themeChoice()): Theme {
  if (choice !== 'system') return choice;
  return darkQuery && !darkQuery.matches ? 'leinen' : 'abendlicht';
}

export function currentTheme(): Theme {
  return document.documentElement.dataset.theme === 'leinen' ? 'leinen' : 'abendlicht';
}

function apply() {
  const theme = resolveTheme();
  const root = document.documentElement;
  if (theme === 'abendlicht') delete root.dataset.theme;
  else root.dataset.theme = theme;
  listeners.forEach((fn) => fn(theme));
}

export function setThemeChoice(choice: ThemeChoice) {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, choice);
  } catch (e) {
    console.warn('LocalStorage nicht verfügbar', e);
  }
  apply();
}

export function onThemeChange(fn: (theme: Theme) => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Einmal beim Start aufrufen, bevor die Oberfläche gebaut wird */
export function initTheme() {
  apply();
  darkQuery?.addEventListener('change', () => { if (themeChoice() === 'system') apply(); });
}
