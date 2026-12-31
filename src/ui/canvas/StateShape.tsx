import type { ReactElement } from 'react';
import {
  ARROW,
  INITIAL_ARROW,
  INNER,
  nameParts,
  placeName,
  STATE_RADIUS as R,
  svg,
} from '../../core/model/notation';
import type { DocState, GraphKind } from '../../types/document';
import { ArrowHead } from './TransitionShape';

export type StateMark = 'none' | 'active' | 'next';

/** A state around the point 0,0. */
export function StateShape({
  state,
  kind,
  mark = 'none',
  selected = false,
}: {
  state: DocState;
  kind: GraphKind;
  mark?: StateMark;
  selected?: boolean;
}): ReactElement {
  const { text, below } = placeName(state.name);
  const isActive = mark === 'active';
  const line = selected
    ? 'stroke-spot stroke-[3.5]'
    : mark === 'next'
      ? 'stroke-ink stroke-[3.5]'
      : 'stroke-ink stroke-[1.75]';
  const inside = isActive ? 'fill-on-spot' : 'fill-ink';
  const isMoore = kind === 'moore';
  return (
    <g>
      {state.initial && (
        <>
          <path
            d={svg('M', -R - INITIAL_ARROW, 0, 'H', -R - ARROW)}
            className="stroke-ink stroke-[1.75]"
          />
          <ArrowHead x={-R - 1} y={0} angle={0} className="fill-ink" />
        </>
      )}
      {selected && (
        <circle r={R + 7} strokeDasharray="4 4" className="fill-none stroke-spot stroke-[1.75]" />
      )}
      <circle r={R} className={`${line} ${isActive ? 'fill-spot' : 'fill-paper'}`} />
      {state.accepting && (
        <circle
          r={R - INNER}
          className={`fill-none ${isActive ? 'stroke-on-spot stroke-[1.75]' : line}`}
        />
      )}
      <text
        y={below ? R + 22 : isMoore ? -7 : 8}
        textAnchor="middle"
        className={`font-math ${isMoore && !below ? 'text-[20px]' : below ? 'text-[19px]' : 'text-2xl'} ${below ? 'fill-ink stroke-paper stroke-4 [paint-order:stroke]' : inside}`}
      >
        <Name name={text} />
      </text>
      {isMoore && (
        <>
          <path
            d={svg('M', -R + 8, 2, 'H', R - 8)}
            className={isActive ? 'stroke-on-spot' : 'stroke-ink'}
          />
          <text y={21} textAnchor="middle" className={`font-math text-[17px] ${inside}`}>
            {state.output === undefined ? '?' : state.output || 'ε'}
          </text>
        </>
      )}
    </g>
  );
}

function Name({ name }: { name: string }): ReactElement {
  const { base, index } = nameParts(name);
  if (index === null) return <>{name}</>;
  return (
    <>
      <tspan fontStyle="italic">{base}</tspan>
      <tspan dy=".28em" fontSize=".68em">
        {index}
      </tspan>
    </>
  );
}
