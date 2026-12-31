import { useEffect, useRef, useState, type KeyboardEvent, type ReactElement } from 'react';
import { Button } from './Button';

export interface MenuItem {
  label: string;
  hint?: string;
  /** Why the item cannot be used now. */
  disabled?: string;
  shortcut?: string;
  onSelect(): void;
}

export function Menu({
  label,
  items,
  className = '',
}: {
  label: string;
  items: MenuItem[];
  /** Of the list, to open it at another side. */
  className?: string;
}): ReactElement {
  /** The item that gets the focus when the menu opens; null while it is closed. */
  const [start, setStart] = useState<number | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const isOpen = start !== null;

  const buttons = (): HTMLElement[] => [
    ...(root.current?.querySelectorAll<HTMLElement>('[role=menuitem]') ?? []),
  ];
  const close = (): void => {
    setStart(null);
    root.current?.querySelector('button')?.focus();
  };

  useEffect(() => {
    if (start === null) return;
    buttons()[start]?.focus();
    const onPointerDown = (event: PointerEvent): void => {
      if (!root.current?.contains(event.target as Node)) setStart(null);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return (): void => {
      document.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [start]);

  const onKeyDown = (event: KeyboardEvent): void => {
    const last = items.length - 1;
    if (!isOpen) {
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      event.preventDefault();
      setStart(event.key === 'ArrowDown' ? 0 : last);
      return;
    }
    if (event.key === 'Tab') {
      setStart(null);
      return;
    }
    const all = buttons();
    const now = all.findIndex((item) => item === document.activeElement);
    const next = new Map([
      ['ArrowDown', now === last ? 0 : now + 1],
      ['ArrowUp', now <= 0 ? last : now - 1],
      ['Home', 0],
      ['End', last],
    ]).get(event.key);
    if (next !== undefined) all[next].focus();
    else if (event.key === 'Escape') close();
    else return;
    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <div ref={root} className="relative" onKeyDown={onKeyDown}>
      <Button
        aria-haspopup="menu"
        aria-expanded={isOpen}
        onClick={() => {
          setStart(isOpen ? null : 0);
        }}
      >
        {label}
      </Button>
      {isOpen && (
        <div
          role="menu"
          aria-label={label}
          className={`absolute top-full right-0 z-60 mt-1 max-h-[calc(100dvh-72px)] w-72 max-w-[calc(100vw-16px)] overflow-y-auto rounded-md border border-line bg-paper py-1 shadow-float ${className}`}
        >
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              tabIndex={-1}
              aria-disabled={item.disabled ? true : undefined}
              className="flex min-h-10 w-full items-center gap-4 px-4 py-2 text-left font-ui text-[15px] not-aria-disabled:cursor-pointer not-aria-disabled:hover:bg-wash focus-visible:-outline-offset-3 aria-disabled:text-soft pointer-coarse:min-h-11"
              onClick={() => {
                if (item.disabled) return;
                close();
                item.onSelect();
              }}
            >
              <span className="flex-1">
                {item.label}
                {(item.disabled ?? item.hint) && (
                  <span className="block text-sm text-soft">{item.disabled ?? item.hint}</span>
                )}
              </span>
              {item.shortcut && <kbd className="font-ui text-sm text-soft">{item.shortcut}</kbd>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
