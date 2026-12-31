import { describe, expect, it } from 'vitest';
import { machine } from '../../../__tests__/helpers/machine';
import type { GraphDocument, GraphKind, PdaDocument } from '../../../types/document';
import { diagnose, firstError } from '../diagnose';
import { createDocument } from '../edit';

const texts = (doc: GraphDocument): string[] =>
  diagnose(doc).map((d) => `${d.severity} ${d.code}: ${d.message}`);

const DETERMINISTIC = 'ok deterministic: Deterministic: one move for each symbol';
const ONE_MOVE = 'ok deterministic: Deterministic: never more than one possible move';
const COMPLETE = 'ok complete: Complete: no missing transitions';

const cases: [string, GraphKind, string, string[], string[]][] = [
  [
    'no initial state',
    'fa',
    'q0 *q1',
    ['q0 q1 a'],
    ['error no-initial: Mark one state as initial.'],
  ],
  ['a complete automaton', 'fa', '>q0 *q1', ['q0 q1 a', 'q1 q0 a'], [DETERMINISTIC, COMPLETE]],
  [
    'one missing transition',
    'fa',
    '>q0 *q1',
    ['q0 q1 a', 'q0 q0 b', 'q1 q0 a'],
    [DETERMINISTIC, 'info incomplete: Incomplete: q1 has no move on b'],
  ],
  [
    'many missing transitions',
    'fa',
    '>q0 *q1',
    ['q0 q1 a,b,c'],
    [DETERMINISTIC, 'info incomplete: Incomplete: q1 has no move on a … and 2 more'],
  ],
  [
    'two moves on a letter',
    'fa',
    '>q0 *q1',
    ['q0 q0 a', 'q0 q1 a'],
    ['info nondeterministic: Nondeterministic: q0 has 2 moves on a'],
  ],
  [
    'two moves on a letter outside the basic plane',
    'fa',
    '>q0 *q1',
    ['q0 q0 😀', 'q0 q1 😀'],
    ['info nondeterministic: Nondeterministic: q0 has 2 moves on 😀'],
  ],
  [
    'an ε-move',
    'fa',
    '>q0 *q1',
    ['q0 q1 ε'],
    ['info nondeterministic: Nondeterministic: q0 has a move on ε'],
  ],
  [
    'a symbol that starts another one',
    'fa',
    '>q0 *q1',
    ['q0 q0 ab', 'q0 q1 a'],
    ['info nondeterministic: Nondeterministic: q0 has 2 moves on a'],
  ],
  [
    'unreachable states and no accepting one',
    'fa',
    '>q0 q1 q2',
    ['q0 q0 a', 'q1 q2 a', 'q2 q2 a'],
    [
      DETERMINISTIC,
      COMPLETE,
      'info unreachable: q1, q2 cannot be reached',
      'info no-accepting: No state is accepting, so no input is accepted',
    ],
  ],
  [
    'a pushdown automaton that decides by the top of the stack',
    'pda',
    '>q0 *q1',
    ['q0 q0 a, Z; aZ|a, a; aa', 'q0 q1 ε, b; ε'],
    [ONE_MOVE],
  ],
  [
    'an ε-move that competes with a letter',
    'pda',
    '>q0 *q1',
    ['q0 q0 a, Z; aZ', 'q0 q1 ε, Z; Z'],
    ['info nondeterministic: Nondeterministic: q0 has two moves for a.'],
  ],
  [
    'a pop that competes with none',
    'pda',
    '>q0 *q1',
    ['q0 q0 ε, Z; aZ', 'q0 q1 ε, ε; Z'],
    ['info nondeterministic: Nondeterministic: q0 has two moves for ε.'],
  ],
  [
    'a Turing machine with two moves',
    'tm',
    '>q0 *q1',
    ['q0 q0 a; a, R', 'q0 q1 a; b, R'],
    ['info nondeterministic: Nondeterministic: q0 has two moves for a.'],
  ],
  [
    'moves of which only two fit the same input',
    'fa',
    '>q0 *q1',
    ['q0 q1 a, ab, ac'],
    ['info nondeterministic: Nondeterministic: q0 has 2 moves on a'],
  ],
  [
    'three moves of a pushdown automaton',
    'pda',
    '>q0 *q1 q2',
    ['q0 q0 a, Z; aZ', 'q0 q1 a, Z; Z', 'q0 q2 a, Z; Z'],
    ['info nondeterministic: Nondeterministic: q0 has 3 moves for a.'],
  ],
  [
    'letters read only together',
    'fa',
    '>*q0',
    ['q0 q0 ab'],
    [DETERMINISTIC, 'info incomplete: Incomplete: q0 reads a only as part of ab … and 1 more'],
  ],
  ['a Turing machine', 'tm', '>q0 *q1', ['q0 q0 a; a, R', 'q0 q1 □; □, S'], [ONE_MOVE]],
  ['a Mealy machine', 'mealy', '>q0', ['q0 q0 a/1, b/0'], [DETERMINISTIC]],
  [
    'a Mealy machine that cannot decide',
    'mealy',
    '>q0 q1',
    ['q0 q0 a/1', 'q0 q1 a/0'],
    ['error conflict: q0 has two transitions for a.'],
  ],
  [
    'Moore states without output',
    'moore',
    '>q0/1 q1 q2',
    ['q0 q1 a', 'q1 q2 a'],
    ['error no-output: q1 needs an output.', 'error no-output: q2 needs an output.', DETERMINISTIC],
  ],
  ['a Moore state that writes nothing', 'moore', '>q0/ε', ['q0 q0 a'], [DETERMINISTIC]],
];

describe('diagnose', () => {
  it.each(cases)('explains %s', (_name, kind, states, transitions, expected) => {
    expect(texts(machine(kind, states, transitions))).toEqual(expected);
  });

  it.each(['fa', 'pda', 'tm', 'mealy', 'moore'] as const)('asks for a state first: %s', (kind) => {
    const doc = createDocument(kind) as GraphDocument;
    expect(texts(doc)).toEqual(['error no-states: Draw a state first.']);
    expect(firstError(doc)?.code).toBe('no-states');
  });

  it('needs no accepting state if the empty stack accepts', () => {
    const doc = machine('pda', '>q0', ['q0 q0 a, Z; ε']) as PdaDocument;
    expect(texts({ ...doc, acceptance: 'emptyStack' })).toEqual([ONE_MOVE]);
    expect(diagnose(doc).some((d) => d.code === 'no-accepting')).toBe(true);
  });

  it('points at what it talks about', () => {
    const doc = machine('mealy', '>q0 q1', ['q0 q0 a/1', 'q0 q1 a/0']);
    const [q0] = doc.states;
    expect(firstError(doc)?.ids).toEqual([q0.id, ...doc.transitions.map((t) => t.id)]);
  });

  it('lets a machine run that only lacks something unimportant', () => {
    expect(firstError(machine('fa', '>q0 q1', ['q0 q0 a']))).toBeNull();
  });
});
