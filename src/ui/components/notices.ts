import { create } from 'zustand';

export interface Notice {
  kind: 'info' | 'error' | 'success';
  title: string;
  text?: string;
  action?: { label: string; onSelect(): void };
}

type Shown = Notice & { id: number };
let lastId = 0;

export const useNotices = create<Shown[]>()(() => []);

/** Shows a notice below the header. */
export function notify(notice: Notice): void {
  useNotices.setState((all) => [...all, { ...notice, id: ++lastId }], true);
}

export function dismiss(id: number): void {
  useNotices.setState((all) => all.filter((notice) => notice.id !== id), true);
}

export function clearNotices(): void {
  useNotices.setState([], true);
}
