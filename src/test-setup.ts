import '@testing-library/jest-dom/vitest';

// jsdom has no media queries: nothing matches, nothing changes.
window.matchMedia = (media): MediaQueryList =>
  Object.assign(new EventTarget(), {
    media,
    matches: false,
    onchange: null,
    addListener: (): void => undefined,
    removeListener: (): void => undefined,
  });
