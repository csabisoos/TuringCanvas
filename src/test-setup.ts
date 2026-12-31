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

// jsdom cannot open dialogs. The real focus behaviour is tested in the browser.
HTMLDialogElement.prototype.showModal = function (): void {
  this.open = true;
};
HTMLDialogElement.prototype.close = function (): void {
  if (!this.open) return;
  this.open = false;
  this.dispatchEvent(new Event('close'));
};
