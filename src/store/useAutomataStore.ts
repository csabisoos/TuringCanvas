import { create } from 'zustand';
import { persist, createJSONStorage, type StateStorage } from 'zustand/middleware';
import type { NodeChange, EdgeChange, Connection } from '@xyflow/react';
import type { DocumentKind, GraphDocument, GraphKind, TcDocument } from '../types/document';
import type { AutomataNode, AutomataEdge, CanvasAnnotation } from '../types/ui';
import type { FastRunResult } from '../types/simulation';
import type { Outcome } from '../core/sim/types';
import { runBatch } from '../core/sim/engine';
import type { TestCase } from '../types/batchTest';
import { completeDFA } from '../core/trapStateGenerator';
import { exportToTikZ } from '../core/io/TikZExporter';
import { generateAutomataSVG, exportSVGFile, exportPNGFile } from '../core/io/imageExporter';
import type { LayoutAlgorithm } from '../core/layout/graphLayout';
import { fromLegacyGraph, toLegacyGraph } from '../core/model/adapters';
import {
  addNote,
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
} from '../core/model/edit';
import { parseLabels } from '../core/model/labels';
import { edit, editGraph, openDocument, saveNow, useDocumentStore } from './documentStore';
import {
  continueRun,
  isGraph,
  nextStep,
  previousStep,
  runnable,
  showResult,
  showStep,
  startRun,
  stopRun,
  useSessionStore,
} from './sessionStore';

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

/** The transition whose label is still being typed; it is not in the document yet. */
export const PENDING_ID = 'pending-transition';

interface AutomataState {
  /** nodes, edges, annotations and machineType only show the open document; see `project`. */
  nodes: AutomataNode[];
  edges: AutomataEdge[];
  pendingTransition: { source: string; target: string } | null;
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

  // ── Simulation state ──────────────────────────────────────────────────────
  /** The set of node ids currently highlighted as "active" in the simulation. */
  activeNodeIds: Set<string>;
  /** The states of each step; one transition per step, step 0 is the start. */
  simulationSteps: Set<string>[];
  /** Points into simulationSteps; -1 means "not started". */
  currentStepIndex: number;
  /** Human-readable error set by startSimulation when the graph is invalid. */
  simulationError: string | null;
  /** Set to true/false after the last step is reached; null while in-progress. */
  simulationAccepted: boolean | null;
  /** The engine's verdict for the whole run, known from the start; null when nothing runs. */
  simulationOutcome: Outcome | null;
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
  /** Sticky notes and markdown annotations on the canvas. */
  annotations: CanvasAnnotation[];

  // ── Preferences ───────────────────────────────────────────────────────────
  preferences: UserPreferences;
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
  /** Switches the editor between 'edit' and 'simulate' modes. */
  setEditorMode: (mode: EditorMode) => void;
  /** Switches the canvas interaction tool between 'select' and 'connect'. */
  setEditorTool: (tool: EditorTool) => void;
  /** Applies selection and position changes from React Flow. Deleting goes through `deleteSelected`. */
  onNodesChange: (changes: NodeChange[]) => void;
  /** Applies selection changes from React Flow. */
  onEdgesChange: (changes: EdgeChange[]) => void;
  /** Handles a new connection drawn between two handles. */
  onConnect: (connection: Connection) => void;

  // ── Simulation actions ────────────────────────────────────────────────────
  /**
   * Runs the machine on `input` and shows step 0. If it cannot run, simulationError says why.
   */
  startSimulation: (input: string) => void;
  /** After the step limit: 10,000 more steps. */
  continueSimulation: () => void;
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
  addAnnotation: (position: { x: number; y: number }, text?: string) => void;
  /** Updates the text of an existing annotation. */
  /** Consecutive calls with the same `merge` are one step for undo. */
  updateAnnotation: (id: string, text: string, merge?: string) => void;
  /** Deletes an annotation from the canvas. */
  deleteAnnotation: (id: string) => void;
  /** Replaces the current canvas with the converted DFA nodes and edges. */
  applyConvertedDFA: (nodes: AutomataNode[], edges: AutomataEdge[]) => void;
  /** Opens a converted machine as a new file, because its kind is another one. */
  openConverted: (kind: GraphKind, nodes: AutomataNode[], edges: AutomataEdge[]) => string | null;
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
  returnToDashboard: () => void;

