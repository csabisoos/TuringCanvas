import { describe, expect, it } from 'vitest';
import { machine } from '../../../__tests__/helpers/machine';
import { randomLabel, rng } from '../../../__tests__/helpers/random';
import type { GraphDocument, GraphKind, TcDocument, TmDocument } from '../../../types/document';
import {
  addNote,
  addState,
  arrange,
  connect,
  createDocument,
  moveItems,
  removeItems,
  renameProblem,
  renameState,
  setAccepting,
  setInitial,
  setLabels,
  setNoteText,
  setOutput,
  setTapes,
  setTests,
} from '../edit';
import { formatLabels, sameLabel } from '../labels';

const KINDS: GraphKind[] = ['fa', 'pda', 'tm', 'mealy', 'moore'];

function freeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(freeze);
  }
  return value;
}

function graph(kind: GraphKind, tapes?: number): GraphDocument {
  const doc = createDocument(kind, { tapes });
  if (doc.kind === 'grammar' || doc.kind === 'regex') throw new Error('not a graph');
  return freeze(doc);
}

/** q0 and q1 with one transition from q0 to q1 on a. */
function pair(): { doc: GraphDocument; q0: string; q1: string; t: string } {
  const first = addState(graph('fa'), { x: 0, y: 0 });
  const second = addState(first.doc, { x: 200, y: 0 });
  const joined = connect(second.doc, first.id, second.id, [{ read: 'a' }]);
  return { doc: freeze(joined.doc), q0: first.id, q1: second.id, t: joined.id };
}

function broken(doc: GraphDocument): string[] {
  const problems: string[] = [];
  const ids = [...doc.states, ...doc.transitions, ...doc.notes].map((item) => item.id);
  if (new Set(ids).size < ids.length) problems.push('repeated id');
  const names = doc.states.map((s) => s.name);
  if (new Set(names).size < names.length) problems.push('repeated name');
  const pairs = doc.transitions.map((t) => JSON.stringify([t.from, t.to]));
  if (new Set(pairs).size < pairs.length) problems.push('parallel transitions');
  if (doc.states.filter((s) => s.initial).length > 1) problems.push('two initial states');
  if (doc.kind !== 'moore' && doc.states.some((s) => 'output' in s)) problems.push('output');
  for (const t of doc.transitions) {
    if (!doc.states.some((s) => s.id === t.from)) problems.push('dangling start');
    if (!doc.states.some((s) => s.id === t.to)) problems.push('dangling end');
    if (t.labels.length === 0) problems.push('no label');
    if (t.labels.some((l, i) => t.labels.slice(0, i).some((m) => sameLabel(l, m)))) {
      problems.push('repeated label');
    }
    if (doc.kind === 'tm' && t.labels.some((l) => l.read.length !== doc.tapes)) {
      problems.push('wrong number of tapes');
    }
  }
  return problems;
}

describe('createDocument', () => {
  it('makes an empty document of every kind', () => {
    const common = { id: expect.any(String) as string, name: 'Untitled' };
    const empty = { ...common, states: [], transitions: [], notes: [], tests: [] };
    expect(createDocument('fa')).toEqual({ ...empty, kind: 'fa' });
    expect(createDocument('pda')).toEqual({ ...empty, kind: 'pda', acceptance: 'finalState' });
    expect(createDocument('tm')).toEqual({ ...empty, kind: 'tm', tapes: 1 });
    expect(createDocument('tm', { tapes: 2, name: 'Copy' })).toEqual({
      ...empty,
      kind: 'tm',
      name: 'Copy',
      tapes: 2,
    });
    expect(createDocument('grammar')).toEqual({ ...common, kind: 'grammar', rules: [] });
    expect(createDocument('regex')).toEqual({
      ...common,
      kind: 'regex',
      expression: '',
      tests: [],
    });
    expect(createDocument('fa').id).not.toBe(createDocument('fa').id);
  });
});

