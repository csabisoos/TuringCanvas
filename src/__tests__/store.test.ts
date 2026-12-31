import { describe, it, expect, beforeEach } from 'vitest';
import { createDocument } from '../core/model/edit';
import { openDocument, undo, useDocumentStore } from '../store/documentStore';
import { PENDING_ID, useAutomataStore } from '../store/useAutomataStore';
import type { AutomataNode } from '../types/ui';
import { addEdge, addNode, openGraph } from './helpers/openGraph';

// Access the raw store API directly (no React hooks needed).
// Zustand exposes getState/setState on the hook itself.
const getState = (): ReturnType<typeof useAutomataStore.getState> => useAutomataStore.getState();

const node = (id: string, more: Partial<AutomataNode> = {}): AutomataNode => ({
  id,
  position: { x: 0, y: 0 },
  label: id,
  isInitial: false,
  isAccepting: false,
  ...more,
});

describe('useAutomataStore', () => {
  beforeEach(() => {
    localStorage.clear();
    openGraph('fa');
  });

  // ─── addNode ──────────────────────────────────────────────────────────────

  describe('states', () => {
    it('should start with an empty nodes array', () => {
      expect(getState().nodes).toEqual([]);
    });

    it('should add a single node to the store', () => {
      addNode({
        id: 'q0',
        position: { x: 100, y: 200 },
        label: 'q0',
        isInitial: true,
        isAccepting: false,
      });

      const { nodes } = getState();
      expect(nodes).toHaveLength(1);
      expect(nodes[0]).toMatchObject({
        id: 'q0',
        label: 'q0',
        isInitial: true,
        isAccepting: false,
        position: { x: 100, y: 200 },
      });
    });

    it('should add multiple nodes independently', () => {
      addNode({
        id: 'q0',
        position: { x: 0, y: 0 },
        label: 'q0',
        isInitial: true,
        isAccepting: false,
      });
      addNode({
        id: 'q1',
        position: { x: 200, y: 0 },
        label: 'q1',
        isInitial: false,
        isAccepting: true,
      });

      const { nodes } = getState();
      expect(nodes).toHaveLength(2);
      expect(nodes[1].id).toBe('q1');
      expect(nodes[1].isAccepting).toBe(true);
    });
  });

  // ─── addEdge ──────────────────────────────────────────────────────────────

  describe('transitions', () => {
    it('should start with an empty edges array', () => {
      expect(getState().edges).toEqual([]);
    });

    it('should add an edge between two existing nodes', () => {
      addNode({
        id: 'q0',
        position: { x: 0, y: 0 },
        label: 'q0',
        isInitial: true,
        isAccepting: false,
      });
      addNode({
        id: 'q1',
        position: { x: 200, y: 0 },
        label: 'q1',
        isInitial: false,
        isAccepting: true,
      });

      addEdge({ id: 'e0', source: 'q0', target: 'q1', symbols: ['a', 'b'] });

      const { edges } = getState();
      expect(edges).toHaveLength(1);
      expect(edges[0]).toMatchObject({
        id: 'e0',
        source: 'q0',
        target: 'q1',
        symbols: ['a', 'b'],
      });
    });

    it('should support self-loop edges', () => {
      addNode({
        id: 'q0',
        position: { x: 0, y: 0 },
        label: 'q0',
        isInitial: true,
        isAccepting: false,
      });

      addEdge({ id: 'e0', source: 'q0', target: 'q0', symbols: ['ε'] });

      expect(getState().edges[0].source).toBe('q0');
      expect(getState().edges[0].target).toBe('q0');
    });

    it('joins parallel transitions into one with several labels', () => {
      openGraph('fa', [node('q0'), node('q1')]);
      addEdge({ id: 'e0', source: 'q0', target: 'q1', symbols: ['a'] });
      addEdge({ id: 'e1', source: 'q0', target: 'q1', symbols: ['b', 'a'] });
      addEdge({ id: 'e2', source: 'q1', target: 'q0', symbols: ['b'] });

      expect(getState().edges).toMatchObject([
        { id: 'e0', symbols: ['a', 'b'] },
        { id: 'e2', symbols: ['b'] },
      ]);
    });
  });

  // ─── addTransition ────────────────────────────────────────────────────────

  describe('addTransition', () => {
    beforeEach(() => {
      addNode({
        id: 'q0',
        position: { x: 0, y: 0 },
        label: 'q0',
        isInitial: true,
        isAccepting: false,
      });
      addNode({
        id: 'q1',
        position: { x: 200, y: 0 },
        label: 'q1',
        isInitial: false,
        isAccepting: true,
      });
    });

    it('should create an edge with source and target set correctly', () => {
      getState().addTransition('q0', 'q1');

      const { edges } = getState();
      expect(edges).toHaveLength(1);
      expect(edges[0].source).toBe('q0');
      expect(edges[0].target).toBe('q1');
    });

    it('starts with ε in a finite automaton', () => {
      getState().addTransition('q0', 'q1');

      expect(getState().edges[0].symbols).toEqual(['ε']);
    });

    it.each([
      ['pda', 'a, Z; aZ'],
      ['tm', 'a; b, R'],
      ['mealy', '0/1'],
      ['moore', '0'],
    ] as const)('asks for the label first in the kind %s', (kind, label) => {
      openGraph(kind, [node('q0'), node('q1')]);
      getState().addTransition('q0', 'q1');
      expect(getState().edges).toEqual([]);
      expect(getState().pendingTransition).toEqual({ source: 'q0', target: 'q1' });

      expect(getState().setEdgeText(PENDING_ID, ';;')).toEqual(expect.any(String));
      expect(getState().edges).toEqual([]);
      expect(getState().setEdgeText(PENDING_ID, label)).toBeNull();
      expect(getState().edges).toMatchObject([{ source: 'q0', target: 'q1', symbols: [label] }]);
      expect(getState().pendingTransition).toBeNull();
    });

    it('forgets the unfinished transition when it is cancelled', () => {
      openGraph('pda', [node('q0')]);
      getState().addTransition('q0', 'q0');
      getState().cancelTransition();
      expect(getState().pendingTransition).toBeNull();
      expect(useDocumentStore.getState().past).toEqual([]);
    });

    it('should assign a unique id (non-empty string) to each transition', () => {
      getState().addTransition('q0', 'q1');
      getState().addTransition('q1', 'q0');

      const { edges } = getState();
      expect(edges).toHaveLength(2);
      expect(edges[0].id).toBeTruthy();
      expect(edges[1].id).toBeTruthy();
      expect(edges[0].id).not.toBe(edges[1].id);
    });

    it('should support self-loop transitions', () => {
      getState().addTransition('q0', 'q0');

      const edge = getState().edges[0];
      expect(edge.source).toBe('q0');
      expect(edge.target).toBe('q0');
    });
  });

  describe('clearDrawing', () => {
    it('can be undone', () => {
      openGraph('fa', [node('q0')], [{ id: 'e0', source: 'q0', target: 'q0', symbols: ['a'] }]);
      getState().addAnnotation({ x: 1, y: 2 }, 'note');

      getState().clearDrawing();
      expect(getState()).toMatchObject({ nodes: [], edges: [], annotations: [] });

      undo();
      expect(getState().nodes).toHaveLength(1);
      expect(getState().edges).toHaveLength(1);
      expect(getState().annotations).toHaveLength(1);
    });
  });

  describe('setStateText', () => {
    it('renames a state, but not to a name that is taken or empty', () => {
      openGraph('fa', [node('q0'), node('q1')]);
      expect(getState().setStateText('q0', ' even ')).toBeNull();
      expect(getState().setStateText('q1', 'even')).toBe('Another state is already called even.');
      expect(getState().setStateText('q1', ' ')).toBe('Give the state a name.');
      expect(getState().nodes.map((n) => n.label)).toEqual(['even', 'q1']);
    });

    it('sets name and output of a Moore state in one step', () => {
      openGraph('moore', [node('q0')]);
      expect(getState().setStateText('q0', 'odd / 1')).toBeNull();
      expect(getState().nodes[0]).toMatchObject({ label: 'odd', mooreOutput: '1' });
      undo();
      expect(getState().nodes[0]).toEqual(node('q0'));
    });
  });

  describe('the open document', () => {
    it('is what the canvas shows', () => {
      openGraph('pda', [node('q0', { isInitial: true })]);
      expect(getState()).toMatchObject({ machineType: 'pda', nodes: [{ id: 'q0' }] });
      openGraph('mealy');
      expect(getState()).toMatchObject({ machineType: 'mealy', nodes: [] });
    });

    it('starts empty for every kind of machine', () => {
      for (const type of ['fa', 'pda', 'tm', 'mtm', 'mealy', 'moore'] as const) {
        const [kind, tapes] = type === 'mtm' ? (['tm', 2] as const) : ([type, 1] as const);
        openDocument(createDocument(kind, { tapes }), null);
        expect(getState()).toMatchObject({ machineType: type, nodes: [] });
      }
      expect(useDocumentStore.getState().doc?.kind).toBe('moore');
    });

    it('ends a run and forgets removed selections when the drawing changes', () => {
      openGraph('fa', [node('q0', { isInitial: true }), node('q1')]);
      getState().startSimulation('');
      getState().setSelectedElements(['q0', 'q1'], []);
      getState().markAccepting('q0');
      expect(getState().currentStepIndex).toBe(-1);
      getState().setSelectedElements(['q0', 'q1'], []);
      undo();
      expect(getState().selectedNodeIds).toEqual(['q0', 'q1']);
      getState().deleteSelected(['q0'], []);
      expect(getState().selectedNodeIds).toEqual(['q1']);
    });
  });

  // ─── setSelectedElements ──────────────────────────────────────────────────

  describe('setSelectedElements', () => {
    it('should initialise with empty selection', () => {
      expect(getState().selectedNodeIds).toEqual([]);
      expect(getState().selectedEdgeIds).toEqual([]);
    });

    it('should store the given node and edge id arrays', () => {
      getState().setSelectedElements(['q0', 'q1'], ['e0']);

      expect(getState().selectedNodeIds).toEqual(['q0', 'q1']);
      expect(getState().selectedEdgeIds).toEqual(['e0']);
    });

    it('should replace the previous selection on subsequent calls', () => {
      getState().setSelectedElements(['q0'], []);
      getState().setSelectedElements(['q1'], ['e1']);

      expect(getState().selectedNodeIds).toEqual(['q1']);
      expect(getState().selectedEdgeIds).toEqual(['e1']);
    });

    it('should accept empty arrays to clear the selection', () => {
      getState().setSelectedElements(['q0'], ['e0']);
      getState().setSelectedElements([], []);

      expect(getState().selectedNodeIds).toEqual([]);
      expect(getState().selectedEdgeIds).toEqual([]);
    });

    it('should be empty after opening another file', () => {
      getState().setSelectedElements(['q0'], ['e0']);
      openGraph('fa');

      expect(getState().selectedNodeIds).toEqual([]);
      expect(getState().selectedEdgeIds).toEqual([]);
    });
  });

  // ─── editorTool ───────────────────────────────────────────────────────────

  describe('editorTool', () => {
    it('should default to "select"', () => {
      expect(getState().editorTool).toBe('select');
    });

    it('should switch to "connect" when set', () => {
      getState().setEditorTool('connect');

      expect(getState().editorTool).toBe('connect');
    });

    it('should switch back to "select"', () => {
      getState().setEditorTool('connect');
      getState().setEditorTool('select');

      expect(getState().editorTool).toBe('select');
    });

    it('should be "select" after opening another file', () => {
      getState().setEditorTool('connect');
      openGraph('fa');

      expect(getState().editorTool).toBe('select');
    });
  });

  // ─── deleteSelected (store-driven) ────────────────────────────────────────

  describe('deleteSelected (store-driven)', () => {
    beforeEach(() => {
      addNode({
        id: 'q0',
        position: { x: 0, y: 0 },
        label: 'q0',
        isInitial: true,
        isAccepting: false,
      });
      addNode({
        id: 'q1',
        position: { x: 200, y: 0 },
        label: 'q1',
        isInitial: false,
        isAccepting: true,
      });
      addEdge({ id: 'e0', source: 'q0', target: 'q1', symbols: ['a'] });
    });

    it('should remove the node identified by selectedNodeIds', () => {
      getState().setSelectedElements(['q0'], []);
      getState().deleteSelected(getState().selectedNodeIds, getState().selectedEdgeIds);

      const { nodes } = getState();
      expect(nodes).toHaveLength(1);
      expect(nodes[0].id).toBe('q1');
    });

    it('should remove the edge identified by selectedEdgeIds', () => {
      getState().setSelectedElements([], ['e0']);
      getState().deleteSelected(getState().selectedNodeIds, getState().selectedEdgeIds);

      expect(getState().edges).toHaveLength(0);
    });

    it('should remove both nodes and edges when both are selected', () => {
      getState().setSelectedElements(['q1'], ['e0']);
      getState().deleteSelected(getState().selectedNodeIds, getState().selectedEdgeIds);

      expect(getState().nodes).toHaveLength(1);
      expect(getState().edges).toHaveLength(0);
    });

    it('should be a no-op when selection is empty', () => {
      getState().setSelectedElements([], []);
      getState().deleteSelected(getState().selectedNodeIds, getState().selectedEdgeIds);

      expect(getState().nodes).toHaveLength(2);
      expect(getState().edges).toHaveLength(1);
    });

    it('should clear selectedNodeIds and selectedEdgeIds after deletion', () => {
      getState().setSelectedElements(['q0'], ['e0']);
      getState().deleteSelected(getState().selectedNodeIds, getState().selectedEdgeIds);

      expect(getState().selectedNodeIds).toEqual([]);
      expect(getState().selectedEdgeIds).toEqual([]);
    });
  });

  // ─── canvas changes (React Flow events) ───────────────────────────────────

  describe('canvas changes', () => {
    const position = (x: number, y: number): { x: number; y: number } => ({ x, y });

    beforeEach(() => {
      openGraph('moore');
      addNode({
        id: 'a',
        position: position(0, 0),
        label: 'q0',
        isInitial: true,
        isAccepting: false,
        mooreOutput: '1',
      });
      addNode({
        id: 'b',
        position: position(200, 0),
        label: 'q1',
        isInitial: false,
        isAccepting: false,
      });
      addEdge({ id: 'loop', source: 'a', target: 'a', symbols: ['0'] });
      addEdge({ id: 'in', source: 'b', target: 'a', symbols: ['0'] });
      addEdge({ id: 'other', source: 'b', target: 'b', symbols: ['1'] });
    });

    it('undoes a drawn transition without touching the states', () => {
      const { nodes, edges, onConnect, setEdgeText } = getState();
      onConnect({ source: 'a', target: 'b', sourceHandle: 'source', targetHandle: 'target' });
      setEdgeText(PENDING_ID, '1');
      expect(getState().edges).toHaveLength(4);
      undo();
      expect(getState().edges).toEqual(edges);
      expect(getState().nodes).toEqual(nodes);
    });

    it('select changes update the selection', () => {
      getState().onNodesChange([{ type: 'select', id: 'a', selected: true }]);
      expect(getState().selectedNodeIds).toEqual(['a']);
      getState().onEdgesChange([{ type: 'select', id: 'in', selected: true }]);
      expect(getState().selectedEdgeIds).toEqual(['in']);
      getState().onNodesChange([
        { type: 'select', id: 'a', selected: false },
        { type: 'select', id: 'b', selected: true },
      ]);
      expect(getState().selectedNodeIds).toEqual(['b']);
    });

    it('moving a Moore state keeps its output', () => {
      getState().onNodesChange([
        { type: 'position', id: 'a', position: position(50, 60), dragging: true },
      ]);
      expect(getState().nodes[0]).toMatchObject({ position: { x: 50, y: 60 }, mooreOutput: '1' });
    });

    it('deleting a state deletes its transitions', () => {
      getState().deleteSelected(['a'], []);
      expect(getState().nodes.map((n) => n.id)).toEqual(['b']);
      expect(getState().edges.map((e) => e.id)).toEqual(['other']);
    });

    it('a finished drag can be undone', () => {
      const entries = useDocumentStore.getState().past.length;
      for (const x of [10, 20, 30]) {
        getState().onNodesChange([
          { type: 'position', id: 'a', position: position(x, 0), dragging: true },
        ]);
      }
      getState().onNodesChange([
        { type: 'position', id: 'a', position: position(30, 0), dragging: false },
      ]);
      expect(useDocumentStore.getState().past).toHaveLength(entries + 1);
      undo();
      expect(getState().nodes[0].position).toEqual({ x: 0, y: 0 });
    });

    it('notes move', () => {
      getState().addAnnotation(position(5, 5), 'even number of a');
      const id = getState().annotations[0].id;
      getState().onNodesChange([
        { type: 'position', id, position: position(70, 80), dragging: true },
      ]);
      expect(getState().annotations[0]).toMatchObject({
        position: { x: 70, y: 80 },
        text: 'even number of a',
      });
    });
  });
});