  // ── Preferences actions ────────────────────────────────────────────────────
  /** Updates preferences partially (merged with existing). */
  updatePreferences: (prefs: Partial<UserPreferences>) => void;
  /** Resets preferences to defaults. */
  resetPreferences: () => void;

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

/** Without a result that belongs to another input or machine. */
const untested = ({ id, input, expected }: TestCase): TestCase => ({ id, input, expected });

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
  isTreeModalOpen: false,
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

const SIMULATION_RESET = {
  activeNodeIds: new Set<string>(),
  simulationSteps: [] as Set<string>[],
  currentStepIndex: -1,
  simulationError: null,
  simulationAccepted: null,
  simulationOutcome: null as Outcome | null,
  fastRunResult: null as FastRunResult | null,
} as const;

const INITIAL_STATE: AutomataState = {
  nodes: [],
  edges: [],
  pendingTransition: null,
  editorMode: 'edit',
  editorTool: 'select',
  contentView: 'dashboard',
  sidebarCollapsed: false,
  machineType: null,
  selectedNodeIds: [],
  selectedEdgeIds: [],
  preferences: DEFAULT_PREFERENCES,
  testCases: [],
  isBatchModalOpen: false,
  isLatexModalOpen: false,
  ...ALL_CLOSED,
  latexCode: '',
  annotations: [],
  ...SIMULATION_RESET,
};

/** Preferences that cannot be stored must not stop the app: every change writes them. */
const safeStorage: StateStorage = {
  getItem: (key) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem: (key, value) => {
    try {
      localStorage.setItem(key, value);
    } catch {
      // They keep working until the page closes.
    }
  },
  removeItem: (key) => {
    localStorage.removeItem(key);
  },
};

// ── Store ─────────────────────────────────────────────────────────────────────

export const useAutomataStore = create<AutomataStore>()(
  persist(
    (set, get) => ({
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
        editGraph((doc) =>
          setAccepting(doc, id, !doc.states.some((s) => s.id === id && s.accepting)),
        );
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

      setEditorMode: (mode): void => {
        set({ editorMode: mode });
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

      // ── Simulation actions ──────────────────────────────────────────────────

      startSimulation: (input): void => {
        const problem = startRun(input);
        set({ simulationError: problem });
        // The old interface shows the number of steps, so all of them are computed.
        showResult();
        showStep(0);
      },

      continueSimulation: (): void => {
        continueRun(10_000);
      },

      stepForward: nextStep,
      stepBack: previousStep,
      jumpToStep: showStep,

      resetSimulation: (): void => {
        stopRun();
        set(SIMULATION_RESET);
      },

      runFastSimulation: (input: string): void => {
        const doc = runnable();
        if (typeof doc === 'string') {
          set({ fastRunResult: null, simulationError: doc });
          return;
        }
        const { path, steps, ...result } = runBatch(doc, [input])[0];
        const names = new Map(doc.states.map((s) => [s.id, s.name]));
        const letters = Array.from(input);
        const consumed = (index: number): string | null => {
          if (index === 0) return null;
          const { tapes, position } = path[index - 1];
          return tapes
            ? tapes.map((t) => t.cells.find((c) => c.index === t.head)?.symbol).join(', ')
            : letters.slice(position, path[index].position).join('') || 'ε';
        };
        set({
          fastRunResult: {
            ...result,
            input,
            totalSteps: steps,
            trace: path.map(({ stateId }, index) => ({
              stepIndex: index,
              symbolConsumed: consumed(index),
              state: names.get(stateId) ?? '',
            })),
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
          testCases: state.testCases.map((tc) =>
            tc.id === id ? { ...untested(tc), ...updates } : tc,
          ),
        }));
      },

      clearTestCases: (): void => {
        set({ testCases: [] });
      },

      runAllTestCases: (): void => {
        const doc = runnable();
        const { testCases } = get();
        if (typeof doc === 'string') {
          set({
            testCases: testCases.map((tc) => ({
              ...tc,
              actual: 'error',
              passed: false,
              errorMessage: doc,
            })),
          });
          return;
        }
        const results = runBatch(
          doc,
          testCases.map((tc) => tc.input),
        );
        const actualOf = { accepted: 'accept', rejected: 'reject', limit: 'limit' } as const;
        set({
          testCases: testCases.map((tc, i) => {
            const actual = actualOf[results[i].outcome];
            const passed =
              actual !== 'limit' && (tc.expected === undefined || tc.expected === actual);
            return { ...tc, actual, passed, errorMessage: undefined };
          }),
        });
      },

      setBatchModalOpen: (open: boolean): void => {
        set({ isBatchModalOpen: open });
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

      setTreeModalOpen: (open: boolean): void => {
        set({ isTreeModalOpen: open });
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

      setActiveNodeIds: (ids: string[]): void => {
        set({ activeNodeIds: new Set(ids) });
      },

      applyConvertedDFA: (nodes, edges): void => {
        editGraph((doc) => withGraph(doc, nodes, edges));
        set(ALL_CLOSED);
      },

      openConverted: (kind, nodes, edges): string | null => {
        const name = useDocumentStore.getState().doc?.name;
        const { doc, unreadable } = fromLegacyGraph(kind, { nodes, edges }, { name });
        if (unreadable > 0) {
          return 'The characters , ; / and | separate parts of labels and cannot be symbols.';
        }
        if (!openDocument(doc, null)) return 'The open drawing is not saved.';
        set({ contentView: 'editor' });
        return null;
      },

      openEditor: (type): void => {
        const kind: DocumentKind | null =
          type === 'mtm'
            ? 'tm'
            : type === 'fa' ||
                type === 'pda' ||
                type === 'tm' ||
                type === 'mealy' ||
                type === 'moore'
              ? type
              : null;
        if (kind) {
          if (openDocument(createDocument(kind, { tapes: type === 'mtm' ? 2 : 1 }), null)) {
            set({ contentView: 'editor' });
          }
          return;
        }
        // These screens do not work on a document yet.
        saveNow();
        const contentView =
          type === 'regex' || type === 'grammar'
            ? type
            : type === 'l-system'
              ? 'lsystem'
              : 'pumping';
        set({ contentView, machineType: type });
      },

      returnToDashboard: (): void => {
        get().setContentView('dashboard');
      },

      // ── Navigation actions ─────────────────────────────────────────────────────

      setContentView: (view): void => {
        saveNow();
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
    }),
    {
      name: 'turingcanvas-preferences',
      storage: createJSONStorage(() => safeStorage),
      partialize: (state) => ({ preferences: state.preferences }),
    },
  ),
);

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
      ...SIMULATION_RESET,
      ...ALL_CLOSED,
      ...project(doc),
      editorMode: 'edit',
      editorTool: 'select',
      pendingTransition: null,
      selectedNodeIds: [],
      selectedEdgeIds: [],
      testCases: [],
    });
    return;
  }
  if (doc === before.doc) return;
  useAutomataStore.setState((state) => {
    const next = project(doc);
    const kept = new Set(
      [...(next.nodes ?? []), ...(next.annotations ?? []), ...(next.edges ?? [])].map((i) => i.id),
    );
    const isSameMachine =
      isGraph(doc) &&
      isGraph(before.doc) &&
      doc.states === before.doc.states &&
      doc.transitions === before.doc.transitions;
    return {
      ...next,
      // A run of the drawing as it was would be wrong now.
      ...(isSameMachine
        ? {}
        : {
            ...SIMULATION_RESET,
            testCases: state.testCases.map(untested),
          }),
      selectedNodeIds: state.selectedNodeIds.filter((id) => kept.has(id)),
      selectedEdgeIds: state.selectedEdgeIds.filter((id) => kept.has(id)),
    };
  });
});

/** The old interface reads the run from these fields. */
useSessionStore.subscribe(({ run }, before) => {
  if (run === before.run) return;
  if (!run) {
    // The result of a fast run and an error message are no part of the run.
    const { fastRunResult, simulationError } = useAutomataStore.getState();
    useAutomataStore.setState({ ...SIMULATION_RESET, fastRunResult, simulationError });
    return;
  }
  const { simulation, shown, version } = run;
  const isSame = simulation === before.run?.simulation && version === before.run.version;
  const simulationSteps = isSame
    ? useAutomataStore.getState().simulationSteps
    : simulation.steps().map((step) => new Set(step.configurations.map((c) => c.stateId)));
  const { outcome } = simulation.steps()[shown];
  useAutomataStore.setState({
    simulationSteps,
    currentStepIndex: shown,
    activeNodeIds: simulationSteps[shown],
    simulationOutcome: simulation.outcome(),
    simulationAccepted: outcome === null || outcome === 'limit' ? null : outcome === 'accepted',
  });
});
