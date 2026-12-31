import { readJson, serializeDocument } from '../../io/json';
import { describe, expect, it } from 'vitest';
import { randomLabel, rng } from '../../../__tests__/helpers/random';
import type { AutomataEdge, AutomataNode } from '../../../types/ui';
import type { GraphDocument, GraphKind } from '../../../types/document';
import { fromLegacyGraph, toLegacyGraph } from '../adapters';
import { addNote, addState, connect, createDocument, setAccepting, setOutput } from '../edit';

const node = (id: string, more: Partial<AutomataNode> = {}): AutomataNode => ({
  id,
  label: `q${id}`,
  position: { x: Number(id) * 100, y: 0 },
  isInitial: false,
  isAccepting: false,
  ...more,
});
const edge = (id: string, source: string, target: string, symbols: string[]): AutomataEdge => ({
  id,
  source,
  target,
  symbols,
});

function random(kind: GraphKind, seed: number): GraphDocument {
  const next = rng(seed);
  const tapes = kind === 'tm' ? 1 + (seed % 3) : 1;
  let doc = createDocument(kind, { tapes }) as GraphDocument;
  for (let i = 0; i < 4; i++) doc = addState(doc, { x: i * 150, y: i * 10 }).doc;
  doc = setAccepting(doc, doc.states[2].id, true);
  if (doc.kind === 'moore') doc = setOutput(doc, doc.states[0].id, '');
  if (doc.kind === 'moore') doc = setOutput(doc, doc.states[1].id, '1');
  for (let i = 0; i < 8; i++) {
    const from = doc.states[Math.floor(next() * 4)].id;
    const to = doc.states[Math.floor(next() * 4)].id;
    doc = connect(doc, from, to, [randomLabel(next, kind, tapes)]).doc;
  }
  return addNote(doc, { x: 5, y: 5 }, 'a note').doc;
}

describe('adapters for the existing algorithms', () => {
  it('writes ε as a letter', () => {
    let doc = createDocument('fa') as GraphDocument;
    doc = addState(doc, { x: 1, y: 2 }).doc;
    const id = doc.states[0].id;
    doc = connect(doc, id, id, [{ read: '' }, { read: 'a' }]).doc;
    expect(toLegacyGraph(doc)).toEqual({
      nodes: [{ id, label: 'q0', position: { x: 1, y: 2 }, isInitial: true, isAccepting: false }],
      edges: [{ id: doc.transitions[0].id, source: id, target: id, symbols: ['ε', 'a'] }],
      annotations: [],
    });
  });

  it.each(['fa', 'pda', 'tm', 'mealy', 'moore'] as const)('%s: there and back', (kind) => {
    for (let seed = 1; seed <= 20; seed++) {
      const doc = random(kind, seed);
      const back = fromLegacyGraph(kind, toLegacyGraph(doc), {
        name: doc.name,
        tapes: doc.kind === 'tm' ? doc.tapes : 1,
      });
      expect(back.unreadable).toBe(0);
      expect({ ...back.doc, id: doc.id }).toEqual(doc);
    }
  });

  it('gives notes with the same id new ones', () => {
    const position = { x: 0, y: 0 };
    const annotations = ['one', 'two'].map((text) => ({ id: 'k', text, position }));
    const { doc } = fromLegacyGraph('fa', { nodes: [], edges: [], annotations });
    expect(doc.notes.map((n) => n.text)).toEqual(['one', 'two']);
    expect(readJson(serializeDocument(doc), 'x')).toMatchObject({ status: 'ok' });
  });

  it('merges parallel transitions and drops loose ends', () => {
    const { doc, unreadable } = fromLegacyGraph('fa', {
      nodes: [node('0', { isInitial: true }), node('1', { isInitial: true })],
      edges: [
        edge('a', '0', '1', ['x']),
        edge('b', '0', '1', ['x', 'y']),
        edge('c', '0', '7', ['z']),
        edge('d', '1', '0', []),
      ],
    });
    expect(unreadable).toBe(0);
    expect(doc.transitions).toEqual([
      { id: 'a', from: '0', to: '1', labels: [{ read: 'x' }, { read: 'y' }] },
    ]);
    expect(doc.states.map((s) => s.initial)).toEqual([true, false]);
  });

  it('keeps labels it cannot read as notes', () => {
    const { doc, unreadable } = fromLegacyGraph('tm', {
      nodes: [node('0'), node('1')],
      edges: [edge('a', '0', '1', ['ε', '0; 1, R'])],
    });
    expect(unreadable).toBe(1);
    expect(doc.transitions[0].labels).toEqual([{ read: ['0'], write: ['1'], move: ['R'] }]);
    expect(doc.notes.map((n) => n.text)).toEqual(['q0 → q1: "ε"']);
  });
});
