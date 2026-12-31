import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openGraph } from '../../__tests__/helpers/openGraph';
import { connect, createDocument, setOutput } from '../../core/model/edit';
import type { GraphDocument, MooreDocument } from '../../types/document';
import type { AutomataNode } from '../../types/ui';
import { discardEdits, editGraph, openDocument, undo, useDocumentStore } from '../documentStore';
import { useAutomataStore } from '../useAutomataStore';

const app = (): ReturnType<typeof useAutomataStore.getState> => useAutomataStore.getState();
const doc = (): GraphDocument => useDocumentStore.getState().doc as GraphDocument;
const node = (id: string, label = id): AutomataNode => ({
  id,
  label,
  position: { x: 0, y: 0 },
  isInitial: id === 'q0',
  isAccepting: false,
});

describe('the store of the interface', () => {
  beforeEach(() => {
    localStorage.clear();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    discardEdits();
  });

  it('completes and converts finite automata only', () => {
    let tm = createDocument('tm', { tapes: 2 }) as GraphDocument;
    tm = { ...tm, states: [{ id: 'q0', name: 'q0', x: 0, y: 0, initial: true, accepting: false }] };
    const label = { read: ['a', '□'], write: ['a', 'a'], move: ['R', 'R'] };
    tm = connect(tm, 'q0', 'q0', [label as never]).doc;
    openDocument(tm, null);
    app().completeDFAWithTrap();
    app().applyConvertedDFA([node('q0')], []);
    expect(doc()).toEqual(tm);
  });

  it('keeps a Moore state whose name has a slash when its text is confirmed', () => {
    openGraph('moore', [{ ...node('q0', 'a/b'), mooreOutput: '1' }, node('q1', 'c/d')]);
    const before = doc();
    expect(app().setStateText('q0', 'a/b / 1')).toBeNull();
    expect(app().setStateText('q1', 'c/d')).toBeNull();
    expect(doc()).toBe(before);
    editGraph((d) => setOutput(d as MooreDocument, 'q0', '') as typeof d);
    expect(app().setStateText('q0', 'a/b / ε')).toBeNull();
    expect(app().setStateText('q0', 'a/b / 2')).toBeNull();
    expect(doc().states[0]).toMatchObject({ name: 'a/b', output: '2' });
  });

  it('joins the typing in a note to one step for undo', () => {
    openGraph('fa', [node('q0')]);
    app().addAnnotation({ x: 0, y: 0 });
    const { id } = doc().notes[0];
    app().updateAnnotation(id, 'l', 'typing 1');
    app().updateAnnotation(id, 'lo', 'typing 1');
    app().updateAnnotation(id, 'lon', 'typing 2');
    undo();
    expect(doc().notes[0].text).toBe('lo');
    undo();
    expect(doc().notes[0].text).toBe('');
  });
});
