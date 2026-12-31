import type { ReactElement } from 'react';
import { drawingBounds, svg, transitionLayout } from '../../core/model/notation';
import type { GraphDocument } from '../../types/document';
import { StateShape } from './StateShape';
import { TransitionShape } from './TransitionShape';

const NONE: ReadonlySet<string> = new Set();
const NO_MARKS: ReadonlyMap<string, 'active' | 'next' | 'used'> = new Map();
/** Below this the names cannot be read, so the box scrolls instead. */
const MIN_SCALE = 0.35;

/** A drawing that cannot be changed. It fits its box. */
export function StaticGraph({
  doc,
  label,
  marks = NO_MARKS,
  selectedIds = NONE,
}: {
  doc: GraphDocument;
  label: string;
  marks?: ReadonlyMap<string, 'active' | 'next' | 'used'>;
  selectedIds?: ReadonlySet<string>;
}): ReactElement {
  const { x, y, width, height } = drawingBounds(doc);
  const at = new Map(doc.states.map((s) => [s.id, s]));
  return (
    <div className="flex h-full w-full overflow-auto">
      <svg
        role="img"
        aria-label={label}
        width={width}
        height={height}
        viewBox={svg(x, y, width, height)}
        style={{ minWidth: width * MIN_SCALE, minHeight: height * MIN_SCALE }}
        className="m-auto max-h-full max-w-full"
      >
        {doc.transitions.map((t) => {
          const mark = marks.get(t.id);
          return (
            <g key={t.id} data-transition>
              <TransitionShape
                layout={transitionLayout(doc, t, (id) => at.get(id) ?? { x: 0, y: 0 })}
                mark={mark === 'active' ? 'used' : mark}
                selected={selectedIds.has(t.id)}
              />
            </g>
          );
        })}
        {doc.states.map((s) => {
          const mark = marks.get(s.id);
          return (
            <g key={s.id} data-state transform={svg('translate(', s.x, s.y, ')')}>
              <StateShape
                state={s}
                kind={doc.kind}
                mark={mark === 'used' ? 'none' : mark}
                selected={selectedIds.has(s.id)}
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}
