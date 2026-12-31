import { describe, expect, it } from 'vitest';
import { randomLabel, rng } from '../../../__tests__/helpers/random';
import type { GraphDocument, GraphKind, TcDocument } from '../../../types/document';
import {
  addNote,
  addState,
  connect,
  createDocument,
  setAccepting,
  setOutput,
  setTests,
} from '../../model/edit';
import { openText, readJff, serializeJff } from '../jff';
import { serializeDocument } from '../json';

const files = import.meta.glob<string>('/tests/fixtures/jflap/**/*.jff', {
  query: '?raw',
  import: 'default',
  eager: true,
});
const fixture = (path: string): string => files[`/tests/fixtures/jflap/${path}.jff`];

function open(text: string): TcDocument {
  const result = readJff(text, 'file');
  if (result.status !== 'ok') throw new Error(JSON.stringify(result));
  return result.doc;
}

function openGraph(text: string): GraphDocument {
  const doc = open(text);
  if (doc.kind === 'grammar' || doc.kind === 'regex') throw new Error('not a graph');
  return doc;
}

/** The document without ids: states by name, transitions by the names of their ends. */
function content(doc: TcDocument): object {
  if (doc.kind === 'grammar') return doc.rules.map(({ left, right }) => ({ left, right }));
  if (doc.kind === 'regex') return { expression: doc.expression };
  const name = (id: string): string | undefined => doc.states.find((s) => s.id === id)?.name;
  return {
    ...doc,
    id: '',
    states: doc.states.map((s) => ({ ...s, id: '' })),
    transitions: doc.transitions.map((t) => ({
      from: name(t.from),
      to: name(t.to),
      labels: t.labels,
    })),
    notes: doc.notes.map((n) => n.text),
  };
}

const closest = (doc: GraphDocument): number =>
  Math.min(
    ...doc.states.flatMap((a, i) =>
      doc.states.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.y - b.y)),
    ),
  );

const fa = (states: string, transitions = ''): string =>
  `<structure><type>fa</type><automaton>${states}${transitions}</automaton></structure>`;

describe('files saved by JFLAP', () => {
  it.each([
    ['DFAevena', 'fa', 2, 2, ['q0'], ['q0']],
    ['NFA2DFA2a', 'fa', 7, 8, null, null],
    ['aRE', 'fa', 2, 1, ['q0'], ['q1']],
    ['lambdaRE', 'fa', 2, 1, ['q0'], ['q1']],
    ['WwrPDA', 'pda', 4, 9, null, null],
    ['EmptyStack', 'pda', 5, 7, ['q0'], []],
    ['TManbncn', 'tm', 7, 20, ['q0'], ['q6']],
    ['TMabc', 'tm', 4, 9, null, null],
    ['TMPlusone', 'tm', 3, 3, null, null],
  ] as const)('%s opens', (name, kind, states, labels, initial, accepting) => {
    const doc = openGraph(fixture(`opendsa/${name}`));
    expect(doc.kind).toBe(kind);
    expect(doc.states).toHaveLength(states);
    expect(doc.transitions.reduce((sum, t) => sum + t.labels.length, 0)).toBe(labels);
    expect(doc.notes).toEqual([]);
    expect(closest(doc)).toBeGreaterThanOrEqual(89.9);
    const names = (key: 'initial' | 'accepting'): string[] =>
      doc.states.filter((s) => s[key]).map((s) => s.name);
    expect(names('initial')).toHaveLength(1);
    if (initial) expect(names('initial')).toEqual(initial);
    if (accepting) expect(names('accepting')).toEqual(accepting);
  });

  it('reads blanks, ε and # as they are meant', () => {
    const labels = (name: string): object[] =>
      openGraph(fixture(`opendsa/${name}`)).transitions.flatMap((t): object[] => t.labels);
    expect(JSON.stringify(labels('TMabc'))).toContain('"read":["□"]');
    expect(JSON.stringify(labels('TMPlusone'))).toContain('"read":["#"]');
    expect(labels('lambdaRE')).toEqual([{ read: '' }]);
    expect(labels('EmptyStack')).toContainEqual({ read: 'a', pop: ['Z'], push: ['0', 'Z'] });
    expect(labels('EmptyStack')).toContainEqual({ read: '', pop: ['Z'], push: [] });
  });

  it('accepts by empty stack if a pushdown automaton has no accepting state', () => {
    expect(open(fixture('opendsa/EmptyStack'))).toMatchObject({ acceptance: 'emptyStack' });
    expect(open(fixture('opendsa/WwrPDA'))).toMatchObject({ acceptance: 'finalState' });
  });

  it.each(Object.keys(files))('%s: reading, writing and reading again', (path) => {
    const doc = open(files[path]);
    expect(content(open(serializeJff(doc).xml))).toEqual(content(doc));
  });
});

