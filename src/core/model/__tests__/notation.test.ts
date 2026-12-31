import { describe, expect, it } from 'vitest';
import { machine } from '../../../__tests__/helpers/machine';
import { EXAMPLES } from '../../../examples';
import type { GraphDocument } from '../../../types/document';
import {
  drawingBounds,
  labelLines,
  LINE_HEIGHT,
  measureText,
  nameParts,
  placeName,
  STATE_RADIUS,
  transitionLayout,
} from '../notation';

const graphs = EXAMPLES.map((e) => e.create()).filter(
  (doc): doc is GraphDocument => 'transitions' in doc,
);

describe('names of states', () => {
  it.each([
    ['q12', 'q', '12'],
    ['Start1', 'Start', '1'],
    ['q', 'q', null],
    ['12', '12', null],
    ['q1a', 'q1a', null],
    ['{q0,q1}', '{q0,q1}', null],
  ])('%s is %s with the index %s', (name, base, index) => {
    expect(nameParts(name)).toEqual({ base, index });
  });

  it.each([
    ['q0', 'q0', false],
    ['right', 'right', false],
    ['reject', 'reject', true],
    ['a name with 18 cha', 'a name with 18 cha', true],
    ['a name with more than that', 'a name with more t…', true],
    ['😀😀', '😀😀', false],
    ['😀😀😀😀😀', '😀😀😀😀😀', true],
  ])('%s is written as %s', (name, text, below) => {
    expect(placeName(name)).toEqual({ text, below });
  });
});

it('wide scripts take twice the room', () => {
  expect(measureText('状態')).toBe(2 * measureText('ab'));
  expect(placeName('開始状態').below).toBe(true);
  expect(placeName('開始').below).toBe(false);
});

describe('labels', () => {
  const lines = (...args: Parameters<typeof machine>): ReturnType<typeof labelLines> => {
    const doc = machine(...args);
    return labelLines(doc.kind, doc.transitions[0].labels);
  };

  it('of finite automata stand in one line and are cut after four', () => {
    expect(lines('fa', '>q0', ['q0 q0 0, 1, 2, 3'])).toEqual({ lines: ['0, 1, 2, 3'], hidden: 0 });
    expect(lines('fa', '>q0', ['q0 q0 0,1,2,3,4,5,6,7,8,9,a'])).toEqual({
      lines: ['0, 1, 2, 3, +7'],
      hidden: 7,
    });
    expect(lines('mealy', '>q0', ['q0 q0 0/1, 1/0'])).toEqual({ lines: ['0/1, 1/0'], hidden: 0 });
  });

  it('of machines with a stack or tape have a line each', () => {
    expect(lines('pda', '>q0', ['q0 q0 a, Z; aZ | a, a; aa']).lines).toEqual([
      'a, Z; aZ',
      'a, a; aa',
    ]);
  });
});

describe('the layout of a transition', () => {
  it.each(graphs.map((doc) => [doc.name, doc] as const))(
    '%s: no label covers a state',
    (_n, doc) => {
      const at = new Map(doc.states.map((s) => [s.id, s]));
      const position = (id: string): { x: number; y: number } => at.get(id) ?? { x: NaN, y: NaN };
      for (const transition of doc.transitions) {
        const { label, lines } = transitionLayout(doc, transition, position);
        const halfWidth = Math.max(...lines.map(measureText)) / 2;
        const halfHeight = (lines.length * LINE_HEIGHT) / 2;
        for (const state of doc.states) {
          const gap = Math.hypot(
            Math.max(Math.abs(label.x - state.x) - halfWidth, 0),
            Math.max(Math.abs(label.y - state.y) - halfHeight, 0),
          );
          expect(gap).toBeGreaterThan(STATE_RADIUS);
        }
      }
    },
  );

  it('goes around a state between its ends', () => {
    const base = machine('fa', '>A B *C', ['A B a', 'C A b', 'A C c']);
    const states = base.states.map((s, i) => ({ ...s, x: 200 * i, y: 300 }));
    const doc = { ...base, states };
    const [, back, forth] = doc.transitions.map((t) => {
      const { path } = transitionLayout(
        doc,
        t,
        (id) => states.find((s) => s.id === id) ?? { x: 0, y: 0 },
      );
      const [x0, y0, x1, y1, x2, y2] = (path.match(/-?[\d.]+/g) ?? []).map(Number);
      expect([x0, x1, x2].every(Number.isFinite)).toBe(true);
      return (y0 + 2 * y1 + y2) / 4; // The middle of the curve, right at B.
    });
    expect(back - 300).toBeGreaterThan(STATE_RADIUS);
    expect(300 - forth).toBeGreaterThan(STATE_RADIUS);
  });

  it('ends with an arrowhead on the circle that points to its middle', () => {
    const doc = machine('fa', '>q0 q1', ['q0 q1 a']);
    const [from, to] = doc.states;
    const { tip } = transitionLayout(doc, doc.transitions[0], (id) =>
      id === from.id ? { x: 0, y: 0 } : id === to.id ? { x: 0, y: 200 } : { x: NaN, y: NaN },
    );
    expect(tip.x).toBeCloseTo(0);
    expect(tip.y).toBeCloseTo(200 - STATE_RADIUS - 1);
    expect(tip.angle).toBeCloseTo(90);
  });
});

it('the bounds hold states, initial arrow, loops and labels', () => {
  const doc = machine('fa', '>q0', ['q0 q0 a']);
  const { x, y, width, height } = drawingBounds(doc);
  expect(x).toBeLessThanOrEqual(-STATE_RADIUS - 46);
  expect(y).toBeLessThanOrEqual(-STATE_RADIUS - 63.5 - LINE_HEIGHT / 2);
  expect(x + width).toBeGreaterThanOrEqual(STATE_RADIUS + 7);
  expect(y + height).toBeGreaterThanOrEqual(STATE_RADIUS + 7);
  expect(drawingBounds(machine('fa', 'q0', [])).width).toBeGreaterThan(0);
});