describe('editing states', () => {
  it('names a new state with the smallest free number; only the first is initial', () => {
    const { doc, q0 } = pair();
    expect(doc.states.map((s) => [s.name, s.initial])).toEqual([
      ['q0', true],
      ['q1', false],
    ]);
    const without = removeItems(doc, new Set([q0]));
    const again = addState(without, { x: 5, y: 6 });
    expect(again.doc.states.map((s) => s.name)).toEqual(['q1', 'q0']);
    expect(again.doc.states[1]).toMatchObject({ x: 5, y: 6, initial: false, accepting: false });
  });

  it('refuses empty and repeated names', () => {
    const { doc, q0 } = pair();
    expect(renameProblem(doc, q0, ' q1 ')).toBe('Another state is already called q1.');
    expect(renameProblem(doc, q0, '  ')).toBe('Give the state a name.');
    expect(renameProblem(doc, q0, 'q0')).toBeNull();
    expect(renameState(doc, q0, 'q1')).toBe(doc);
    expect(renameState(doc, q0, 'q0')).toBe(doc);
    expect(renameState(doc, q0, ' even ').states[0].name).toBe('even');
  });

  it('keeps at most one initial state', () => {
    const { doc, q0, q1 } = pair();
    expect(setInitial(doc, q1).states.map((s) => s.initial)).toEqual([false, true]);
    expect(setInitial(doc, null).states.map((s) => s.initial)).toEqual([false, false]);
    expect(setInitial(doc, q0)).toBe(doc);
    expect(setInitial(doc, 'nothing')).toBe(doc);
  });

  it('marks accepting states', () => {
    const { doc, q1 } = pair();
    const marked = setAccepting(doc, q1, true);
    expect(marked.states.map((s) => s.accepting)).toEqual([false, true]);
    expect(setAccepting(marked, q1, true)).toBe(marked);
  });

  it('tells a missing output from ε', () => {
    const { doc, id } = addState(graph('moore'), { x: 0, y: 0 });
    if (doc.kind !== 'moore') throw new Error('kind changed');
    expect('output' in doc.states[0]).toBe(false);
    const empty = setOutput(doc, id, '');
    expect(empty.states[0].output).toBe('');
    expect(setOutput(empty, id, '')).toBe(empty);
    expect('output' in setOutput(empty, id, undefined).states[0]).toBe(false);
    expect(setOutput(doc, id, undefined)).toBe(doc);
  });
});

describe('editing transitions', () => {
  it('adds labels to the transition that is already there', () => {
    const { doc, q0, q1, t } = pair();
    const more = connect(doc, q0, q1, [{ read: 'a' }, { read: 'b' }, { read: 'b' }]);
    expect(more.id).toBe(t);
    expect(more.doc.transitions).toEqual([
      { id: t, from: q0, to: q1, labels: [{ read: 'a' }, { read: 'b' }] },
    ]);
    expect(connect(doc, q0, q1, [{ read: 'a' }]).doc).toBe(doc);
    expect(connect(doc, q1, q0, [{ read: 'a' }]).doc.transitions).toHaveLength(2);
  });

  it('makes no transition without labels or without its states', () => {
    const { doc, q0, q1 } = pair();
    expect(connect(doc, q1, q0, []).doc).toBe(doc);
    expect(connect(doc, q0, 'nothing', [{ read: 'a' }]).doc).toBe(doc);
  });

  it('replaces labels; none removes the transition', () => {
    const { doc, t } = pair();
    const changed = setLabels(doc, t, [{ read: 'b' }, { read: 'b' }]);
    expect(changed.transitions[0].labels).toEqual([{ read: 'b' }]);
    expect(setLabels(doc, t, [{ read: 'a' }])).toBe(doc);
    expect(setLabels(doc, t, []).transitions).toEqual([]);
  });
});

describe('editing the rest', () => {
  it('removes a state with its transitions and nothing else', () => {
    const { doc, q0, q1 } = pair();
    const noted = addNote(doc, { x: 1, y: 2 }, 'why');
    const left = removeItems(noted.doc, new Set([q0]));
    expect(left.states.map((s) => s.id)).toEqual([q1]);
    expect(left.transitions).toEqual([]);
    expect(left.notes).toHaveLength(1);
    expect(removeItems(left, new Set([noted.id])).notes).toEqual([]);
    expect(removeItems(doc, new Set(['nothing']))).toBe(doc);
  });

  it('moves states and notes', () => {
    const { doc, q0 } = pair();
    const noted = addNote(doc, { x: 1, y: 2 });
    expect(noted.doc.notes[0]).toEqual({ id: noted.id, x: 1, y: 2, text: '' });
    const moved = moveItems(
      noted.doc,
      new Map([
        [q0, { x: 9, y: 9 }],
        [noted.id, { x: 7, y: 7 }],
      ]),
    );
    expect(moved.states[0]).toMatchObject({ x: 9, y: 9 });
    expect(moved.states[1]).toBe(noted.doc.states[1]);
    expect(moved.notes[0]).toMatchObject({ x: 7, y: 7 });
    expect(moveItems(doc, new Map([[q0, { x: 0, y: 0 }]]))).toBe(doc);
  });

  it('moving a Moore state keeps its output', () => {
    const { doc, id } = addState(graph('moore'), { x: 0, y: 0 });
    if (doc.kind !== 'moore') throw new Error('kind changed');
    const moved = moveItems(setOutput(doc, id, '1'), new Map([[id, { x: 5, y: 6 }]]));
    expect(moved.states).toEqual([{ ...moved.states[0], x: 5, y: 6, output: '1' }]);
  });

  it('writes notes', () => {
    const { doc, id } = addNote(graph('fa'), { x: 0, y: 0 }, 'one');
    expect(setNoteText(doc, id, 'two').notes[0].text).toBe('two');
    expect(setNoteText(doc, id, 'one')).toBe(doc);
  });

  it('arranges states and keeps everything else', () => {
    const { doc } = pair();
    const drawn = addNote(doc, { x: 3, y: 3 }, 'here').doc;
    for (const algorithm of ['circular', 'hierarchical', 'force'] as const) {
      const arranged = arrange(drawn, algorithm);
      expect(arranged.states.map((s) => s.id)).toEqual(drawn.states.map((s) => s.id));
      expect(arranged.transitions).toBe(drawn.transitions);
      expect(arranged.notes).toBe(drawn.notes);
      expect(arrange(arranged, 'circular')).toEqual(arrange(drawn, 'circular'));
    }
    const circle = arrange(drawn, 'circular');
    expect(arrange(circle, 'circular')).toBe(circle);
  });

  it('keeps test words', () => {
    const tests = [{ id: '1', input: 'ab', expected: 'accept' as const }];
    expect(setTests(graph('fa'), tests).tests).toEqual(tests);
    const regex = createDocument('regex');
    if (regex.kind !== 'regex') throw new Error('kind changed');
    expect(setTests(regex, tests).tests).toEqual(tests);
  });
});

