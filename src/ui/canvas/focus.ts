/** Moves the focus to a state, transition or note once it is drawn. */
export function focusItem(id: string): void {
  requestAnimationFrame(() => {
    document.querySelector<HTMLElement>(`[data-item-id="${CSS.escape(id)}"]`)?.focus();
  });
}

/** States first, then transitions and notes, as Tab reaches them. */
export const allItems = (): HTMLElement[] => [
  ...document.querySelectorAll<HTMLElement>('[data-item-id]'),
];
