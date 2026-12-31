import { useLayoutEffect, useRef, useState, type HTMLAttributes, type ReactElement } from 'react';
import { useStore, useViewport } from '@xyflow/react';

const EDGE = 8;
const GAP = 12;

const within = (value: number, max: number): number => Math.max(EDGE, Math.min(value, max - EDGE));

/**
 * Something in screen size that belongs to a part of the drawing: below it, above it if there is
 * no room, or over its middle. It never leaves the canvas.
 */
export function Anchored({
  area,
  over = false,
  className = '',
  ...rest
}: {
  area: { x: number; y: number; width: number; height: number };
  over?: boolean;
} & HTMLAttributes<HTMLDivElement>): ReactElement {
  const { x, y, zoom } = useViewport();
  const width = useStore((s) => s.width);
  const height = useStore((s) => s.height);
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = (): void => {
      setSize({ width: element.offsetWidth, height: element.offsetHeight });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return (): void => {
      observer.disconnect();
    };
  }, []);

  const middle = {
    x: x + (area.x + area.width / 2) * zoom,
    y: y + (area.y + area.height / 2) * zoom,
  };
  const below = y + (area.y + area.height) * zoom + GAP;
  const above = y + area.y * zoom - GAP - size.height;
  const fitsBelow = below + size.height <= height - EDGE;
  const top = over ? middle.y - size.height / 2 : fitsBelow || above < EDGE ? below : above;
  return (
    <div
      ref={ref}
      style={{
        left: within(middle.x - size.width / 2, width - size.width),
        top: within(top, height - size.height),
      }}
      // Only see-through while it is measured, because a hidden field cannot take the focus.
      className={`absolute z-10 ${size.width === 0 ? 'opacity-0' : ''} ${className}`}
      {...rest}
    />
  );
}
