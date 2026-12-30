import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { NodeChange, EdgeChange, Connection } from '@xyflow/react';
import type { AutomataNode, AutomataEdge, CanvasAnnotation, AnnotationColor } from '../types/ui';
import type { FastRunResult, RunOutcome } from '../types/simulation';
import type { TestCase } from '../types/batchTest';
import type { PDASimulationStep } from '../types/pda';
import type { TMStep } from '../types/tm';
import type { TransducerStep } from '../types/transducers';
import { runLegacy } from './legacyRun';
import { completeDFA } from '../core/trapStateGenerator';
import { parseJFF } from '../core/io/JFFParser';
import { serializeJFF } from '../core/io/JFFSerializer';
import { exportToTikZ } from '../core/io/TikZExporter';
import { generateAutomataSVG, exportSVGFile, exportPNGFile } from '../core/io/imageExporter';
import { saveRecentFile } from '../core/io/recentFiles';
import { autoLayout } from '../core/layout/graphLayout';
import type { LayoutAlgorithm } from '../core/layout/graphLayout';

// ── Serialized payload shape ──────────────────────────────────────────────────

interface SerializedGraph {
  nodes: AutomataNode[];
  edges: AutomataEdge[];
  annotations?: CanvasAnnotation[];
}

// ── Store types ───────────────────────────────────────────────────────────────

export type ContentView =
  'dashboard' | 'editor' | 'settings' | 'help' | 'regex' | 'grammar' | 'pumping' | 'lsystem';
export type MachineType =
  | 'fa' // Finite Automaton (DFA/NFA)
  | 'pda' // Pushdown Automaton
  | 'tm' // Turing Machine
  | 'mtm' // Multi-tape Turing Machine
  | 'mealy' // Mealy Machine
  | 'moore' // Moore Machine
  | 'grammar' // Grammar (CFG)
  | 'l-system' // L-System
  | 'regex' // Regular Expression
  | 'cfg-pumping' // Context-Free Pumping Lemma
  | 'reg-pumping'; // Regular Pumping Lemma

type EditorMode = 'edit' | 'simulate';
/**
 * 'select' — default canvas interaction (drag to move/select nodes, no new edges).
 * 'connect' — armed by the Sidebar "Add Transition" toggle; dragging from a
 * handle draws a new transition. Required so automata edges are only ever
 * created intentionally, never as a side effect of repositioning a state.
 */
type EditorTool = 'select' | 'connect';

export interface UserPreferences {
  theme: 'dark' | 'light' | 'system';
  autoSave: boolean;
  showGrid: boolean;
  snapToGrid: boolean;
  animationSpeed: number;
  defaultMachineType: MachineType | null;
  startupView: ContentView;
  fontSize: number;
  edgeCurvature: number;
  handleSize: number;
  debugMode: boolean;
  telemetry: boolean;
}

const DEFAULT_PREFERENCES: UserPreferences = {
  theme: 'dark',
  autoSave: false,
  showGrid: true,
  snapToGrid: true,
  animationSpeed: 1.0,
  defaultMachineType: null,
  startupView: 'dashboard',
  fontSize: 13,
  edgeCurvature: 0.5,
  handleSize: 12,
  debugMode: false,
  telemetry: false,
};

interface AutomataState {
  nodes: AutomataNode[];
  edges: AutomataEdge[];
  editorMode: EditorMode;
  editorTool: EditorTool;

  // ── App navigation state ────────────────────────────────────────────────────
  contentView: ContentView;
  sidebarCollapsed: boolean;
  machineType: MachineType | null;

  // ── Selection state ───────────────────────────────────────────────────────
  /** Selected states and notes: the only source of selection, passed to React Flow. */
  selectedNodeIds: string[];
  /** Selected transitions. */
  selectedEdgeIds: string[];
  /** True between the first and the last change of a drag, so one drag is one history entry. */
  isDragging: boolean;

