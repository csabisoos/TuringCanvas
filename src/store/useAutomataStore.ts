import { create } from 'zustand';
import type { NodeChange, EdgeChange, Connection } from '@xyflow/react';
import type { GraphDocument, TcDocument } from '../types/document';
import type { AutomataNode, AutomataEdge, CanvasAnnotation } from '../types/ui';
import { completeDFA } from '../core/trapStateGenerator';
import { exportToTikZ } from '../core/io/TikZExporter';
import { generateAutomataSVG, exportSVGFile, exportPNGFile } from '../core/io/imageExporter';
import type { LayoutAlgorithm } from '../core/layout/graphLayout';
import { fromLegacyGraph, toLegacyGraph } from '../core/model/adapters';
import {
  addNote,
  arrange,
  connect,
  moveItems,
  removeItems,
  renameProblem,
  renameState,
  setAccepting,
  setInitial,
  setLabels,
  setNoteText,
  setOutput,
} from '../core/model/edit';
import { parseLabels } from '../core/model/labels';
import { edit, editGraph, useDocumentStore } from './documentStore';
import { isGraph } from './sessionStore';

// ── Store types ───────────────────────────────────────────────────────────────

export type MachineType =
  | 'fa' // Finite Automaton (DFA/NFA)
  | 'pda' // Pushdown Automaton
  | 'tm' // Turing Machine
  | 'mtm' // Multi-tape Turing Machine
  | 'mealy' // Mealy Machine
  | 'moore'; // Moore Machine

/**
 * 'select' — default canvas interaction (drag to move/select nodes, no new edges).
 * 'connect' — armed by the Sidebar "Add Transition" toggle; dragging from a
 * handle draws a new transition. Required so automata edges are only ever
 * created intentionally, never as a side effect of repositioning a state.
 */
type EditorTool = 'select' | 'connect';

/** The transition whose label is still being typed; it is not in the document yet. */
export const PENDING_ID = 'pending-transition';

interface AutomataState {
  /** nodes, edges, annotations and machineType only show the open document; see `project`. */
  nodes: AutomataNode[];
  edges: AutomataEdge[];
  pendingTransition: { source: string; target: string } | null;
  editorTool: EditorTool;

  machineType: MachineType | null;

  // ── Selection state ───────────────────────────────────────────────────────
  /** Selected states and notes: the only source of selection, passed to React Flow. */
  selectedNodeIds: string[];
  /** Selected transitions. */
  selectedEdgeIds: string[];

  /** Whether the LaTeX/TikZ export modal is open. */
  isLatexModalOpen: boolean;
  /** Whether the interactive NFA to DFA conversion modal is open. */
  isNfaToDfaModalOpen: boolean;
  /** Whether the DFA minimization modal is open. */
  isMinimizationModalOpen: boolean;
  /** Whether the GNFA state elimination modal is open. */
  isGnfaModalOpen: boolean;
  /** Whether the automata comparison / equivalence modal is open. */
  isCompareModalOpen: boolean;
  /** Whether the CFG <-> PDA conversion modal is open. */
  isCfgPdaModalOpen: boolean;
  /** Generated LaTeX/TikZ code. */
  latexCode: string;
  /** Sticky notes and markdown annotations on the canvas. */
  annotations: CanvasAnnotation[];
}

interface AutomataActions {
  /** Renames a state; 'name / output' for Moore machines. Returns what is wrong, or null. */
  setStateText: (nodeId: string, text: string) => string | null;
  /** Finite automata get an ε transition; for other machines the label is asked for first. */
  addTransition: (source: string, target: string) => void;
  cancelTransition: () => void;
  /** Reads the text of a label field. Returns what is wrong, or null. */
  setEdgeText: (edgeId: string, text: string) => string | null;
  /** Sets the node with `id` as the only initial state (clears others). */
  markInitial: (id: string) => void;
  /** Toggles the accepting status of the node with `id`. */
  markAccepting: (id: string) => void;
  /** Replaces the selection. */
  setSelectedElements: (nodeIds: string[], edgeIds: string[]) => void;
  /** Removes all currently selected nodes and edges from the store, then clears selection. */
  deleteSelected: (nodeIds: string[], edgeIds: string[]) => void;
  /** Removes everything from the canvas. */
  clearDrawing: () => void;
  /** Switches the canvas interaction tool between 'select' and 'connect'. */
  setEditorTool: (tool: EditorTool) => void;
  /** Applies selection and position changes from React Flow. Deleting goes through `deleteSelected`. */
  onNodesChange: (changes: NodeChange[]) => void;
  /** Applies selection changes from React Flow. */
  onEdgesChange: (changes: EdgeChange[]) => void;
  /** Handles a new connection drawn between two handles. */
  onConnect: (connection: Connection) => void;