describe('files in the unverified shape', () => {
  it('reads Mealy and Moore machines', () => {
    const mealy = openGraph(fixture('unverified/mealy'));
    expect(mealy.kind).toBe('mealy');
    expect(mealy.transitions.map((t) => t.labels)).toEqual([
      [{ read: 'a', write: '1' }],
      [{ read: 'a', write: '' }],
      [{ read: 'b', write: '01' }],
    ]);
    const moore = openGraph(fixture('unverified/moore'));
    expect(moore.kind).toBe('moore');
    expect(moore.states.map((s) => s.output)).toEqual(['0', '']);
  });

  it('reads two tapes', () => {
    const doc = openGraph(fixture('unverified/two-tape'));
    expect(doc).toMatchObject({ kind: 'tm', tapes: 2 });
    expect(doc.transitions[0].labels).toEqual([
      { read: ['a', '□'], write: ['a', 'a'], move: ['R', 'R'] },
    ]);
  });

  it('reads grammars and regular expressions', () => {
    expect(content(open(fixture('unverified/grammar')))).toEqual([
      { left: 'S', right: 'aSb' },
      { left: 'S', right: 'ε' },
    ]);
    expect(open(fixture('unverified/regex'))).toMatchObject({ expression: '(a+b)*c+ε' });
  });

  it('writes one production for each alternative', () => {
    const doc = createDocument('grammar') as TcDocument & { kind: 'grammar' };
    const { xml, lost } = serializeJff({
      ...doc,
      rules: [
        { id: '1', left: 'S', right: 'a S b | ε' },
        { id: '2', left: '', right: '' },
      ],
    });
    expect(xml).toContain('<right>aSb</right>');
    expect(xml).toContain('<right/>');
    expect(xml.match(/<production>/g)).toHaveLength(2);
    expect(lost).toEqual([]);
    const words = serializeJff({ ...doc, rules: [{ id: '1', left: 'E', right: 'E + id' }] });
    expect(words.lost).toEqual(['grammar symbols with several letters']);
  });

  it('writes expressions the way JFLAP does', () => {
    const doc = createDocument('regex') as TcDocument & { kind: 'regex' };
    const write = (expression: string): string =>
      /<expression>(.*)<\/expression>/.exec(serializeJff({ ...doc, expression }).xml)?.[1] ?? '';
    expect(write('(a | b)* . c | ε')).toBe('(a+b)*c+!');
    expect(write('\\.a')).toBe('.a');
    expect(open(serializeJff({ ...doc, expression: '\\.a\\|' }).xml)).toMatchObject({
      expression: '\\.a\\|',
    });
    expect(serializeJff({ ...doc, expression: 'a\\+b' }).lost).toEqual(['escaped operators']);
  });
});

describe('own documents as JFLAP files', () => {
  function sample(kind: GraphKind, seed: number): GraphDocument {
    const next = rng(seed);
    const tapes = kind === 'tm' ? 1 + (seed % 3) : 1;
    let doc = createDocument(kind, { name: 'file', tapes }) as GraphDocument;
    for (let i = 0; i < 4; i++) doc = addState(doc, { x: i * 120 - 200, y: i * 7.25 }).doc;
    doc = setAccepting(doc, doc.states[3].id, true);
    if (doc.kind === 'moore') doc = setOutput(doc, doc.states[1].id, '');
    if (doc.kind === 'moore') doc = setOutput(doc, doc.states[2].id, '<1>');
    doc.states.forEach((state, i) => (state.name = ['é"', '<b>', "a & 'c'", 'q0'][i]));
    for (let i = 0; i < 8; i++) {
      const [from, to] = [0, 1].map(() => doc.states[Math.floor(next() * 4)].id);
      doc = connect(doc, from, to, [randomLabel(next, kind, tapes)]).doc;
    }
    return doc;
  }

  it.each(['fa', 'pda', 'tm', 'mealy', 'moore'] as const)('%s: there and back', (kind) => {
    for (let seed = 1; seed <= 20; seed++) {
      const doc = sample(kind, seed);
      const { xml } = serializeJff(doc);
      expect(content(open(xml))).toEqual(content(doc));
      // JFLAP wants numbers as ids.
      expect(xml).toContain('<state id="0" ');
    }
  });

  it('lists what a .jff file cannot hold', () => {
    let doc = createDocument('pda') as GraphDocument;
    doc = addState(doc, { x: 0, y: 0 }).doc;
    const [q0] = doc.states;
    expect(serializeJff(doc).lost).toEqual([]);
    doc = addNote(doc, { x: 0, y: 0 }, 'why').doc;
    doc = setTests(doc, [{ id: '1', input: 'a', expected: null }]);
    doc = connect(doc, q0.id, q0.id, [{ read: 'a', pop: ['T_a'], push: [] }]).doc;
    if (doc.kind === 'pda') doc = { ...doc, acceptance: 'both' };
    expect(serializeJff(doc).lost).toEqual([
      'notes',
      'tests',
      'acceptance by empty stack',
      'stack symbols with several letters',
    ]);
  });
});

