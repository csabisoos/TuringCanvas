import { useState, useEffect, type ReactElement } from 'react';
import { addState } from '../../core/model/edit';
import { editGraph } from '../../store/documentStore';
import { useShownStep } from '../../store/sessionStore';
import { useAutomataStore } from '../../store/useAutomataStore';
import { StackVisualizer } from '../pda/StackVisualizer';
import { TapeVisualizer } from '../tm/TapeVisualizer';
import { OutputStreamRibbon } from '../transducers/OutputStreamRibbon';
import { TransducerConversionModal } from '../conversions/TransducerConversionModal';
// ── Component ─────────────────────────────────────────────────────────────────

export function Sidebar(): ReactElement {
  const editorMode = useAutomataStore((s) => s.editorMode);

  return (
    <aside
      className="w-56 shrink-0 flex flex-col border-r border-gray-800 bg-gray-900 overflow-y-auto"
      aria-label="Editor panel"
    >
      {editorMode === 'edit' ? <EditPanel /> : <SimulatePanel />}
    </aside>
  );
}

// ── Edit panel ────────────────────────────────────────────────────────────────

function EditPanel(): ReactElement {
  const nodes = useAutomataStore((s) => s.nodes);
  const annotations = useAutomataStore((s) => s.annotations);
  const clearDrawing = useAutomataStore((s) => s.clearDrawing);
  const markInitial = useAutomataStore((s) => s.markInitial);
  const markAccepting = useAutomataStore((s) => s.markAccepting);
  const deleteSelected = useAutomataStore((s) => s.deleteSelected);
  const addTransition = useAutomataStore((s) => s.addTransition);
  const applyAutoLayout = useAutomataStore((s) => s.applyAutoLayout);
  const setNfaToDfaModalOpen = useAutomataStore((s) => s.setNfaToDfaModalOpen);
  const setMinimizationModalOpen = useAutomataStore((s) => s.setMinimizationModalOpen);
  const setGnfaModalOpen = useAutomataStore((s) => s.setGnfaModalOpen);
  const setCompareModalOpen = useAutomataStore((s) => s.setCompareModalOpen);
  const setContentView = useAutomataStore((s) => s.setContentView);
  const editorTool = useAutomataStore((s) => s.editorTool);
  const setEditorTool = useAutomataStore((s) => s.setEditorTool);
  const addAnnotation = useAutomataStore((s) => s.addAnnotation);

  const selectedNodeIds = useAutomataStore((s) => s.selectedNodeIds);
  const selectedEdgeIds = useAutomataStore((s) => s.selectedEdgeIds);

  const hasSelection = selectedNodeIds.length > 0 || selectedEdgeIds.length > 0;
  // Notes can be selected too, but only states can be marked or connected.
  const selectedStateIds = nodes.filter((n) => selectedNodeIds.includes(n.id)).map((n) => n.id);
  const singleSelectedNodeId = selectedStateIds.length === 1 ? selectedStateIds[0] : null;
  /** True only when exactly 2 nodes are selected — enables the sidebar shortcut. */
  const canAddTransition = selectedStateIds.length === 2;
  const isConnectToolActive = editorTool === 'connect';

  const machineType = useAutomataStore((s) => s.machineType);
  const [isTransducerModalOpen, setTransducerModalOpen] = useState(false);
  const isEmpty = nodes.length === 0;

  function handleAddTransition(): void {
    if (canAddTransition) {
      // Fast path: two states already selected — connect them.
      // In the order they were selected, not in the order they were created.
      const [from, to] = selectedNodeIds.filter((id) => selectedStateIds.includes(id));
      addTransition(from, to);
      return;
    }
    // Otherwise, toggle the canvas's drag-to-connect tool. Connections can only
    // ever be drawn while this tool is armed — never as a side effect of
    // dragging a state around in the default 'select' tool.
    setEditorTool(isConnectToolActive ? 'select' : 'connect');
  }

  function handleAddState(): void {
    const count = nodes.length;
    // Stagger nodes in a row so each new one is visible immediately.
    // Offset wraps every 5 nodes to start a second row.
    const col = count % 5;
    const row = Math.floor(count / 5);
    editGraph((doc) => addState(doc, { x: 80 + col * 160, y: 120 + row * 160 }).doc);
  }

  return (
    <div className="flex flex-col gap-2 p-3">
      <SectionLabel>Graph</SectionLabel>

      {/* Add State — always enabled in edit mode */}
      <SidebarButton
        id="sidebar-add-state-btn"
        icon={<CircleIcon />}
        aria-label="Add State"
        onClick={handleAddState}
      >
        Add State
      </SidebarButton>
      <SidebarButton
        id="sidebar-add-note-btn"
        icon={<NoteIcon />}
        aria-label="Add Sticky Note Annotation"
        onClick={() => {
          addAnnotation({ x: 100, y: 100 });
        }}
      >
        Add Note
      </SidebarButton>

      {/* Add Transition — instantly connects 2 selected nodes; otherwise toggles
          the "connect" tool, which is the only mode where dragging a handle
          on the canvas draws a new transition. */}
      <SidebarButton
        id="sidebar-add-transition-btn"
        icon={<ArrowIcon />}
        aria-label="Add Transition"
        onClick={handleAddTransition}
        active={canAddTransition || isConnectToolActive}
      >
        Add Transition
      </SidebarButton>
      {canAddTransition ? (
        <p className="text-[10px] text-emerald-400 px-1 leading-relaxed">
          Click <strong>Add Transition</strong> to connect the 2 selected states.
        </p>
      ) : isConnectToolActive ? (
        <p className="text-[10px] text-emerald-400 px-1 leading-relaxed">
          Connect mode active — drag from a state's handle to another state. Click again to exit.
        </p>
      ) : (
        <p className="text-[10px] text-gray-500 px-1 leading-relaxed">
          Select <strong>exactly 2 states</strong>, or click <strong>Add Transition</strong> to
          drag-connect on the canvas.
        </p>
      )}

      <div className="my-1 border-t border-gray-800" />

      <SectionLabel>Selection</SectionLabel>
      <SidebarButton
        id="sidebar-mark-initial-btn"
        icon={<StarIcon />}
        aria-label="Mark selected state as initial"
        onClick={() => {
          if (singleSelectedNodeId) markInitial(singleSelectedNodeId);
        }}
        disabled={!singleSelectedNodeId}
      >
        Mark Initial
      </SidebarButton>
      <SidebarButton
        id="sidebar-mark-accepting-btn"
        icon={<CheckCircleIcon />}
        aria-label="Mark selected state as accepting"
        onClick={() => {
          if (singleSelectedNodeId) markAccepting(singleSelectedNodeId);
        }}
        disabled={!singleSelectedNodeId}
      >
        Mark Accepting
      </SidebarButton>
      <SidebarButton
        id="sidebar-delete-selected-btn"
        icon={<TrashIcon />}
        aria-label="Delete selected elements"
        onClick={() => {
          deleteSelected(selectedNodeIds, selectedEdgeIds);
        }}
        disabled={!hasSelection}
        danger
      >
        Delete Selected
      </SidebarButton>

      <div className="my-1 border-t border-gray-800" />

      <SectionLabel>Auto-Layout</SectionLabel>
      <div className="grid grid-cols-3 gap-1">
        <button
          type="button"
          onClick={() => {
            applyAutoLayout('circular');
          }}
          disabled={nodes.length <= 1}
          className="px-2 py-1.5 rounded bg-gray-800 hover:bg-gray-700 disabled:opacity-30 disabled:cursor-not-allowed text-xs text-gray-200 transition-colors text-center cursor-pointer"
          title="Circular Layout"
        >
          Circle
        </button>
        <button
          type="button"
          onClick={() => {
            applyAutoLayout('hierarchical');
          }}
          disabled={nodes.length <= 1}
          className="px-2 py-1.5 rounded bg-gray-800 hover:bg-gray-700 disabled:opacity-30 disabled:cursor-not-allowed text-xs text-gray-200 transition-colors text-center cursor-pointer"
          title="Hierarchical Tree Layout"
        >
          Tree
        </button>
        <button
          type="button"
          onClick={() => {
            applyAutoLayout('force');
          }}
          disabled={nodes.length <= 1}
          className="px-2 py-1.5 rounded bg-gray-800 hover:bg-gray-700 disabled:opacity-30 disabled:cursor-not-allowed text-xs text-gray-200 transition-colors text-center cursor-pointer"
          title="Force-Directed Spring Layout"
        >
          Spring
        </button>
      </div>

      <div className="my-1 border-t border-gray-800" />

      <SectionLabel>Conversions</SectionLabel>
      <SidebarButton
        id="sidebar-nfa-to-dfa-btn"
        icon={<ConvertIcon />}
        aria-label="Open NFA to DFA conversion wizard"
        onClick={() => {
          setNfaToDfaModalOpen(true);
        }}
        disabled={isEmpty || machineType !== 'fa'}
      >
        NFA → DFA Wizard
      </SidebarButton>
      <SidebarButton
        id="sidebar-minimize-dfa-btn"
        icon={<ConvertIcon />}
        aria-label="Open DFA Minimization wizard"
        onClick={() => {
          setMinimizationModalOpen(true);
        }}
        disabled={isEmpty || machineType !== 'fa'}
      >
        DFA Minimizer
      </SidebarButton>
      <SidebarButton
        id="sidebar-gnfa-regex-btn"
        icon={<ConvertIcon />}
        aria-label="Open GNFA State Elimination wizard"
        onClick={() => {
          setGnfaModalOpen(true);
        }}
        disabled={isEmpty || machineType !== 'fa'}
      >
        State Elimination (RegEx)
      </SidebarButton>
      <SidebarButton
        id="sidebar-regex-to-nfa-btn"
        icon={<ConvertIcon />}
        aria-label="Open Regular Expression to NFA compiler"
        onClick={() => {
          setContentView('regex');
        }}
      >
        RegEx → NFA
      </SidebarButton>
      <SidebarButton
        id="sidebar-compare-automata-btn"
        icon={<ConvertIcon />}
        aria-label="Open Automata Equivalence & Comparison tool"
        onClick={() => {
          setCompareModalOpen(true);
        }}
        disabled={isEmpty || machineType !== 'fa'}
      >
        Equivalence Checker
      </SidebarButton>
      {(machineType === 'mealy' || machineType === 'moore') && (
        <SidebarButton
          id="sidebar-transducer-conv-btn"
          icon={<ConvertIcon />}
          aria-label="Open Transducer Conversion Modal"
          onClick={() => {
            setTransducerModalOpen(true);
          }}
          disabled={isEmpty}
        >
          {machineType === 'mealy' ? 'Mealy → Moore' : 'Moore → Mealy'}
        </SidebarButton>
      )}

      <div className="my-1 border-t border-gray-800" />

      <SectionLabel>Canvas</SectionLabel>
      <SidebarButton
        id="sidebar-clear-btn"
        icon={<TrashIcon />}
        aria-label="Clear all states and transitions"
        onClick={clearDrawing}
        disabled={isEmpty && annotations.length === 0}
        danger
      >
        Clear All
      </SidebarButton>

      <TransducerConversionModal
        isOpen={isTransducerModalOpen}
        onClose={() => {
          setTransducerModalOpen(false);
        }}
      />
    </div>
  );
}