  /** Completes an incomplete DFA by adding a trap state and all missing transitions. */
  completeDFAWithTrap: () => void;
  /** Automatically arranges nodes on the canvas according to the given algorithm. */
  applyAutoLayout: (algorithm: LayoutAlgorithm) => void;
  /** Sets whether the interactive NFA to DFA modal is open. */
  setNfaToDfaModalOpen: (open: boolean) => void;
  /** Sets whether the DFA minimization modal is open. */
  setMinimizationModalOpen: (open: boolean) => void;
  /** Sets whether the GNFA state elimination modal is open. */
  setGnfaModalOpen: (open: boolean) => void;
  /** Sets whether the automata comparison / equivalence modal is open. */
  setCompareModalOpen: (open: boolean) => void;
  /** Sets whether the CFG <-> PDA conversion modal is open. */
  setCfgPdaModalOpen: (open: boolean) => void;
  /** Adds a canvas sticky note annotation. */
  addAnnotation: (position: { x: number; y: number }, text?: string) => void;
  /** Updates the text of an existing annotation. */
  /** Consecutive calls with the same `merge` are one step for undo. */
  updateAnnotation: (id: string, text: string, merge?: string) => void;
  /** Deletes an annotation from the canvas. */
  deleteAnnotation: (id: string) => void;
  /** Replaces the current canvas with the converted DFA nodes and edges. */
  applyConvertedDFA: (nodes: AutomataNode[], edges: AutomataEdge[]) => void;
  // ── File operations ────────────────────────────────────────────────────────
  /** Exports the current canvas as an image (PNG or SVG). */
  exportImage: (format?: 'png' | 'svg') => void;
  /** Exports the current automaton as LaTeX/TikZ. */
  exportLaTeX: () => void;
  /** Closes the LaTeX export modal. */
  closeLatexModal: () => void;
}

type AutomataStore = AutomataState & AutomataActions;

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Puts states and transitions of the old shape into a finite automaton. */
function withGraph<D extends GraphDocument>(
  doc: D,
  nodes: AutomataNode[],
  edges: AutomataEdge[],
): D {
  if (doc.kind !== 'fa') return doc;
  const { states, transitions } = fromLegacyGraph('fa', { nodes, edges }).doc;
  return { ...doc, states, transitions };
}

const ALL_CLOSED = {
  isNfaToDfaModalOpen: false,
  isMinimizationModalOpen: false,
  isGnfaModalOpen: false,
  isCompareModalOpen: false,
  isCfgPdaModalOpen: false,
} as const;

/** Every finished drag gets a new key, so that each is one step for undo. */
let dragCount = 0;

/** Returns the same array when nothing changed, so subscribers do not render again. */
function applySelection(selected: string[], changes: (NodeChange | EdgeChange)[]): string[] {
  let next = selected;
  for (const change of changes) {
    if (change.type !== 'select' || next.includes(change.id) === change.selected) continue;
    next = change.selected ? [...next, change.id] : next.filter((id) => id !== change.id);
  }
  return next;
}

const INITIAL_STATE: AutomataState = {
  nodes: [],
  edges: [],
  pendingTransition: null,
  editorTool: 'select',
  machineType: null,
  selectedNodeIds: [],
  selectedEdgeIds: [],
  isLatexModalOpen: false,
  ...ALL_CLOSED,
  latexCode: '',
  annotations: [],
};

// ── Store ─────────────────────────────────────────────────────────────────────