  // ── Simulation state ──────────────────────────────────────────────────────
  /** The set of node ids currently highlighted as "active" in the simulation. */
  activeNodeIds: Set<string>;
  /**
   * Pre-computed traversal: one Set<string> per input symbol consumed.
   * Index 0 is the initial ε-closure (before any symbol).
   * Index 1..n map to symbols[0..n-1].
   */
  simulationSteps: Set<string>[];
  /** Points into simulationSteps; -1 means "not started". */
  currentStepIndex: number;
  /** Human-readable error set by startSimulation when the graph is invalid. */
  simulationError: string | null;
  /** Set to true/false after the last step is reached; null while in-progress. */
  simulationAccepted: boolean | null;
  /** The engine's verdict for the whole run, known from the start; null when nothing runs. */
  simulationOutcome: RunOutcome | null;
  /** Pushdown Automata simulation steps with stack contents; null for standard FA. */
  pdaSteps: PDASimulationStep[] | null;
  /** Index of the selected non-deterministic configuration branch in current PDA step. */
  selectedPdaConfigIndex: number;
  /** 1-Tape Turing Machine simulation steps with tape ribbon; null for other machines. */
  tmSteps: TMStep[] | null;
  /** Transducer (Mealy / Moore) simulation steps; null for standard FA. */
  transducerSteps: TransducerStep[] | null;
  /** Result of instant fast simulation and trace modal; null when not run. */
  fastRunResult: FastRunResult | null;
  /** Test cases for multiple run batch testing. */
  testCases: TestCase[];
  /** Whether the batch testing modal is open. */
  isBatchModalOpen: boolean;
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
  /** Whether the computation tree visualizer modal is open. */
  isTreeModalOpen: boolean;
  /** Whether the CFG <-> PDA conversion modal is open. */
  isCfgPdaModalOpen: boolean;
  /** Generated LaTeX/TikZ code. */
  latexCode: string;
  /** Undo history stack. */
  past: { nodes: AutomataNode[]; edges: AutomataEdge[] }[];
  /** Redo history stack. */
  future: { nodes: AutomataNode[]; edges: AutomataEdge[] }[];

  /** Sticky notes and markdown annotations on the canvas. */
  annotations: CanvasAnnotation[];

  // ── Preferences ───────────────────────────────────────────────────────────
  preferences: UserPreferences;
}

interface AutomataActions {
  addNode: (node: AutomataNode) => void;
  updateNodeLabel: (nodeId: string, label: string) => void;
  updateMooreOutput: (nodeId: string, output: string) => void;
  addEdge: (edge: AutomataEdge) => void;
  /**
   * Convenience action called by the Sidebar "Add Transition" button.
   * Creates an edge with a default `ε` symbol between `source` and `target`.
   */
  addTransition: (source: string, target: string) => void;
  updateEdgeSymbols: (edgeId: string, symbols: string[]) => void;
  /** Sets the node with `id` as the only initial state (clears others). */
  markInitial: (id: string) => void;
  /** Toggles the accepting status of the node with `id`. */
  markAccepting: (id: string) => void;
  /** Replaces the selection. */
  setSelectedElements: (nodeIds: string[], edgeIds: string[]) => void;
  /** Removes all currently selected nodes and edges from the store, then clears selection. */
  deleteSelected: (nodeIds: string[], edgeIds: string[]) => void;
  clearStore: () => void;
  /** Reverts the last graph action. */
  undo: () => void;
  /** Re-applies the next undone graph action. */
  redo: () => void;
  /** Whether an undo operation is available. */
  canUndo: () => boolean;
  /** Whether a redo operation is available. */
  canRedo: () => boolean;
  /** Switches the editor between 'edit' and 'simulate' modes. */
  setEditorMode: (mode: EditorMode) => void;
  /** Switches the canvas interaction tool between 'select' and 'connect'. */
  setEditorTool: (tool: EditorTool) => void;
  /** Returns a JSON string of the current nodes and edges. */
  serialize: () => string;
  /**
   * Overwrites the store with the graph encoded in `json`.
   * Throws a `TypeError` if the string is not valid JSON or the payload
   * is structurally invalid (missing/wrong-typed `nodes` or `edges` keys).
   * The store is left **unmodified** when an error is thrown.
   */
  deserialize: (json: string) => void;
  /** Applies selection and position changes from React Flow. Deleting goes through `deleteSelected`. */
  onNodesChange: (changes: NodeChange[]) => void;
  /** Applies selection changes from React Flow. */
  onEdgesChange: (changes: EdgeChange[]) => void;
  /**
   * Handles a new connection drawn between two handles.
   * Creates a new `AutomataEdge` with a default `ε` symbol.
   */
  onConnect: (connection: Connection) => void;

