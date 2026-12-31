import type * as settingsStore from '../settingsStore';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const KEY = 'turingcanvas-settings';
const DEFAULTS = { theme: 'light', showGrid: false, playbackMs: 900 };

/** The app after a reload. */
async function reload(): Promise<typeof settingsStore> {
  vi.resetModules();
  return import('../settingsStore');
}

beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
  delete document.documentElement.dataset.theme;
});

describe('settings', () => {
  it('start with the light theme, no grid and 900 ms', async () => {
    expect((await reload()).useSettings.getState()).toEqual(DEFAULTS);
  });

  it('are still there after a reload', async () => {
    (await reload()).updateSettings({ theme: 'dark', playbackMs: 300 });
    expect((await reload()).useSettings.getState()).toEqual({
      theme: 'dark',
      showGrid: false,
      playbackMs: 300,
    });
  });

  it.each([
    ['not JSON', '{'],
    ['not an object', 'null'],
    ['unknown values', '{"theme":"pink","showGrid":"yes","playbackMs":-5}'],
    ['values of the wrong type', '{"theme":1,"showGrid":1,"playbackMs":"900"}'],
  ])('fall back to the defaults for stored text with %s', async (_, stored) => {
    localStorage.setItem(KEY, stored);
    expect((await reload()).useSettings.getState()).toEqual(DEFAULTS);
  });

  it('keep the valid values next to an unknown one', async () => {
    localStorage.setItem(KEY, '{"theme":"dark","playbackMs":0,"telemetry":true}');
    expect((await reload()).useSettings.getState()).toEqual({ ...DEFAULTS, theme: 'dark' });
  });

  it('remove what the old app stored', async () => {
    localStorage.setItem('turingcanvas-preferences', '{"state":{}}');
    await reload();
    expect(localStorage.getItem('turingcanvas-preferences')).toBeNull();
  });

  it('work when the browser refuses to store', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('refused', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('refused', 'QuotaExceededError');
    });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new DOMException('refused', 'SecurityError');
    });
    const { updateSettings, useSettings } = await reload();
    updateSettings({ showGrid: true });
    expect(useSettings.getState().showGrid).toBe(true);
  });
});

describe('the theme', () => {
  function system(dark: boolean): { change(dark: boolean): void } {
    const listeners = new Set<() => void>();
    const query = {
      matches: dark,
      addEventListener: (_: string, listener: () => void): Set<() => void> =>
        listeners.add(listener),
    };
    vi.stubGlobal('matchMedia', () => query);
    return {
      change(next): void {
        query.matches = next;
        listeners.forEach((listener) => {
          listener();
        });
      },
    };
  }

  it('is applied when it changes', async () => {
    system(false);
    const { updateSettings } = await reload();
    updateSettings({ theme: 'dark' });
    expect(document.documentElement.dataset.theme).toBe('dark');
    updateSettings({ theme: 'light' });
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('follows the system only while it is set to "system"', async () => {
    const os = system(true);
    const { updateSettings } = await reload();
    updateSettings({ theme: 'system' });
    expect(document.documentElement.dataset.theme).toBe('dark');
    os.change(false);
    expect(document.documentElement.dataset.theme).toBe('light');
    updateSettings({ theme: 'light' });
    os.change(true);
    expect(document.documentElement.dataset.theme).toBe('light');
  });
});
