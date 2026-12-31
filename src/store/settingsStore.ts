/** The three settings, kept in the browser. */
import { create } from 'zustand';

export interface Settings {
  theme: 'light' | 'dark' | 'system';
  showGrid: boolean;
  /** Time between two steps while a run plays. */
  playbackMs: number;
}

/** index.html reads the same key before the first paint. */
const KEY = 'turingcanvas-settings';
const DEFAULTS: Settings = { theme: 'light', showGrid: false, playbackMs: 900 };

function stored(): Settings {
  let value: Partial<Record<keyof Settings, unknown>> = {};
  try {
    localStorage.removeItem('turingcanvas-preferences'); // from versions before 2027
    value = (JSON.parse(localStorage.getItem(KEY) ?? '{}') as typeof value | null) ?? {};
  } catch {
    // Storage is blocked or its text is damaged: use the defaults.
  }
  const { theme, showGrid, playbackMs } = value;
  return {
    theme: theme === 'dark' || theme === 'system' ? theme : DEFAULTS.theme,
    showGrid: showGrid === true,
    playbackMs: typeof playbackMs === 'number' && playbackMs > 0 ? playbackMs : DEFAULTS.playbackMs,
  };
}

export const useSettings = create<Settings>()(stored);

export function updateSettings(patch: Partial<Settings>): void {
  // Another tab may have changed the others.
  useSettings.setState({ ...stored(), ...patch });
  const settings = useSettings.getState();
  applyTheme(settings.theme);
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // They keep working until the page closes.
  }
}

const systemIsDark = matchMedia('(prefers-color-scheme: dark)');
systemIsDark.addEventListener('change', () => {
  applyTheme(useSettings.getState().theme);
});

export function applyTheme(theme: Settings['theme']): void {
  const dark = theme === 'dark' || (theme === 'system' && systemIsDark.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  // The title bar of the installed app.
  document
    .querySelector('meta[name=theme-color]')
    ?.setAttribute('content', dark ? '#131b21' : '#ffffff');
}
