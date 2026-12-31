import type { KeyboardEvent, ReactElement } from 'react';

interface Props {
  label: string;
  tabs: { id: string; label: string }[];
  selected: string;
  onSelect: (id: string) => void;
}

export function Tabs({ label, tabs, selected, onSelect }: Props): ReactElement {
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const now = tabs.findIndex((tab) => tab.id === selected);
    const last = tabs.length - 1;
    const next = new Map([
      ['ArrowRight', now === last ? 0 : now + 1],
      ['ArrowLeft', now <= 0 ? last : now - 1],
      ['Home', 0],
      ['End', last],
    ]).get(event.key);
    if (next === undefined) return;
    event.preventDefault();
    onSelect(tabs[next].id);
    event.currentTarget.querySelectorAll<HTMLElement>('[role=tab]')[next].focus();
  };

  return (
    <div
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      className="flex gap-1 overflow-x-auto border-b border-line px-10 max-[700px]:px-4"
    >
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={tab.id === selected}
          tabIndex={tab.id === selected ? 0 : -1}
          onClick={() => {
            onSelect(tab.id);
          }}
          className="h-13 cursor-pointer border-b-3 border-transparent px-3.5 font-ui hover:bg-wash focus-visible:-outline-offset-3 aria-selected:border-spot aria-selected:font-bold"
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
