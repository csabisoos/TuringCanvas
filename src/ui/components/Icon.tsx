import type { ReactElement } from 'react';

const PATHS = {
  select: 'M5 3l12 8-5.5 1.2L9 17z',
  state: 'M10 3a7 7 0 1 0 .01 0z',
  transition: 'M3 14C6 6 12 5 16 9M16 4.5V9h-4.5',
  note: 'M4 4h12v8l-4 4H4zM12 16v-4h4',
  trash: 'M4 6h12M8 6V4h4v2M6 6l.7 10h6.6L14 6',
  undo: 'M7 5L3.5 8.5 7 12M4 8.5h7a4 4 0 0 1 0 8H8',
  redo: 'M13 5l3.5 3.5L13 12M16 8.5H9a4 4 0 0 0 0 8h3',
  play: 'M6 4l10 6-10 6z',
  pause: 'M7 4v12M13 4v12',
  step: 'M5 4l8 6-8 6zM16 4v12',
  back: 'M15 4l-8 6 8 6zM4 4v12',
  first: 'M16 4l-6 6 6 6M10 4l-6 6 6 6',
  open: 'M3 6h5l2 2h7v8H3z',
  save: 'M10 3v9M6 8.5l4 4 4-4M4 16h12',
  more: 'M5 10h.01M10 10h.01M15 10h.01',
  fit: 'M4 8V4h4M12 4h4v4M16 12v4h-4M8 16H4v-4',
  close: 'M5 5l10 10M15 5L5 15',
  check: 'M4 10.5l4 4 8-9',
  plus: 'M10 4v12M4 10h12',
  minus: 'M4 10h12',
  alert: 'M10 3L2.5 16.5h15zM10 8v4M10 14.3h.01',
  list: 'M7 5h9M7 10h9M7 15h9M4 5h.01M4 10h.01M4 15h.01',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({
  name,
  className = '',
}: {
  name: IconName;
  className?: string;
}): ReactElement {
  return (
    <svg
      viewBox="0 0 20 20"
      aria-hidden="true"
      className={`size-5 flex-none fill-none stroke-current stroke-[1.75] ${className}`}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
