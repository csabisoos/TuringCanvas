import { describe, expect, it } from 'vitest';
import { machine } from '../../../__tests__/helpers/machine';
import { createSimulation } from '../../../core/sim/engine';
import type { GraphDocument } from '../../../types/document';
import { configurationText, shorten } from '../configurationText';

/** The first configuration of every step. */
function texts(doc: GraphDocument, input: string): string[] {
  const simulation = createSimulation(doc, input);
  while (simulation.next());
  return simulation.steps().map((s) => configurationText(doc, s.configurations[0], input));
}

describe('configurationText', () => {
  it('of a finite automaton is the state and the unread input', () => {
    const doc = machine('fa', '>q0 *q1', ['q0 q1 1', 'q1 q1 0']);
    expect(texts(doc, '10')).toEqual(['(q0, 10)', '(q1, 0)', '(q1, ε)']);
  });
  it('of a pushdown automaton has the stack, top first', () => {
    const doc = machine('pda', '>q0 *q1', ['q0 q0 a, Z; aZ', 'q0 q1 b, a; ε', 'q1 q1 ε, Z; ε']);
    expect(texts(doc, 'ab')).toEqual(['(q0, ab, Z)', '(q0, b, aZ)', '(q1, ε, Z)']);
  });
  it('of a Turing machine has the state left of the head', () => {
    const doc = machine('tm', '>q0 *q1', ['q0 q0 1; 0, R', 'q0 q1 □; □, L']);
    expect(texts(doc, '11')).toEqual(['q0 11', '0 q0 1', '00 q0 □', '0 q1 0']);
  });
  it('of a Turing machine with two tapes has one line for each', () => {
    const doc = machine('tm', '>q0 *q1', ['q0 q1 1, □; 1, 1, R, S'], 2);
    expect(texts(doc, '1')).toEqual(['q0 1\nq0 □', '1 q1 □\nq1 1']);
  });
  it('of a transducer has the output so far', () => {
    const doc = machine('mealy', '>q0', ['q0 q0 1/0, 0/1']);
    expect(texts(doc, '10')).toEqual([
      '(q0, 10 | output ε)',
      '(q0, 0 | output 0)',
      '(q0, ε | output 01)',
    ]);
  });
});

describe('shorten', () => {
  it('cuts long text in the middle', () => {
    expect(shorten('abcdef', 6)).toBe('abcdef');
    expect(shorten('abcdefgh', 5)).toBe('ab…gh');
  });
});
