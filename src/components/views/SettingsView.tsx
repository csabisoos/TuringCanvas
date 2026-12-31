import type { ReactElement } from 'react';
import { updateSettings, useSettings, type Settings } from '../../store/settingsStore';

const SPEEDS = [
  [1600, 'Slow'],
  [900, 'Normal'],
  [400, 'Fast'],
] as const;

const select = 'mt-1 block h-10 w-full rounded border border-edge bg-paper px-3';

export function SettingsView(): ReactElement {
  const { theme, showGrid, playbackMs } = useSettings();

  return (
    <div className="flex-1 bg-paper p-7 font-ui text-ink">
      <h1 className="mb-6 font-math text-[38px] leading-tight font-medium">Settings</h1>
      <div className="flex max-w-sm flex-col gap-6">
        <label>
          Theme
          <select
            className={select}
            value={theme}
            onChange={(event) => {
              updateSettings({ theme: event.target.value as Settings['theme'] });
            }}
          >
            <option value="light">Light</option>
            <option value="dark">Dark</option>
            <option value="system">Same as the system</option>
          </select>
        </label>
        <label className="flex min-h-10 items-center gap-3">
          <input
            type="checkbox"
            className="size-5 accent-spot"
            checked={showGrid}
            onChange={(event) => {
              updateSettings({ showGrid: event.target.checked });
            }}
          />
          Show a grid behind the drawing
        </label>
        <label>
          Playback speed
          <select
            className={select}
            value={playbackMs}
            onChange={(event) => {
              updateSettings({ playbackMs: Number(event.target.value) });
            }}
          >
            {SPEEDS.map(([ms, label]) => (
              <option key={ms} value={ms}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );
}