  // ── Simulation actions ────────────────────────────────────────────────────
  /**
   * Builds an NFA from the current visual graph, computes the full step-by-step
   * traversal for `input`, and initialises simulation state at step 0
   * (the initial ε-closure, before any symbol is consumed).
   *
   * On success:  activeNodeIds = initial ε-closure, currentStepIndex = 0.
   * On failure:  simulationError is populated, no other state changes.
   */
  startSimulation: (input: string) => void;
  /**
   * Advances the simulation by one step (one input symbol).
   * No-ops if we are already past the last step.
   */
  stepForward: () => void;
  /**
   * Reverts the simulation to the previous step.
   * No-ops if we are at step 0 or not running.
   */
  stepBack: () => void;
  /**
   * Jumps directly to any step index in the active simulation.
   */
  jumpToStep: (stepIndex: number) => void;
  /**
   * Sets the active configuration branch index for PDA simulation.
   */
  setSelectedPdaConfigIndex: (index: number) => void;
  /**
   * Runs an instant fast simulation on the input string and records the execution trace.
   */
  runFastSimulation: (input: string) => void;
  /**
   * Clears the fast simulation result.
   */
  clearFastRun: () => void;

  // ── Batch testing actions ──────────────────────────────────────────────────
  addTestCase: (input: string, expected?: 'accept' | 'reject') => void;
  removeTestCase: (id: string) => void;
  updateTestCase: (id: string, updates: Partial<TestCase>) => void;
  clearTestCases: () => void;
  runAllTestCases: () => void;
  setBatchModalOpen: (open: boolean) => void;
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
  /** Sets whether the computation tree visualizer modal is open. */
  setTreeModalOpen: (open: boolean) => void;
  /** Sets whether the CFG <-> PDA conversion modal is open. */
  setCfgPdaModalOpen: (open: boolean) => void;
  /** Sets active highlighted node IDs on the canvas. */
  setActiveNodeIds: (ids: string[]) => void;
  /** Adds a canvas sticky note annotation. */
  addAnnotation: (
    position?: { x: number; y: number },
    text?: string,
    color?: AnnotationColor,
  ) => void;
  /** Updates text, color or position of an existing annotation. */
  updateAnnotation: (id: string, updates: Partial<CanvasAnnotation>) => void;
  /** Deletes an annotation from the canvas. */
  deleteAnnotation: (id: string) => void;
  /** Replaces the current canvas with the converted DFA nodes and edges. */
  applyConvertedDFA: (nodes: AutomataNode[], edges: AutomataEdge[]) => void;
  /**
   * Clears all simulation state back to the "not started" baseline.
   */
  resetSimulation: () => void;

  // ── Navigation actions ─────────────────────────────────────────────────────
  /** Sets the current content view (dashboard, editor, settings, help). */
  setContentView: (view: ContentView) => void;
  /** Toggles the sidebar collapsed state. */
  toggleSidebar: () => void;
  /** Sets the sidebar collapsed state explicitly. */
  setSidebarCollapsed: (collapsed: boolean) => void;
  /** Switches to the editor for the given machine type. */
  openEditor: (type: MachineType) => void;
  /** Returns to the dashboard; optionally clears the current workspace. */
  returnToDashboard: (clearWorkspace?: boolean) => void;

