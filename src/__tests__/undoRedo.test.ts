import { describe, it, expect, beforeEach } from 'vitest';
import { redo, undo, useDocumentStore } from '../store/documentStore';
import { useAutomataStore } from '../store/useAutomataStore';
import { addEdge, addNode, openGraph } from './helpers/openGraph';

const history = (): ReturnType<typeof useDocumentStore.getState> => useDocumentStore.getState();
const getState = (): ReturnType<typeof useAutomataStore.getState> => useAutomataStore.getState();

describe('Undo / Redo History Stack', () => {
  beforeEach(() => {
    openGraph('fa');
  });

  it('initialises with empty past and future stacks', () => {
    expect(history().past).toHaveLength(0);
    expect(history().future).toHaveLength(0);
    expect(history().past.length > 0).toBe(false);
    expect(history().future.length > 0).toBe(false);
  });

  it('records history when adding a node and undos correctly', () => {
    addNode({
      id: 'q0',
      position: { x: 0, y: 0 },
      label: 'q0',
      isInitial: true,
      isAccepting: false,
    });
    expect(getState().nodes).toHaveLength(1);
    expect(history().past.length > 0).toBe(true);
    expect(history().future.length > 0).toBe(false);

    undo();
    expect(getState().nodes).toHaveLength(0);
    expect(history().past.length > 0).toBe(false);
    expect(history().future.length > 0).toBe(true);

    redo();
    expect(getState().nodes).toHaveLength(1);
    expect(getState().nodes[0].id).toBe('q0');
    expect(history().past.length > 0).toBe(true);
    expect(history().future.length > 0).toBe(false);
  });

  it('supports sequential undos and redos across multiple graph edits', () => {
    // 1. Add q0
    addNode({
      id: 'q0',
      position: { x: 0, y: 0 },
      label: 'q0',
      isInitial: true,
      isAccepting: false,
    });
    // 2. Add q1
    addNode({
      id: 'q1',
      position: { x: 100, y: 0 },
      label: 'q1',
      isInitial: false,
      isAccepting: true,
    });
    // 3. Add edge e0
    addEdge({ id: 'e0', source: 'q0', target: 'q1', symbols: ['a'] });

    expect(getState().nodes).toHaveLength(2);
    expect(getState().edges).toHaveLength(1);

    // Undo 3: edge removed
    undo();
    expect(getState().edges).toHaveLength(0);
    expect(getState().nodes).toHaveLength(2);

    // Undo 2: q1 removed
    undo();
    expect(getState().nodes).toHaveLength(1);
    expect(getState().nodes[0].id).toBe('q0');

    // Undo 1: q0 removed
    undo();
    expect(getState().nodes).toHaveLength(0);
    expect(history().past.length > 0).toBe(false);

    // Redo 1 & 2
    redo();
    expect(getState().nodes).toHaveLength(1);
    redo();
    expect(getState().nodes).toHaveLength(2);
    redo();
    expect(getState().edges).toHaveLength(1);
  });

  it('clears future stack when a new mutation occurs after undo', () => {
    addNode({
      id: 'q0',
      position: { x: 0, y: 0 },
      label: 'q0',
      isInitial: true,
      isAccepting: false,
    });
    addNode({
      id: 'q1',
      position: { x: 100, y: 0 },
      label: 'q1',
      isInitial: false,
      isAccepting: false,
    });
    undo(); // nodes = [q0], future has [q0, q1]
    expect(history().future.length > 0).toBe(true);

    // New action
    addNode({
      id: 'q2',
      position: { x: 200, y: 0 },
      label: 'q2',
      isInitial: false,
      isAccepting: true,
    });
    expect(history().future.length > 0).toBe(false);
    expect(history().future).toHaveLength(0);
    expect(getState().nodes.map((n) => n.id)).toEqual(['q0', 'q2']);
  });

  it('caps history stack at 100 entries', () => {
    for (let i = 0; i < 120; i++) {
      addNode({
        id: `q${i.toString()}`,
        position: { x: i * 10, y: 0 },
        label: `q${i.toString()}`,
        isInitial: false,
        isAccepting: false,
      });
    }
    expect(history().past).toHaveLength(100);
  });
});
