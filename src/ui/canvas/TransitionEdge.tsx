import { memo, type ReactElement } from 'react';
import { LINE_HEIGHT, measureText, transitionLayout } from '../../core/model/notation';
import type { DocTransition, GraphDocument } from '../../types/document';
import { describeTransition } from './names';
import { TransitionShape, type TransitionMark } from './TransitionShape';
import { useItemRole } from './useItemRole';

interface Props {
  doc: GraphDocument;
  transition: DocTransition;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  mark: TransitionMark;
  selected: boolean;
}

/** Numbers instead of points, so that it is drawn again only when one of its own ends moves. */
export const TransitionEdge = memo(function TransitionEdge({
  doc,
  transition,
  fromX,
  fromY,
  toX,
  toY,
  mark,
  selected,
}: Props): ReactElement {
  const layout = transitionLayout(doc, transition, (id) =>
    id === transition.from ? { x: fromX, y: fromY } : { x: toX, y: toY },
  );
  const width = Math.max(24, ...layout.lines.map(measureText)) + 8;
  const height = layout.lines.length * LINE_HEIGHT + 8;
  const name = describeTransition(doc, transition);
  const role = useItemRole(selected);
  return (
    <g
      {...role}
      aria-label={name}
      data-item-id={transition.id}
      data-transition-id={transition.id}
      className={`nopan outline-offset-4 ${role.role === 'button' ? 'cursor-pointer' : ''}`}
    >
      {layout.hidden > 0 && <title>{name}</title>}
      {/* Wider than what is seen, so that it can be hit. */}
      <path d={layout.path} fill="none" strokeWidth={20} pointerEvents="stroke" />
      <rect
        x={layout.label.x - width / 2}
        y={layout.label.y - height / 2}
        width={width}
        height={height}
        fill="none"
        pointerEvents="all"
      />
      <TransitionShape layout={layout} mark={mark} selected={selected} />
    </g>
  );
});