describe('unusual files', () => {
  const state = (id: number, more = ''): string =>
    `<state id="${String(id)}" name="q${String(id)}">${more}</state>`;
  const at = (x: number, y: number): string => `<x>${String(x)}</x><y>${String(y)}</y>`;

  it.each([
    ['negative positions', [at(-500, -20), at(-300, -20)]],
    ['no positions', ['', '', '', '']],
    ['a missing x', ['<y>5</y>', at(100, 5), at(300, 5)]],
    ['positions that are no numbers', ['<x>left</x><y>5</y>', at(100, 5)]],
    ['one spot for all', [at(7, 7), at(7, 7), at(7, 7)]],
    ['one spot for two', [at(7, 7), at(7, 7), at(300, 7)]],
    ['a tiny drawing', [at(0, 0), at(1, 0), at(0, 1)]],
  ])('opens a file with %s without overlaps', (_, positions) => {
    const doc = openGraph(fa(positions.map((p, i) => state(i, p)).join('')));
    expect(doc.states).toHaveLength(positions.length);
    expect(closest(doc)).toBeGreaterThanOrEqual(89.9);
    expect(doc.states.every((s) => Number.isFinite(s.x) && Number.isFinite(s.y))).toBe(true);
  });

  it('keeps positions that are far enough apart', () => {
    const doc = openGraph(fa(state(0, at(-500, -20)) + state(1, at(-300, -20))));
    expect(doc.states.map((s) => [s.x, s.y])).toEqual([
      [-500, -20],
      [-300, -20],
    ]);
  });

  it('opens a file without <automaton>', () => {
    const text = fixture('opendsa/aRE').replace(/<\/?automaton>/g, '');
    expect(content(open(text))).toEqual(content(open(fixture('opendsa/aRE'))));
  });

  it('keeps labels it cannot use as notes', () => {
    const move = '<transition><from>0</from><to>0</to><read>a,b</read></transition>';
    const result = readJff(fa(state(0), move), 'file');
    expect(result).toMatchObject({
      status: 'ok',
      doc: { transitions: [], notes: [{ text: 'q0 → q0: "a,b"' }] },
      notice: '1 label could not be read. It is kept as a note.',
    });
  });

  it.each([
    [
      fa(state(0), '<transition><from>0</from><to>7</to><read>a</read></transition>'),
      'Transition 1 points to state 7, which is not in the file.',
    ],
    [
      fa(state(0), '<transition><to>0</to><read>a</read></transition>'),
      'Transition 1 has no valid from.',
    ],
    [fa(state(0) + state(0)), 'State 2 has the same id as something else in the file.'],
    [
      '<structure><type>unsupported</type></structure>',
      'JFLAP files of the type "unsupported" are not supported.',
    ],
    [
      '<structure><type>turing</type><automaton><block id="0"/></automaton></structure>',
      'Turing machines with building blocks are not supported.',
    ],
    [
      '<structure><type>turing</type><tapes>9</tapes><automaton/></structure>',
      'Turing machines with 1 to 5 tapes are supported, but this one has 9.',
    ],
    ['<structure><type>fa</type>', 'This JFLAP file is damaged. It is not valid XML.'],
    ['<invalid>', 'This is not a TuringCanvas or JFLAP file.'],
    ['<html><body>404</body></html>', 'This is not a TuringCanvas or JFLAP file.'],
  ])('refuses %s', (text, message) => {
    expect(readJff(text, 'file')).toEqual({ status: 'error', message });
  });
});

describe('openText', () => {
  it('tells the formats apart and takes the name from the file', () => {
    expect(openText('my.machine.jff', `\uFEFF  ${fixture('opendsa/aRE')}`)).toMatchObject({
      status: 'ok',
      doc: { kind: 'fa', name: 'my.machine' },
    });
    const doc = createDocument('regex');
    expect(openText('x.json', serializeDocument(doc))).toMatchObject({ status: 'ok', doc });
    expect(openText('notes.txt', 'hello')).toMatchObject({ status: 'error' });
  });
});