  // ── Preferences actions ────────────────────────────────────────────────────
  /** Updates preferences partially (merged with existing). */
  updatePreferences: (prefs: Partial<UserPreferences>) => void;
  /** Resets preferences to defaults. */
  resetPreferences: () => void;

  // ── File operations ────────────────────────────────────────────────────────
  /** Creates a new empty file. */
  newFile: () => void;
  /** Opens a file using the File System Access API. */
  openFile: () => Promise<void>;
  /** Saves the current file. */
  saveFile: () => Promise<void>;
  /** Saves the current file with a new name. */
  saveFileAs: () => Promise<void>;
  /** Exports the current canvas as an image (PNG or SVG). */
  exportImage: (format?: 'png' | 'svg') => void;
  /** Exports the current automaton as LaTeX/TikZ. */
  exportLaTeX: () => void;
  /** Closes the LaTeX export modal. */
  closeLatexModal: () => void;
  /** Imports a JFLAP .jff XML file string into the current workspace. */
  importJFF: (xmlString: string) => void;
  /** Exports the current automaton as a JFLAP .jff XML string. */
  exportJFF: () => string;
}

type AutomataStore = AutomataState & AutomataActions;

// ── Helpers ───────────────────────────────────────────────────────────────────

const MAX_HISTORY = 50;

function snapshot(
  nodes: AutomataNode[],
  edges: AutomataEdge[],
): { nodes: AutomataNode[]; edges: AutomataEdge[] } {
  return {
    nodes: nodes.map((n) => ({ ...n, position: { ...n.position } })),
    edges: edges.map((e) => ({ ...e, symbols: [...e.symbols] })),
  };
}

function recordPast(
  past: { nodes: AutomataNode[]; edges: AutomataEdge[] }[],
  nodes: AutomataNode[],
  edges: AutomataEdge[],
): { nodes: AutomataNode[]; edges: AutomataEdge[] }[] {
  const newPast = [...past, snapshot(nodes, edges)];
  if (newPast.length > MAX_HISTORY) {
    newPast.shift();
  }
  return newPast;
}

/** Returns the same array when nothing changed, so subscribers do not render again. */
function applySelection(selected: string[], changes: (NodeChange | EdgeChange)[]): string[] {
  let next = selected;
  for (const change of changes) {
    if (change.type !== 'select' || next.includes(change.id) === change.selected) continue;
    next = change.selected ? [...next, change.id] : next.filter((id) => id !== change.id);
  }
  return next;
}

const SIMULATION_RESET = {
  activeNodeIds: new Set<string>(),
  simulationSteps: [] as Set<string>[],
  currentStepIndex: -1,
  simulationError: null,
  simulationAccepted: null,
  simulationOutcome: null as RunOutcome | null,
  fastRunResult: null as FastRunResult | null,
  pdaSteps: null as PDASimulationStep[] | null,
  selectedPdaConfigIndex: 0,
  tmSteps: null as TMStep[] | null,
  transducerSteps: null as TransducerStep[] | null,
} as const;

const INITIAL_STATE: AutomataState = {
  nodes: [],
  edges: [],
  editorMode: 'edit',
  editorTool: 'select',
  contentView: 'dashboard',
  sidebarCollapsed: false,
  machineType: null,
  selectedNodeIds: [],
  selectedEdgeIds: [],
  isDragging: false,
  preferences: DEFAULT_PREFERENCES,
  testCases: [],
  isBatchModalOpen: false,
  isLatexModalOpen: false,
  isNfaToDfaModalOpen: false,
  isMinimizationModalOpen: false,
  isGnfaModalOpen: false,
  isCompareModalOpen: false,
  isTreeModalOpen: false,
  isCfgPdaModalOpen: false,
  latexCode: '',
  past: [],
  future: [],
  annotations: [],
  ...SIMULATION_RESET,
};

