import { memo, type ReactElement } from 'react';
import type { Node, NodeProps } from '@xyflow/react';
import { STATE_RADIUS } from '../../core/model/notation';
import { useSessionStore } from '../../store/sessionStore';
import type { DocState, GraphKind } from '../../types/document';
import { describeState } from './names';
import { StateShape, type StateMark } from './StateShape';

export type StateNodeType = Node<{ item: DocState; kind: GraphKind; mark: StateMark }, 'state'>;

const SIZE = 2 * STATE_RADIUS;

export const StateNode = memo(function StateNode({
  data: { item, kind, mark },
  selected,
}: NodeProps<StateNodeType>): ReactElement {
  /** An end of the transition being drawn. */
  const isEnd = useSessionStore(
    ({ connecting }) => connecting?.from === item.id || connecting?.over === item.id,
  );
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={describeState(item, kind, mark === 'active')}
      aria-pressed={selected}
      title={Array.from(item.name).length > 5 ? item.name : undefined}
      data-item-id={item.id}
      data-state-id={item.id}
      className="size-16 rounded-full"
    >
      <svg
        width={SIZE}
        height={SIZE}
        viewBox={[-STATE_RADIUS, -STATE_RADIUS, SIZE, SIZE].join(' ')}
        className="overflow-visible"
      >
        <StateShape
          state={item}
          kind={kind}
          mark={isEnd && mark === 'none' ? 'next' : mark}
          selected={selected}
        />
      </svg>
    </div>
  );
});
