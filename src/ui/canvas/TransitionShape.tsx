import type { ReactElement } from 'react';
import { ARROW, LINE_HEIGHT, svg, type TransitionLayout } from '../../core/model/notation';

export type TransitionMark = 'none' | 'next' | 'used';

/** The line, its arrowhead and its labels, in the coordinates of the layout. */
export function TransitionShape({
  layout,
  mark = 'none',
  selected = false,
}: {
  layout: TransitionLayout;
  mark?: TransitionMark;
  selected?: boolean;
}): ReactElement {
  const { path, tip, label, lines } = layout;
  const isStrong = selected || mark === 'next';
  const isSpot = isStrong || mark === 'used';
  return (
    <g>
      <path
        d={path}
        className={`fill-none ${isSpot ? 'stroke-spot' : 'stroke-ink'} ${isStrong ? 'stroke-[3.5]' : 'stroke-[1.75]'}`}
      />
      <ArrowHead {...tip} className={isSpot ? 'fill-spot' : 'fill-ink'} />
      <text
        textAnchor="middle"
        className={`stroke-paper stroke-[5px] font-math text-[21px] [paint-order:stroke] [stroke-linejoin:round] ${isStrong ? 'font-bold' : ''} ${isSpot ? 'fill-spot' : 'fill-ink'}`}
      >
        {lines.map((line, i) => (
          <tspan key={i} x={label.x} y={label.y + (i - (lines.length - 1) / 2) * LINE_HEIGHT + 6}>
            {line}
          </tspan>
        ))}
      </text>
    </g>
  );
}

export function ArrowHead({
  x,
  y,
  angle,
  className,
}: {
  x: number;
  y: number;
  angle: number;
  className: string;
}): ReactElement {
  const [length, half, notch] = [-ARROW * 1.25, ARROW * 0.48, -ARROW * 0.95];
  return (
    <path
      d={svg('M 0 0 L', length, -half, 'L', notch, 0, 'L', length, half, 'z')}
      transform={svg('translate(', x, y, ') rotate(', angle, ')')}
      className={className}
    />
  );
}