function parseAndValidate(json: string): SerializedGraph {
  // JSON.parse throws SyntaxError on malformed input — let it propagate.
  const raw: unknown = JSON.parse(json);

  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new TypeError('Deserialization error: payload must be a JSON object.');
  }

  const obj = raw as Record<string, unknown>;

  if (!Array.isArray(obj.nodes)) {
    throw new TypeError('Deserialization error: "nodes" must be an array.');
  }

  if (!Array.isArray(obj.edges)) {
    throw new TypeError('Deserialization error: "edges" must be an array.');
  }

  const annotations = Array.isArray(obj.annotations) ? (obj.annotations as CanvasAnnotation[]) : [];

  return {
    nodes: obj.nodes as AutomataNode[],
    edges: obj.edges as AutomataEdge[],
    annotations,
  };
}

// ── Store ─────────────────────────────────────────────────────────────────────

export const useAutomataStore = create<AutomataStore>()(
  persist(
    (set, get) => ({
      ...INITIAL_STATE,
      addNode: (node): void => {
        set((state) => ({
          past: recordPast(state.past, state.nodes, state.edges),
          future: [],
          nodes: [...state.nodes, node],
        }));
      },

      updateNodeLabel: (nodeId, label): void => {
        set((state) => ({
          past: recordPast(state.past, state.nodes, state.edges),
          future: [],
          nodes: state.nodes.map((n) => (n.id === nodeId ? { ...n, label } : n)),
        }));
      },

      updateMooreOutput: (nodeId, output): void => {
        set((state) => ({
          past: recordPast(state.past, state.nodes, state.edges),
          future: [],
          nodes: state.nodes.map((n) => (n.id === nodeId ? { ...n, mooreOutput: output } : n)),
        }));
      },

      addEdge: (edge): void => {
        set((state) => ({
          past: recordPast(state.past, state.nodes, state.edges),
          future: [],
          edges: [...state.edges, edge],
        }));
      },

      addTransition: (source, target): void => {
        set((state) => ({
          past: recordPast(state.past, state.nodes, state.edges),
          future: [],
          edges: [...state.edges, { id: crypto.randomUUID(), source, target, symbols: ['ε'] }],
        }));
      },

      updateEdgeSymbols: (edgeId, symbols): void => {
        set((state) => ({
          past: recordPast(state.past, state.nodes, state.edges),
          future: [],
          edges: state.edges.map((e) => (e.id === edgeId ? { ...e, symbols } : e)),
        }));
      },

      markInitial: (id): void => {
        set((state) => ({
          past: recordPast(state.past, state.nodes, state.edges),
          future: [],
          nodes: state.nodes.map((n) => ({ ...n, isInitial: n.id === id })),
        }));
      },

      markAccepting: (id): void => {
        set((state) => ({
          past: recordPast(state.past, state.nodes, state.edges),
          future: [],
          nodes: state.nodes.map((n) => (n.id === id ? { ...n, isAccepting: !n.isAccepting } : n)),
        }));
      },

      setSelectedElements: (nodeIds, edgeIds): void => {
        set({ selectedNodeIds: nodeIds, selectedEdgeIds: edgeIds });
      },

      deleteSelected: (nodeIds, edgeIds): void => {
        if (nodeIds.length === 0 && edgeIds.length === 0) return;
        const nodeSet = new Set(nodeIds);
        const edgeSet = new Set(edgeIds);
        set((state) => ({
          past: recordPast(state.past, state.nodes, state.edges),
          future: [],
          nodes: state.nodes.filter((n) => !nodeSet.has(n.id)),
          edges: state.edges.filter(
            (e) => !edgeSet.has(e.id) && !nodeSet.has(e.source) && !nodeSet.has(e.target),
          ),
          annotations: state.annotations.filter((a) => !nodeSet.has(a.id)),
          selectedNodeIds: [],
          selectedEdgeIds: [],
        }));
      },

      clearStore: (): void => {
        set({
          ...INITIAL_STATE,
          past: [],
          future: [],
        });
      },

      undo: (): void => {
        const { past, future, nodes, edges } = get();
        if (past.length === 0) return;

        const previous = past[past.length - 1];
        const newPast = past.slice(0, -1);
        const newFuture = [snapshot(nodes, edges), ...future];

        set({
          past: newPast,
          future: newFuture,
          nodes: previous.nodes,
          edges: previous.edges,
          selectedNodeIds: [],
          selectedEdgeIds: [],
          ...SIMULATION_RESET,
        });
      },

      redo: (): void => {
        const { past, future, nodes, edges } = get();
        if (future.length === 0) return;

        const next = future[0];
        const newFuture = future.slice(1);
        const newPast = [...past, snapshot(nodes, edges)];

        set({
          past: newPast,
          future: newFuture,
          nodes: next.nodes,
          edges: next.edges,
          selectedNodeIds: [],
          selectedEdgeIds: [],
          ...SIMULATION_RESET,
        });
      },

      canUndo: (): boolean => {
        return get().past.length > 0;
      },

      canRedo: (): boolean => {
        return get().future.length > 0;
      },

      setEditorMode: (mode): void => {
        set({ editorMode: mode });
      },

      setEditorTool: (tool): void => {
        set({ editorTool: tool });
      },

      serialize: (): string => {
        const { nodes, edges, annotations } = get();
        if (annotations.length > 0) {
          return JSON.stringify({ nodes, edges, annotations });
        }
        return JSON.stringify({ nodes, edges });
      },

      deserialize: (json): void => {
        // Validate BEFORE touching the store — guarantees atomicity on error.
        const { nodes, edges, annotations } = parseAndValidate(json);
        set({ nodes, edges, annotations });
      },

      onNodesChange: (changes): void => {
        const moves = new Map<string, { x: number; y: number }>();
        let isDragging = false;
        for (const change of changes) {
          if (change.type !== 'position') continue;
          if (change.position) moves.set(change.id, change.position);
          if (change.dragging) isDragging = true;
        }

        set((state) => {
          const selectedNodeIds = applySelection(state.selectedNodeIds, changes);
          if (moves.size === 0) return { selectedNodeIds };
          const movesState = state.nodes.some((n) => moves.has(n.id));
          return {
            selectedNodeIds,
            isDragging,
            ...(movesState && !state.isDragging
              ? { past: recordPast(state.past, state.nodes, state.edges), future: [] }
              : {}),
            nodes: state.nodes.map((n) => ({ ...n, position: moves.get(n.id) ?? n.position })),
            annotations: state.annotations.map((a) => ({
              ...a,
              position: moves.get(a.id) ?? a.position,
            })),
          };
        });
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

      // ── Simulation actions ──────────────────────────────────────────────────

      startSimulation: (input): void => {
        const { nodes, edges, machineType } = get();
        const run = runLegacy(machineType, nodes, edges, input);
        set({
          ...SIMULATION_RESET,
          simulationError: run.message,
          simulationOutcome: run.outcome,
          simulationSteps: run.steps,
          pdaSteps: run.pdaSteps,
          tmSteps: run.tmSteps,
          transducerSteps: run.transducerSteps,
        });
        get().jumpToStep(0);
      },

      stepForward: (): void => {
        const { currentStepIndex, jumpToStep } = get();
        if (currentStepIndex >= 0) jumpToStep(currentStepIndex + 1);
      },

      stepBack: (): void => {
        const { currentStepIndex, jumpToStep } = get();
        if (currentStepIndex > 0) jumpToStep(currentStepIndex - 1);
      },

      jumpToStep: (stepIndex: number): void => {
        const { simulationSteps, simulationOutcome } = get();
        if (stepIndex < 0 || stepIndex >= simulationSteps.length) return;
        const finished = stepIndex === simulationSteps.length - 1 && simulationOutcome !== 'limit';
        set({
          currentStepIndex: stepIndex,
          activeNodeIds: new Set(simulationSteps[stepIndex]),
          simulationAccepted: finished ? simulationOutcome === 'accepted' : null,
          selectedPdaConfigIndex: 0,
        });
      },

      setSelectedPdaConfigIndex: (index: number): void => {
        set({ selectedPdaConfigIndex: index });
      },

      resetSimulation: (): void => {
        set(SIMULATION_RESET);
      },

      runFastSimulation: (input: string): void => {
        const { nodes, edges, machineType } = get();
        const run = runLegacy(machineType, nodes, edges, input);
        if (run.outcome === 'error') {
          set({ fastRunResult: null, simulationError: run.message });
          return;
        }
        const labels = new Map(nodes.map((n) => [n.id, n.label]));
        set({
          fastRunResult: {
            input,
            accepted: run.outcome === 'accepted',
            outcome: run.outcome,
            trace: run.steps.map((step, index) => ({
              stepIndex: index,
              symbolConsumed: run.consumed[index],
              activeStateIds: [...step],
              activeStateLabels: [...step].map((id) => labels.get(id) ?? ''),
            })),
            totalSteps: run.steps.length,
          },
          simulationError: null,
        });
      },

      clearFastRun: (): void => {
        set({ fastRunResult: null });
      },

      addTestCase: (input: string, expected?: 'accept' | 'reject'): void => {
        const id = `tc_${Date.now().toString()}_${Math.random().toString(36).slice(2, 7)}`;
        set((state) => ({
          testCases: [...state.testCases, { id, input, expected }],
        }));
      },

      removeTestCase: (id: string): void => {
        set((state) => ({
          testCases: state.testCases.filter((tc) => tc.id !== id),
        }));
      },

      updateTestCase: (id: string, updates: Partial<TestCase>): void => {
        set((state) => ({
          testCases: state.testCases.map((tc) => (tc.id === id ? { ...tc, ...updates } : tc)),
        }));
      },

      clearTestCases: (): void => {
        set({ testCases: [] });
      },

      runAllTestCases: (): void => {
        const { nodes, edges, machineType, testCases } = get();
        const actualOf = {
          accepted: 'accept',
          rejected: 'reject',
          limit: 'limit',
          error: 'error',
        } as const;
        set({
          testCases: testCases.map((tc) => {
            const { outcome, message } = runLegacy(machineType, nodes, edges, tc.input);
            const actual = actualOf[outcome];
            const hasVerdict = outcome === 'accepted' || outcome === 'rejected';
            return {
              ...tc,
              actual,
              passed: hasVerdict && (tc.expected === undefined || tc.expected === actual),
              errorMessage: message ?? undefined,
            };
          }),
        });
      },

      setBatchModalOpen: (open: boolean): void => {
        set({ isBatchModalOpen: open });
      },

      completeDFAWithTrap: (): void => {
        const { nodes, edges, past } = get();
        const completed = completeDFA(nodes, edges);
        set({
          past: recordPast(past, nodes, edges),
          future: [],
          nodes: completed.nodes,
          edges: completed.edges,
        });
      },

      applyAutoLayout: (algorithm): void => {
        const { nodes, edges, past } = get();
        if (nodes.length <= 1) return;
        const laidOutNodes = autoLayout(nodes, edges, algorithm);
        set({
          past: recordPast(past, nodes, edges),
          future: [],
          nodes: laidOutNodes,
        });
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

      setTreeModalOpen: (open: boolean): void => {
        set({ isTreeModalOpen: open });
      },

      setCfgPdaModalOpen: (open: boolean): void => {
        set({ isCfgPdaModalOpen: open });
      },

      addAnnotation: (
        position = { x: 100, y: 100 },
        text = '',
        color: AnnotationColor = 'yellow',
      ): void => {
        const newAnn: CanvasAnnotation = {
          id: `ann-${String(Date.now())}-${Math.random().toString(36).slice(2, 6)}`,
          position,
          text,
          color,
          width: 200,
        };
        set((state) => ({
          annotations: [...state.annotations, newAnn],
        }));
      },

      updateAnnotation: (id, updates): void => {
        set((state) => ({
          annotations: state.annotations.map((a) => (a.id === id ? { ...a, ...updates } : a)),
        }));
      },

      deleteAnnotation: (id): void => {
        set((state) => ({
          annotations: state.annotations.filter((a) => a.id !== id),
        }));
      },

      setActiveNodeIds: (ids: string[]): void => {
        set({ activeNodeIds: new Set(ids) });
      },

      applyConvertedDFA: (nodes: AutomataNode[], edges: AutomataEdge[]): void => {
        const { past, nodes: prevNodes, edges: prevEdges } = get();
        set({
          past: recordPast(past, prevNodes, prevEdges),
          future: [],
          nodes,
          edges,
          isNfaToDfaModalOpen: false,
          isMinimizationModalOpen: false,
          isGnfaModalOpen: false,
          isCompareModalOpen: false,
          isTreeModalOpen: false,
          isCfgPdaModalOpen: false,
          ...SIMULATION_RESET,
        });
      },

      openEditor: (type): void => {
        if (type === 'regex') {
          set({ contentView: 'regex', machineType: type });
        } else if (type === 'grammar') {
          set({ contentView: 'grammar', machineType: type });
        } else if (type === 'l-system') {
          set({ contentView: 'lsystem', machineType: type });
        } else if (type === 'reg-pumping' || type === 'cfg-pumping') {
          set({ contentView: 'pumping', machineType: type });
        } else {
          set({ contentView: 'editor', machineType: type });
        }
      },

      returnToDashboard: (clearWorkspace = false): void => {
        if (clearWorkspace) {
          set({ ...INITIAL_STATE, contentView: 'dashboard', machineType: null });
        } else {
          set({ contentView: 'dashboard', machineType: null });
        }
      },

      // ── Navigation actions ─────────────────────────────────────────────────────

      setContentView: (view): void => {
        set({ contentView: view });
      },

      toggleSidebar: (): void => {
        set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed }));
      },

      setSidebarCollapsed: (collapsed): void => {
        set({ sidebarCollapsed: collapsed });
      },

      // ── Preferences actions ─────────────────────────────────────────────────────

      updatePreferences: (prefs): void => {
        set((state) => ({ preferences: { ...state.preferences, ...prefs } }));
      },

      resetPreferences: (): void => {
        set({ preferences: DEFAULT_PREFERENCES });
      },

      // ── File operations (stubs) ─────────────────────────────────────────────────

      newFile: (): void => {
        set(() => ({
          nodes: [],
          edges: [],
          annotations: [],
          machineType: null,
          ...SIMULATION_RESET,
        }));
      },

      openFile: async (): Promise<void> => {
        // Fallback using HTML input file
        return new Promise((resolve) => {
          if (typeof document === 'undefined') {
            resolve();
            return;
          }
          const input = document.createElement('input');
          input.type = 'file';
          input.accept = '.json,.jff,.xml';
          input.onchange = async (): Promise<void> => {
            const file = input.files?.[0];
            if (!file) {
              resolve();
              return;
            }
            const text = await file.text();
            if (
              file.name.endsWith('.jff') ||
              file.name.endsWith('.xml') ||
              text.includes('<structure>')
            ) {
              get().importJFF(text);
            } else {
              get().deserialize(text);
            }
            saveRecentFile(file.name, text, get().machineType ?? 'fa', get().nodes.length);
            resolve();
          };
          input.click();
        });
      },

      saveFile: async (): Promise<void> => {
        await Promise.resolve();
        const json = get().serialize();
        saveRecentFile('Automaton', json, get().machineType ?? 'fa', get().nodes.length);

        if (typeof document === 'undefined') return;
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'automaton.json';
        a.click();
        URL.revokeObjectURL(url);
      },

      saveFileAs: async (): Promise<void> => {
        await get().saveFile();
      },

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

      importJFF: (xmlString: string): void => {
        const { nodes, edges } = parseJFF(xmlString);
        set({
          nodes,
          edges,
          selectedNodeIds: [],
          selectedEdgeIds: [],
          ...SIMULATION_RESET,
        });
      },

      exportJFF: (): string => {
        const { nodes, edges } = get();
        return serializeJFF(nodes, edges);
      },
    }),
    {
      name: 'turingcanvas-preferences',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ preferences: state.preferences }),
    },
  ),
);
