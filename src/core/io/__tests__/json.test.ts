import { describe, expect, it } from 'vitest';
import { randomLabel, rng } from '../../../__tests__/helpers/random';
import type { GraphDocument, TcDocument } from '../../../types/document';
import { addNote, addState, connect, createDocument, setOutput, setTests } from '../../model/edit';
import { type ReadResult, readJson, serializeDocument } from '../json';

const files = import.meta.glob<string>('/tests/fixtures/json/*.json', {
  query: '?raw',
  import: 'default',
  eager: true,
});
const fixture = (name: string): string => files[`/tests/fixtures/json/${name}`];
const NOT_OURS = 'This is not a TuringCanvas or JFLAP file.';

function sample(kind: GraphDocument['kind']): GraphDocument {
  const next = rng(7);
  const tapes = kind === 'tm' ? 2 : 1;
  let doc = createDocument(kind, { name: 'Árvíz <&> "x"', tapes }) as GraphDocument;
  for (let i = 0; i < 3; i++) doc = addState(doc, { x: i * 100.5, y: -20 }).doc;
  const [a, b] = doc.states;
  doc = connect(doc, a.id, b.id, [randomLabel(next, kind, tapes)]).doc;
  doc = connect(doc, b.id, b.id, [randomLabel(next, kind, tapes)]).doc;
  if (doc.kind === 'moore') doc = setOutput(doc, a.id, '');
  doc = addNote(doc, { x: 1, y: 2 }, 'two\nlines').doc;
  return setTests(doc, [{ id: 'x', input: 'ab', expected: 'reject' }]);
}

/** The file of a two-state automaton with something changed. */
function changed(kind: GraphDocument['kind'], change: (doc: GraphDocument) => object): ReadResult {
  const doc = sample(kind);
  const file = { format: 'turingcanvas', version: 2, document: { ...doc, ...change(doc) } };
  return readJson(JSON.stringify(file), 'x');
}

describe('own files', () => {
  const documents: TcDocument[] = [
    ...(['fa', 'pda', 'tm', 'mealy', 'moore'] as const).map(sample),
    {
      ...(createDocument('grammar') as TcDocument & { kind: 'grammar' }),
      rules: [{ id: '1', left: 'S', right: 'aS | ' }],
    },
    {
      ...(createDocument('regex') as TcDocument & { kind: 'regex' }),
      expression: '(a|b)*',
      tests: [{ id: '1', input: '', expected: null }],
    },
  ];

  it.each(documents.map((doc) => [doc.kind, doc] as const))('%s: there and back', (_, doc) => {
    expect(readJson(serializeDocument(doc), 'other')).toEqual({ status: 'ok', doc, notice: null });
  });

  it('says so if the file comes from a newer version', () => {
    const text = JSON.stringify({ format: 'turingcanvas', version: 3, document: {} });
    expect(readJson(text, 'x')).toEqual({
      status: 'error',
      message: 'This file was made with a newer TuringCanvas.',
    });
  });

  it.each([
    '',
    '   ',
    'PK\u0003\u0004\u0000\uFFFD',
    '[]',
    'null',
    '42',
    '{}',
    fixture('junk.json'),
  ])('refuses %j', (text) => {
    expect(readJson(text, 'x')).toEqual({ status: 'error', message: NOT_OURS });
  });

  const refused: [string, GraphDocument['kind'], (doc: GraphDocument) => object, string][] = [
    [
      'a transition to nowhere',
      'fa',
      (d): object => ({
        transitions: [
          ...d.transitions,
          { id: 't', from: d.states[0].id, to: '7', labels: [{ read: 'a' }] },
        ],
      }),
      'Transition 3 points to state 7, which is not in the file.',
    ],
    [
      'a transition from nowhere',
      'fa',
      (d): object => ({ transitions: [{ ...d.transitions[0], from: '8' }] }),
      'Transition 1 starts at state 8, which is not in the file.',
    ],
    [
      'parallel transitions',
      'fa',
      (d): object => ({ transitions: [d.transitions[0], { ...d.transitions[0], id: 'other' }] }),
      'Transition 2 connects the same states as an earlier one.',
    ],
    [
      'no label',
      'fa',
      (d): object => ({ transitions: [{ ...d.transitions[0], labels: [] }] }),
      'Transition 1 has no label.',
    ],
    [
      'the same label twice',
      'fa',
      (d): object => ({
        transitions: [{ ...d.transitions[0], labels: [{ read: 'a' }, { read: 'a' }] }],
      }),
      'Transition 1 has the same label twice.',
    ],
    [
      'a label of another kind',
      'pda',
      (d): object => ({ transitions: [{ ...d.transitions[0], labels: [{ read: 'a' }] }] }),
      'Transition 1 has a label that does not fit this kind of machine.',
    ],
    [
      'a separator as a symbol',
      'fa',
      (d): object => ({ transitions: [{ ...d.transitions[0], labels: [{ read: 'a,b' }] }] }),
      'Transition 1 has a label that does not fit this kind of machine.',
    ],
    [
      'the wrong number of tapes',
      'tm',
      (): object => ({ tapes: 3 }),
      'Transition 1 has a label that does not fit this kind of machine.',
    ],
    ['too many tapes', 'tm', (): object => ({ tapes: 6 }), 'The file has no valid tapes.'],
    [
      'two initial states',
      'fa',
      (d): object => ({ states: d.states.map((s) => ({ ...s, initial: true })) }),
      'State 2 is a second initial state. A machine has one.',
    ],
    [
      'an output outside a Moore machine',
      'fa',
      (d): object => ({ states: d.states.map((s) => ({ ...s, output: '1' })) }),
      'State 1 has an output, but only Moore machines have outputs.',
    ],
    [
      'the same id twice',
      'fa',
      (d): object => ({ states: [d.states[0], d.states[0]], transitions: [] }),
      'State 2 has the same id as something else in the file.',
    ],
    [
      'a state without a position',
      'fa',
      (d): object => ({ states: [{ ...d.states[0], x: null }], transitions: [] }),
      'State 1 has no valid x.',
    ],
    ['no states', 'fa', (): object => ({ states: 'none' }), 'The file has no valid states.'],
    ['junk notes', 'fa', (): object => ({ notes: [3] }), 'Note 1 is damaged.'],
    [
      'an unknown test result',
      'fa',
      (): object => ({ tests: [{ id: '1', input: 'a', expected: 'maybe' }] }),
      'Test 1 has no valid expected.',
    ],
    [
      'an unknown way to accept',
      'pda',
      (): object => ({ acceptance: 'luck' }),
      'The file has no valid acceptance.',
    ],
  ];
  it.each(refused)('refuses %s', (_, kind, change, message) => {
    expect(changed(kind, change)).toEqual({ status: 'error', message });
  });
});