describe('invariants', () => {
  it.each(KINDS)('%s: hold after 500 random edits', (kind) => {
    const next = rng(KINDS.indexOf(kind) + 1);
    const tapes = kind === 'tm' ? 2 : 1;
    let doc = graph(kind, tapes);
    const some = <T>(items: readonly T[]): T | undefined =>
      items[Math.floor(next() * items.length)];
    const state = (): string => some(doc.states)?.id ?? 'nothing';
    const point = (): { x: number; y: number } => ({ x: next() * 900, y: next() * 600 });
    const labels = (): ReturnType<typeof randomLabel>[] =>
      Array.from({ length: Math.floor(next() * 3) }, () => randomLabel(next, kind, tapes));
    const edits: (() => GraphDocument)[] = [
      (): GraphDocument => addState(doc, point()).doc,
      (): GraphDocument => addState(doc, point()).doc,
      (): GraphDocument => connect(doc, state(), state(), labels()).doc,
      (): GraphDocument => connect(doc, state(), state(), labels()).doc,
      (): GraphDocument => connect(doc, state(), state(), labels()).doc,
      (): GraphDocument =>
        setLabels(doc, some<{ id: string }>(doc.transitions)?.id ?? 'nothing', labels()),
      (): GraphDocument => renameState(doc, state(), `q${Math.floor(next() * 9).toString()}`),
      (): GraphDocument => setInitial(doc, next() < 0.2 ? null : state()),
      (): GraphDocument => setAccepting(doc, state(), next() < 0.5),
      (): GraphDocument =>
        doc.kind === 'moore' ? setOutput(doc, state(), some(['', '1', undefined])) : doc,
      (): GraphDocument => addNote(doc, point(), 'note').doc,
      (): GraphDocument => moveItems(doc, new Map([[state(), point()]])),
      (): GraphDocument => {
        const items: { id: string }[] = [...doc.states, ...doc.transitions, ...doc.notes];
        return removeItems(doc, new Set([some(items)?.id ?? 'nothing']));
      },
      (): GraphDocument =>
        arrange(doc, some(['circular', 'hierarchical', 'force'] as const) ?? 'circular'),
    ];
    let most = 0;
    for (let i = 0; i < 500; i++) {
      doc = freeze(some(edits)?.() ?? doc);
      expect(broken(doc)).toEqual([]);
      most = Math.max(most, doc.transitions.length);
    }
    expect(most).toBeGreaterThan(5);
    const kept: TcDocument = doc;
    expect(kept.kind).toBe(kind);
  });
});

describe('setTapes', () => {
  const two = machine('tm', '>q0', ['q0 q0 0, 1; 1, □, R, L | 0, 0; 1, □, R, L'], 2) as TmDocument;

  it('gives every transition a blank and S for a new tape', () => {
    const three = setTapes(two, 3);
    expect(three.tapes).toBe(3);
    expect(formatLabels('tm', three.transitions[0].labels)).toBe(
      '0, 1, □; 1, □, □, R, L, S\n0, 0, □; 1, □, □, R, L, S',
    );
  });

  it('removes the last tape, and labels that became the same', () => {
    expect(formatLabels('tm', setTapes(two, 1).transitions[0].labels)).toBe('0; 1, R');
  });

  it('changes nothing for the same number', () => {
    expect(setTapes(two, 2)).toBe(two);
  });
});
