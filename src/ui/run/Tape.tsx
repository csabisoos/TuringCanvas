import { useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';

interface Props {
  /** The whole content for a screen reader. */
  label: string;
  /** Shown in front. */
  title?: ReactNode;
  cells: string[];
  /** Position in `cells`; -1 for a tape without a head. */
  head: number;
  /** Input letters left of the head are read; a machine tape shows its head with a triangle. */
  kind: 'input' | 'tape' | 'output';
  isBig?: boolean;
}

/** As many cells as fit, always with the head. */
export function Tape({ label, title, cells, head, kind, isBig = false }: Props): ReactElement {
  const ref = useRef<HTMLDivElement>(null);
  const size = isBig ? 60 : 40;
  const hasTitle = title !== undefined;
  const [room, setRoom] = useState(15);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([{ contentRect }]) => {
      // Room for the title and an … on both sides.
      setRoom(Math.max(3, Math.floor((contentRect.width - (hasTitle ? 150 : 60)) / (size - 1.5))));
    });
    observer.observe(element);
    return (): void => {
      observer.disconnect();
    };
  }, [size, hasTitle]);

  const focus = head < 0 ? cells.length : Math.min(head, cells.length);
  const start = Math.max(0, Math.min(focus - Math.floor(room / 2), cells.length - room));
  const shown = cells.slice(start, start + room);
  return (
    <div
      ref={ref}
      role="img"
      aria-label={label}
      className={`flex w-full min-w-0 flex-none items-center gap-3 overflow-hidden ${kind === 'tape' ? 'pb-3.5' : ''}`}
    >
      {title && (
        <span className={`flex-none text-soft ${isBig ? 'text-xl' : 'text-[15px]'}`}>{title}</span>
      )}
      {cells.length === 0 && (
        <span className={`font-math leading-11 ${isBig ? 'text-4xl' : 'text-[23px]'}`}>ε</span>
      )}
      <span className={`flex items-center font-math ${isBig ? 'text-[34px]' : 'text-[23px]'}`}>
        {start > 0 && <span className="w-6 flex-none text-soft">…</span>}
        {shown.map((symbol, i) => {
          const at = start + i;
          const isHead = at === head;
          const look = isHead
            ? 'border-spot bg-spot font-semibold text-on-spot'
            : kind === 'input' && at < head
              ? 'border-ink bg-paper text-soft line-through'
              : 'border-ink bg-paper text-ink';
          return (
            <span
              key={at}
              data-head={isHead || undefined}
              className={`relative -ml-[1.5px] grid flex-none place-items-center border-[1.5px] first:ml-0 ${isBig ? 'h-16 w-[60px]' : 'h-11 w-10'} ${look} ${isHead ? 'z-1' : ''}`}
            >
              {symbol}
              {isHead && kind === 'tape' && (
                <svg
                  viewBox="0 0 22 12"
                  className="absolute top-full left-1/2 mt-0.5 h-3 w-5.5 -translate-x-1/2 fill-spot"
                >
                  <path d="M11 0 22 12H0z" />
                </svg>
              )}
            </span>
          );
        })}
        {start + room < cells.length && <span className="w-6 flex-none pl-1.5 text-soft">…</span>}
      </span>
    </div>
  );
}