describe('files of the old version', () => {
  const read = (text: string): ReadResult => readJson(text, 'homework');
  const old = (symbols: string[], node: object = {}): string =>
    JSON.stringify({
      nodes: [
        {
          id: 'a',
          label: 'q0',
          position: { x: 0, y: 0 },
          isInitial: true,
          isAccepting: false,
          ...node,
        },
      ],
      edges: [{ id: 'e', source: 'a', target: 'a', symbols }],
    });

  it('opens a finite automaton with its note', () => {
    const result = read(fixture('old-fa.json'));
    if (result.status !== 'ok' || result.doc.kind !== 'fa') throw new Error('not an automaton');
    expect(result.notice).toBeNull();
    expect(result.doc.name).toBe('homework');
    expect(result.doc.states.map((s) => [s.name, s.initial, s.accepting])).toEqual([
      ['q0', true, true],
      ['q1', false, false],
    ]);
    expect(result.doc.transitions[0].labels).toEqual([{ read: '1' }, { read: '' }]);
    expect(result.doc.notes[0].text).toBe('Even number of ones');
  });

  it.each([
    [['a, Z; aZ'], {}, 'pda', undefined],
    [['ε, ε; ε'], {}, 'pda', undefined],
    [['0; 1, R'], {}, 'tm', 1],
    [['a, □; a, a, R, R'], {}, 'tm', 2],
    [['0/1'], {}, 'mealy', undefined],
    [['a'], {}, 'fa', undefined],
    [['a'], { mooreOutput: '1' }, 'moore', undefined],
    [['ε'], {}, 'fa', undefined],
  ])('finds the kind for %j', (symbols, node, kind, tapes) => {
    const result = read(old(symbols, node));
    if (result.status !== 'ok') throw new Error(result.status);
    expect(result.doc.kind).toBe(kind);
    expect(result.doc.kind === 'tm' ? result.doc.tapes : undefined).toBe(tapes);
    expect(result.notice).toBeNull();
  });

  it('keeps the outputs of a Moore machine whose labels cannot be read', () => {
    const result = read(old(['10'], { mooreOutput: '1' }));
    expect(result).toMatchObject({ status: 'ok', doc: { kind: 'moore' } });
    expect(result.status === 'ok' && result.notice).toMatch(/note/);
  });

  it('opens a pushdown automaton', () => {
    const result = read(fixture('old-pda.json'));
    expect(result).toMatchObject({ status: 'ok', doc: { kind: 'pda' }, notice: null });
  });

  it('asks if there is no label to go by', () => {
    const result = read(fixture('old-ambiguous.json'));
    if (result.status !== 'ask') throw new Error(result.status);
    expect(result.kinds).toEqual([
      { kind: 'fa', tapes: 1 },
      { kind: 'pda', tapes: 1 },
      { kind: 'tm', tapes: 1 },
      { kind: 'tm', tapes: 2 },
      { kind: 'mealy', tapes: 1 },
      { kind: 'moore', tapes: 1 },
    ]);
    const chosen = result.choose(3);
    expect(chosen).toMatchObject({ status: 'ok', doc: { kind: 'tm', tapes: 2, name: 'homework' } });
  });

  it('keeps the label every new transition used to get as a note', () => {
    const result = read(old(['0; 1, R', 'ε']));
    expect(result).toMatchObject({
      status: 'ok',
      doc: { kind: 'tm', notes: [{ text: 'q0 → q0: "ε"' }] },
      notice: '1 label could not be read. It is kept as a note.',
    });
  });

  it('keeps labels no kind can read as notes', () => {
    const result = read(old(['a;b;c', 'x|y', 'p/q/r', 'z']));
    expect(result).toMatchObject({
      status: 'ok',
      doc: { kind: 'fa', transitions: [{ labels: [{ read: 'z' }] }] },
      notice: '3 labels could not be read. They are kept as notes.',
    });
  });

  it('names a damaged state', () => {
    expect(read(old(['a'], { position: { x: 'left', y: 0 } }))).toEqual({
      status: 'error',
      message: 'State 1 has no valid x.',
    });
  });
});
