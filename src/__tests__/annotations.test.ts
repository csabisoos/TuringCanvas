import { describe, it, expect, beforeEach } from 'vitest';
import { readJson, serializeDocument } from '../core/io/json';
import { undo, useDocumentStore } from '../store/documentStore';
import { useAutomataStore } from '../store/useAutomataStore';
import { openGraph } from './helpers/openGraph';

describe('Canvas Annotations & Sticky Notes (Task 10.3)', () => {
  beforeEach(() => {
    openGraph('fa');
  });

  it('adds an annotation note to the canvas', () => {
    const { addAnnotation } = useAutomataStore.getState();
    addAnnotation({ x: 150, y: 200 }, 'Invariant: q0 is even');

    const state = useAutomataStore.getState();
    expect(state.annotations).toHaveLength(1);
    expect(state.annotations[0]?.text).toBe('Invariant: q0 is even');
    expect(state.annotations[0]?.position).toEqual({ x: 150, y: 200 });
  });

  it('updates the text of a note, which can be undone', () => {
    const { addAnnotation, updateAnnotation } = useAutomataStore.getState();
    addAnnotation({ x: 0, y: 0 }, 'Initial Note');

    const id = useAutomataStore.getState().annotations[0]?.id;
    if (!id) throw new Error('Annotation ID missing');

    updateAnnotation(id, 'Updated Note');

    expect(useAutomataStore.getState().annotations[0]?.text).toBe('Updated Note');
    undo();
    expect(useAutomataStore.getState().annotations[0]?.text).toBe('Initial Note');
  });

  it('deletes an annotation note', () => {
    const { addAnnotation, deleteAnnotation } = useAutomataStore.getState();
    addAnnotation({ x: 0, y: 0 }, 'To delete');

    const id = useAutomataStore.getState().annotations[0]?.id;
    if (!id) throw new Error('Annotation ID missing');

    deleteAnnotation(id);
    expect(useAutomataStore.getState().annotations).toHaveLength(0);
  });

  it('preserves annotations across saving and opening', () => {
    useAutomataStore.getState().addAnnotation({ x: 50, y: 80 }, 'Persistent Note');
    const { doc } = useDocumentStore.getState();
    if (!doc) throw new Error('no document');

    const result = readJson(serializeDocument(doc), 'notes');
    expect(result).toMatchObject({
      status: 'ok',
      doc: { notes: [{ x: 50, y: 80, text: 'Persistent Note' }] },
    });
  });
});
