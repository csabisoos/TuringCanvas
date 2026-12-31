import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

const loads: (() => Promise<unknown>)[] = [];

function screen<P>(load: () => Promise<ComponentType<P>>): LazyExoticComponent<ComponentType<P>> {
  loads.push(load);
  return lazy(async () => ({ default: await load() }));
}

export const EditorScreen = screen(
  async () => (await import('./editor/EditorScreen')).EditorScreen,
);
export const GrammarScreen = screen(
  async () => (await import('./grammar/GrammarScreen')).GrammarScreen,
);
export const RegexScreen = screen(async () => (await import('./regex/RegexScreen')).RegexScreen);
export const PumpingScreen = screen(
  async () => (await import('./pumping/PumpingScreen')).PumpingScreen,
);
export const HelpScreen = screen(async () => (await import('./help/HelpScreen')).HelpScreen);
export const SettingsScreen = screen(
  async () => (await import('./settings/SettingsScreen')).SettingsScreen,
);
export const Conversions = screen(
  async () => (await import('./conversions/Conversions')).Conversions,
);

/** So that every screen opens at once, also if a new version replaces the files meanwhile. */
export function loadAllScreens(): void {
  // Without a connection a screen that is opened says so itself.
  for (const load of loads) load().catch(() => undefined);
}