// ── Simulate panel ────────────────────────────────────────────────────────────

function SimulatePanel(): ReactElement {
  const [testInput, setTestInput] = useState('');

  const startSimulation = useAutomataStore((s) => s.startSimulation);
  const runFastSimulation = useAutomataStore((s) => s.runFastSimulation);
  const setBatchModalOpen = useAutomataStore((s) => s.setBatchModalOpen);
  const setTreeModalOpen = useAutomataStore((s) => s.setTreeModalOpen);
  const continueSimulation = useAutomataStore((s) => s.continueSimulation);
  const stepForward = useAutomataStore((s) => s.stepForward);
  const stepBack = useAutomataStore((s) => s.stepBack);
  const jumpToStep = useAutomataStore((s) => s.jumpToStep);
  const resetSimulation = useAutomataStore((s) => s.resetSimulation);
  const currentStepIndex = useAutomataStore((s) => s.currentStepIndex);
  const simulationSteps = useAutomataStore((s) => s.simulationSteps);
  const simulationError = useAutomataStore((s) => s.simulationError);
  const simulationAccepted = useAutomataStore((s) => s.simulationAccepted);
  const machineType = useAutomataStore((s) => s.machineType);
  // Disable simulation controls when no automaton has been drawn yet
  const hasNodes = useAutomataStore((s) => s.nodes.length > 0);

  const isTransducer = machineType === 'mealy' || machineType === 'moore';
  const reason = useShownStep()?.step.reason;
  const isRunning = currentStepIndex >= 0;
  const simulationOutcome = useAutomataStore((s) => s.simulationOutcome);
  const isFinished = isRunning && currentStepIndex === simulationSteps.length - 1;
  const canStep = isRunning && !isFinished;
  const canStepBack = isRunning && currentStepIndex > 0;
  const stepLabel = `${String(Math.max(0, currentStepIndex))} / ${String(Math.max(0, simulationSteps.length - 1))}`;

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent): void {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (!isRunning) return;

      if (e.key === 'ArrowRight' && canStep) {
        e.preventDefault();
        stepForward();
      } else if (e.key === 'ArrowLeft' && canStepBack) {
        e.preventDefault();
        stepBack();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isRunning, canStep, canStepBack, stepForward, stepBack]);

  function handleStart(): void {
    startSimulation(testInput);
  }

  function handleReset(): void {
    resetSimulation();
    setTestInput('');
  }

  // Start is disabled: no nodes exist, or simulation is already running
  const startDisabled = !hasNodes || isRunning;
  // Reset is enabled once a simulation has been initiated (running or errored)
  const resetDisabled = !isRunning && !simulationError;

  return (
    <div className="flex flex-col gap-3 p-3">
      <SectionLabel>Test String</SectionLabel>

      <div className="flex flex-col gap-1.5">
        <input
          id="simulate-input"
          type="text"
          value={testInput}
          onChange={(e) => {
            setTestInput(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleStart();
          }}
          disabled={isRunning || !hasNodes}
          placeholder="e.g. aabb"
          aria-label="Input string to simulate"
          aria-describedby={isRunning ? 'simulate-step-counter' : undefined}
          className="w-full bg-gray-800 border border-gray-700 rounded-md px-3 py-1.5 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent font-mono disabled:opacity-40 disabled:cursor-not-allowed"
        />
        {isRunning && (
          <p id="simulate-step-counter" className="text-[10px] text-gray-500 px-1 font-mono">
            Step {stepLabel}
          </p>
        )}
      </div>

      <div className="my-1 border-t border-gray-800" />

      <SectionLabel>Controls</SectionLabel>

      <div className="grid grid-cols-2 gap-1.5">
        <SidebarButton
          id="simulate-start-btn"
          icon={<PlayIcon />}
          aria-label="Start simulation"
          onClick={handleStart}
          disabled={startDisabled}
        >
          Start
        </SidebarButton>
        <SidebarButton
          id="simulate-fast-run-btn"
          icon={<FastForwardIcon />}
          aria-label="Fast run trace"
          onClick={() => {
            runFastSimulation(testInput);
          }}
          disabled={!hasNodes}
        >
          Fast Run
        </SidebarButton>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <SidebarButton
          id="simulate-step-back-btn"
          icon={<StepBackIcon />}
          aria-label="Step back one move"
          onClick={stepBack}
          disabled={!canStepBack}
        >
          Step Back
        </SidebarButton>
        <SidebarButton
          id="simulate-step-btn"
          icon={<StepIcon />}
          aria-label="Step forward one move"
          onClick={stepForward}
          disabled={!canStep}
        >
          Step Forward
        </SidebarButton>
      </div>
      {isRunning && simulationSteps.length > 1 && (
        <div className="flex flex-col gap-1 px-1 py-1">
          <div className="flex justify-between text-[10px] text-gray-400 font-mono">
            <span>0</span>
            <span>{simulationSteps.length - 1}</span>
          </div>
          <input
            id="simulate-scrubber"
            type="range"
            min={0}
            max={simulationSteps.length - 1}
            value={currentStepIndex}
            onChange={(e) => {
              jumpToStep(Number(e.target.value));
            }}
            className="w-full h-1.5 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-indigo-500"
            aria-label="Simulation step scrubber"
          />
        </div>
      )}
      <SidebarButton
        id="simulate-reset-btn"
        icon={<ResetIcon />}
        aria-label="Reset simulation"
        onClick={handleReset}
        disabled={resetDisabled}
      >
        Reset
      </SidebarButton>
      <SidebarButton
        id="simulate-batch-btn"
        icon={<TableIcon />}
        aria-label="Open multiple run batch test table"
        onClick={() => {
          setBatchModalOpen(true);
        }}
        disabled={!hasNodes}
      >
        Multiple Run (Batch)
      </SidebarButton>
      <SidebarButton
        id="simulate-tree-btn"
        icon={<TreeIcon />}
        aria-label="Open nondeterministic computation tree"
        onClick={() => {
          setTreeModalOpen(true);
        }}
        disabled={!hasNodes}
      >
        Branching Tree
      </SidebarButton>

      <div className="my-1 border-t border-gray-800" />

      {/* Result badge — aria-live so screen readers announce state changes */}
      <div role="status" aria-live="polite" aria-atomic="true">
        {simulationError ? (
          <div className="rounded-md bg-red-950 border border-red-800 px-3 py-2 text-xs text-red-300 text-center select-none leading-snug">
            ⚠ {simulationError}
          </div>
        ) : simulationAccepted === true ? (
          <div className="rounded-md bg-emerald-950 border border-emerald-700 px-3 py-2 text-xs text-emerald-300 text-center">
            <p className="font-semibold">{isTransducer ? '✓ Finished' : '✓ Accepted'}</p>
            <p>{reason}</p>
          </div>
        ) : simulationAccepted === false ? (
          <div className="rounded-md bg-red-950 border border-red-800 px-3 py-2 text-xs text-red-300 text-center">
            <p className="font-semibold">{isTransducer ? '✗ No transition' : '✗ Rejected'}</p>
            <p>{reason}</p>
          </div>
        ) : isFinished && simulationOutcome === 'limit' ? (
          <div className="rounded-md bg-amber-950 border border-amber-800 px-3 py-2 text-xs text-amber-300 text-center">
            <p className="font-semibold">No result yet</p>
            <p>{reason}</p>
          </div>
        ) : (
          <div className="rounded-md bg-gray-800 border border-gray-700 px-3 py-2 text-xs text-gray-500 text-center select-none">
            {isRunning ? 'Stepping through…' : 'Press Start to run'}
          </div>
        )}
      </div>

      {isFinished && simulationOutcome === 'limit' && (
        <SidebarButton
          id="simulate-continue-btn"
          icon={<FastForwardIcon />}
          aria-label="Run 10,000 more steps"
          onClick={continueSimulation}
        >
          Run 10,000 more steps
        </SidebarButton>
      )}

      {machineType === 'pda' && (
        <div className="pt-2">
          <StackVisualizer />
        </div>
      )}

      {(machineType === 'tm' || machineType === 'mtm') && (
        <div className="pt-2">
          <TapeVisualizer />
        </div>
      )}

      {isTransducer && (
        <div className="pt-2">
          <OutputStreamRibbon />
        </div>
      )}
    </div>
  );
}

