import { memo, type ReactElement } from 'react';
import type { Node, NodeProps } from '@xyflow/react';
import { STATE_RADIUS } from '../../core/model/notation';
import { useSessionStore } from '../../store/sessionStore';
import type { DocState, GraphKind } from '../../types/document';
import { describeState } from './names';
import { StateShape, type StateMark } from './StateShape';
import { useItemRole } from './useItemRole';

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
  const role = useItemRole(selected);
  return (
    <div className="relative size-16">
      {/* Beside the button, whose name says it in words. */}
      <svg
        aria-hidden="true"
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
      <div
        {...role}
        aria-label={describeState(item, kind, mark === 'active')}
        title={Array.from(item.name).length > 5 ? item.name : undefined}
        data-item-id={item.id}
        data-state-id={item.id}
        className="absolute inset-0 rounded-full"
      />
    </div>
  );
});