export const useAutomataStore = create<AutomataStore>()((set, get) => ({
  ...INITIAL_STATE,

  setStateText: (nodeId, text): string | null => {
    const { doc } = useDocumentStore.getState();
    if (!isGraph(doc)) return null;
    const state = doc.states.find((s) => s.id === nodeId);
    const shown =
      state?.output === undefined ? state?.name : `${state.name} / ${state.output || 'ε'}`;
    // A name may have a slash of its own.
    if (text === shown) return null;
    const slash = doc.kind === 'moore' ? text.lastIndexOf('/') : -1;
    const name = slash < 0 ? text : text.slice(0, slash);
    const problem = renameProblem(doc, nodeId, name);
    if (problem !== null) return problem;
    const renamed = renameState(doc, nodeId, name);
    if (renamed.kind !== 'moore' || slash < 0) {
      edit(() => renamed);
      return null;
    }
    const output = text.slice(slash + 1).trim();
    edit(() => setOutput(renamed, nodeId, /^[ελ]$/.test(output) ? '' : output));
    return null;
  },

  addTransition: (source, target): void => {
    if (useDocumentStore.getState().doc?.kind === 'fa') {
      editGraph((doc) => connect(doc, source, target, [{ read: '' }]).doc);
    } else {
      set({ pendingTransition: { source, target } });
    }
  },

  cancelTransition: (): void => {
    set({ pendingTransition: null });
  },

  setEdgeText: (edgeId, text): string | null => {
    const { doc } = useDocumentStore.getState();
    if (!isGraph(doc)) return null;
    const result = parseLabels(doc.kind, text, doc.kind === 'tm' ? doc.tapes : 1);
    if (!result.ok) return result.error;
    const { pendingTransition } = get();
    if (edgeId !== PENDING_ID) {
      editGraph((d) => setLabels(d, edgeId, result.labels));
    } else if (pendingTransition) {
      const { source, target } = pendingTransition;
      set({ pendingTransition: null });
      editGraph((d) => connect(d, source, target, result.labels).doc);
    }
    return null;
  },

  markInitial: (id): void => {
    editGraph((doc) => setInitial(doc, id));
  },

  markAccepting: (id): void => {
    editGraph((doc) => setAccepting(doc, id, !doc.states.some((s) => s.id === id && s.accepting)));
  },

  setSelectedElements: (nodeIds, edgeIds): void => {
    set({ selectedNodeIds: nodeIds, selectedEdgeIds: edgeIds });
  },

  deleteSelected: (nodeIds, edgeIds): void => {
    editGraph((doc) => removeItems(doc, new Set([...nodeIds, ...edgeIds])));
  },

  clearDrawing: (): void => {
    editGraph((doc) =>
      removeItems(doc, new Set([...doc.states, ...doc.notes].map((item) => item.id))),
    );
  },

  setEditorTool: (tool): void => {
    set({ editorTool: tool });
  },

  onNodesChange: (changes): void => {
    set((state) => ({ selectedNodeIds: applySelection(state.selectedNodeIds, changes) }));
    const moves = new Map<string, { x: number; y: number }>();
    let isDragging = false;
    for (const change of changes) {
      if (change.type !== 'position') continue;
      if (change.position) moves.set(change.id, change.position);
      if (change.dragging) isDragging = true;
    }
    if (moves.size === 0) return;
    editGraph((doc) => moveItems(doc, moves), { merge: `drag ${dragCount.toString()}` });
    if (!isDragging) dragCount++;
  },

  onEdgesChange: (changes): void => {
    set((state) => ({ selectedEdgeIds: applySelection(state.selectedEdgeIds, changes) }));
  },

  onConnect: (connection): void => {
    // React Flow types source/target as `string | null`; bail out if either
    // is absent so we never write a corrupt edge into the store.
    if (!connection.source || !connection.target) return;

    get().addTransition(connection.source, connection.target);
  },

  completeDFAWithTrap: (): void => {
    const completed = completeDFA(get().nodes, get().edges);
    editGraph((doc) => withGraph(doc, completed.nodes, completed.edges));
  },

  applyAutoLayout: (algorithm): void => {
    editGraph((doc) => arrange(doc, algorithm));
  },

  setNfaToDfaModalOpen: (open: boolean): void => {
    set({ isNfaToDfaModalOpen: open });
  },

  setMinimizationModalOpen: (open: boolean): void => {
    set({ isMinimizationModalOpen: open });
  },

  setGnfaModalOpen: (open: boolean): void => {
    set({ isGnfaModalOpen: open });
  },

  setCompareModalOpen: (open: boolean): void => {
    set({ isCompareModalOpen: open });
  },

  setCfgPdaModalOpen: (open: boolean): void => {
    set({ isCfgPdaModalOpen: open });
  },

  addAnnotation: (position, text = ''): void => {
    editGraph((doc) => addNote(doc, position, text).doc);
  },

  updateAnnotation: (id, text, merge): void => {
    editGraph((doc) => setNoteText(doc, id, text), { merge });
  },

  deleteAnnotation: (id): void => {
    editGraph((doc) => removeItems(doc, new Set([id])));
  },

  applyConvertedDFA: (nodes, edges): void => {
    editGraph((doc) => withGraph(doc, nodes, edges));
    set(ALL_CLOSED);
  },

  // ── Exports ──────────────────────────────────────────────────────────────

  exportImage: (format: 'png' | 'svg' = 'png'): void => {
    const { nodes, edges } = get();
    const svg = generateAutomataSVG(nodes, edges);
    if (format === 'svg') {
      exportSVGFile(svg, 'automaton.svg');
    } else {
      void exportPNGFile(svg, 'automaton.png');
    }
  },

  exportLaTeX: (): void => {
    const { nodes, edges } = get();
    const code = exportToTikZ(nodes, edges);
    set({
      latexCode: code,
      isLatexModalOpen: true,
    });
  },

  closeLatexModal: (): void => {
    set({ isLatexModalOpen: false });
  },
}));

/** The document is the truth; this store only shows it to the old interface. */
function project(doc: TcDocument | null): Partial<AutomataState> {
  if (!isGraph(doc)) return { nodes: [], edges: [], annotations: [] };
  return {
    ...toLegacyGraph(doc),
    machineType: doc.kind === 'tm' && doc.tapes > 1 ? 'mtm' : doc.kind,
  };
}

useDocumentStore.subscribe(({ doc, openCount }, before) => {
  if (openCount !== before.openCount) {
    useAutomataStore.setState({
      ...ALL_CLOSED,
      ...project(doc),
      editorTool: 'select',
      pendingTransition: null,
      selectedNodeIds: [],
      selectedEdgeIds: [],
    });
    return;
  }
  if (doc === before.doc) return;
  useAutomataStore.setState((state) => {
    const next = project(doc);
    const kept = new Set(
      [...(next.nodes ?? []), ...(next.annotations ?? []), ...(next.edges ?? [])].map((i) => i.id),
    );
    return {
      ...next,
      selectedNodeIds: state.selectedNodeIds.filter((id) => kept.has(id)),
      selectedEdgeIds: state.selectedEdgeIds.filter((id) => kept.has(id)),
    };
  });
});