// ── Shared sub-components ─────────────────────────────────────────────────────

function SectionLabel({ children }: { children: string }): ReactElement {
  return (
    <span className="text-[10px] font-semibold uppercase tracking-wider text-gray-500 px-1">
      {children}
    </span>
  );
}

interface SidebarButtonProps {
  id: string;
  icon: ReactElement;
  children: string;
  'aria-label': string;
  disabled?: boolean;
  danger?: boolean;
  /** Highlight the button in an "active/ready" state (emerald accent). */
  active?: boolean;
  onClick?: () => void;
}

function SidebarButton({
  id,
  icon,
  children,
  'aria-label': ariaLabel,
  disabled = false,
  danger = false,
  active = false,
  onClick,
}: SidebarButtonProps): ReactElement {
  const base =
    'flex items-center gap-2.5 w-full px-2.5 py-1.5 rounded-md text-sm font-medium transition-colors duration-100 select-none text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1 focus-visible:ring-offset-gray-900';

  // Priority: danger > active > normal.
  let variantCls: string;
  if (danger) {
    variantCls = disabled
      ? 'text-red-900 cursor-not-allowed opacity-50'
      : 'text-red-400 hover:bg-red-950 hover:text-red-300 cursor-pointer';
  } else if (active && !disabled) {
    variantCls = 'text-emerald-300 bg-emerald-950/60 hover:bg-emerald-900/60 cursor-pointer';
  } else {
    variantCls = disabled
      ? 'text-gray-600 cursor-not-allowed opacity-50'
      : 'text-gray-300 hover:bg-gray-800 hover:text-white cursor-pointer';
  }

  return (
    <button
      id={id}
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label={ariaLabel}
      className={`${base} ${variantCls}`}
    >
      <span className="shrink-0 opacity-70" aria-hidden="true">
        {icon}
      </span>
      {children}
    </button>
  );
}

// ── Icons ─────────────────────────────────────────────────────────────────────

function CircleIcon(): ReactElement {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="10" />
    </svg>
  );
}

function ArrowIcon(): ReactElement {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <line x1="5" y1="12" x2="19" y2="12" />
      <polyline points="12 5 19 12 12 19" />
    </svg>
  );
}

function StarIcon(): ReactElement {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
    </svg>
  );
}

function CheckCircleIcon(): ReactElement {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
      <polyline points="22 4 12 14.01 9 11.01" />
    </svg>
  );
}

function TrashIcon(): ReactElement {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6l-1 14H6L5 6" />
      <path d="M10 11v6M14 11v6" />
      <path d="M9 6V4h6v2" />
    </svg>
  );
}

function PlayIcon(): ReactElement {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polygon points="5 3 19 12 5 21 5 3" />
    </svg>
  );
}

function FastForwardIcon(): ReactElement {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polygon points="13 19 22 12 13 5 13 19" />
      <polygon points="2 19 11 12 2 5 2 19" />
    </svg>
  );
}

function TableIcon(): ReactElement {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M3 9h18M3 15h18M9 3v18" />
    </svg>
  );
}

function ConvertIcon(): ReactElement {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polyline points="16 3 21 3 21 8" />
      <line x1="4" y1="20" x2="21" y2="3" />
      <polyline points="21 16 21 21 16 21" />
      <line x1="15" y1="15" x2="21" y2="21" />
      <line x1="4" y1="4" x2="9" y2="9" />
    </svg>
  );
}

function StepIcon(): ReactElement {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polyline points="13 17 18 12 13 7" />
      <polyline points="6 17 11 12 6 7" />
    </svg>
  );
}

function StepBackIcon(): ReactElement {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polyline points="11 17 6 12 11 7" />
      <polyline points="18 17 13 12 18 7" />
    </svg>
  );
}

function ResetIcon(): ReactElement {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polyline points="1 4 1 10 7 10" />
      <path d="M3.51 15a9 9 0 1 0 .49-4.95" />
    </svg>
  );
}

function TreeIcon(): ReactElement {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 3v6" />
      <path d="M6 15l6-6 6 6" />
      <path d="M6 21v-6" />
      <path d="M18 21v-6" />
      <circle cx="12" cy="3" r="2" />
      <circle cx="6" cy="21" r="2" />
      <circle cx="18" cy="21" r="2" />
    </svg>
  );
}

function NoteIcon(): ReactElement {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="16" y1="13" x2="8" y2="13" />
      <line x1="16" y1="17" x2="8" y2="17" />
      <polyline points="10 9 9 9 8 9" />
    </svg>
  );
}
