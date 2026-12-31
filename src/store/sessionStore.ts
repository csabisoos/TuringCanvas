import { create } from 'zustand';
import { createSimulation, pathTo } from '../core/sim/engine';
import type { Configuration, Simulation, SimStep } from '../core/sim/types';
import { firstError } from '../core/model/diagnose';
import type { GraphDocument, Point, TcDocument } from '../types/document';
import { useDocumentStore } from './documentStore';

/** What the user is doing right now. Never saved. */
export interface RunState {
  simulation: Simulation;
  /** Index of the step on screen. */
  shown: number;
  /** The branch the user chose in this step. */
  selectedId: number | null;
  /** Changes when the simulation computed more; the simulation itself stays the same object. */
  version: number;
}

export type ConversionName =
  | 'toNfa'
  | 'toDfa'
  | 'minimise'
  | 'complete'
  | 'toRegex'
  | 'toMoore'
  | 'toMealy'
  | 'toGrammar'
  | 'toFa'
  | 'toPda';
export type Tool = 'select' | 'state' | 'transition' | 'note';
export type EditableField = 'name' | 'label' | 'note' | 'output';

/** A transition being drawn. */
export interface Connecting {
  from: string;
  over: string | null;
  at: Point;
  /** pressed: the pointer has not left the state yet. armed: the next state clicked is the target. */
  phase: 'pressed' | 'drawing' | 'armed';
}

export interface SessionState {
  run: RunState | null;
  tool: Tool;
  /** States, transitions and notes. */
  selection: ReadonlySet<string>;
  /** The field open on the canvas. */
  editing: { id: string; field: EditableField } | null;
  connecting: Connecting | null;
  /** A transition that waits for its first label; it is not in the document yet. */
  newTransition: { from: string; to: string } | null;
  dialog: 'tests' | 'examples' | 'tree' | 'compare' | 'shortcuts' | 'latex' | ConversionName | null;
  presenting: boolean;
  /** The run goes on by itself. */
  playing: boolean;
  /** On narrow screens the margin is only shown when asked for. */
  marginOpen: boolean;
  /** Input of the run bar. */
  input: string;
}

const AT_REST = {
  run: null,
  tool: 'select',
  selection: new Set<string>(),
  editing: null,
  connecting: null,
  newTransition: null,
  dialog: null,
  presenting: false,
  playing: false,
  marginOpen: false,
  input: '',
} as const;

export const useSessionStore = create<SessionState>()(() => AT_REST);
const { getState, setState } = useSessionStore;

export function setTool(tool: Tool): void {
  setState({ tool, connecting: null });
}

export function select(ids: Iterable<string>): void {
  setState({ selection: new Set(ids) });
}

export function startEditing(id: string, field: EditableField): void {
  setState({ editing: { id, field }, newTransition: null, connecting: null });
}

/** Asks for the label of a new transition. */
export function startTransition(from: string, to: string): void {
  setState({ newTransition: { from, to }, editing: null, connecting: null });
}

export function stopEditing(): void {
  setState({ editing: null, newTransition: null });
}

export const isGraph = (doc: TcDocument | null): doc is GraphDocument =>
  doc !== null && doc.kind !== 'grammar' && doc.kind !== 'regex';

/** The open drawing if it can run, otherwise what it lacks. */
export function runnable(): GraphDocument | string {
  const { doc } = useDocumentStore.getState();
  if (!isGraph(doc)) return 'Draw a state first.';
  return firstError(doc)?.message ?? doc;
}

/** Returns null, or why the machine cannot run. An earlier run ends in any case. */
export function startRun(input: string): string | null {
  const doc = runnable();
  if (typeof doc === 'string') {
    stopRun();
    return doc;
  }
  const simulation = createSimulation(doc, input);
  setState({
    run: { simulation, shown: 0, selectedId: null, version: 0 },
    editing: null,
    newTransition: null,
    connecting: null,
    playing: false,
  });
  return null;
}

/** Computes as far as needed; stays at the last step if there are not that many. */
export function showStep(index: number): void {
  setPlaying(false);
  const { run } = getState();
  if (!run) return;
  const { simulation } = run;
  const before = simulation.steps().length;
  while (simulation.steps().length <= index && simulation.next());
  const count = simulation.steps().length;
  const shown = Math.max(0, Math.min(index, count - 1));
  if (shown === run.shown && count === before) return;
  const version = count === before ? run.version : run.version + 1;
  setState({ run: { simulation, shown, selectedId: follow(run, shown), version } });
}

/** The configuration of another step that belongs to the one on screen. */
function follow({ simulation, shown: from, selectedId }: RunState, to: number): number | null {
  const steps = simulation.steps();
  const now = selectedId ?? steps[from].configurations[0].id;
  if (to <= from) return pathTo(simulation, now)[to].id;
  const acceptedId = simulation.acceptedId();
  const accepting = acceptedId === null ? [] : pathTo(simulation, acceptedId);
  // The result shows the branch that decided it.
  if (accepting[from]?.id === now || to === accepting.length - 1) return accepting[to]?.id ?? null;
  let reached = new Set([now]);
  for (const { configurations } of steps.slice(from + 1, to + 1)) {
    reached = new Set(
      configurations.filter((c) => c.parentId !== null && reached.has(c.parentId)).map((c) => c.id),
    );
  }
  // Nothing is left of a branch that got stuck.
  return reached.size > 0 ? [...reached][0] : (accepting[to]?.id ?? null);
}

export function setPlaying(playing: boolean): void {
  if (getState().playing !== playing) setState({ playing });
}

/** One step of a run that plays. It pauses when there is an outcome. */
export function playOn(): void {
  nextStep();
  const { run } = getState();
  setPlaying(run?.simulation.steps()[run.shown].outcome === null);
}

export function nextStep(): void {
  showStep((getState().run?.shown ?? 0) + 1);
}
export function previousStep(): void {
  showStep((getState().run?.shown ?? 0) - 1);
}
export function showResult(): void {
  showStep(Infinity);
}

/** After "No result yet": allows more steps and shows the new result. */
export function continueRun(extraSteps: number): void {
  const { run } = getState();
  if (!run) return;
  run.simulation.extend(extraSteps);
  // The old result is gone even if no step is added.
  setState({ run: { ...run, version: run.version + 1 } });
  showResult();
}

export function stopRun(): void {
  if (getState().run) setState({ run: null, playing: false, presenting: false });
}

export function selectConfiguration(id: number): void {
  const { run } = getState();
  if (run) setState({ run: { ...run, selectedId: id } });
}

/** The step on screen and its branch in focus: the chosen, else the accepting, else the first. */
export function useShownStep(): {
  step: SimStep;
  configuration: Configuration;
  input: string[];
  nameOf: (stateId: string) => string;
} | null {
  const run = useSessionStore((s) => s.run);
  const doc = useDocumentStore((s) => s.doc);
  if (!run || !isGraph(doc)) return null;
  const { simulation, shown, selectedId } = run;
  const step = simulation.steps()[shown];
  const wanted = selectedId ?? simulation.acceptedId();
  return {
    step,
    configuration: step.configurations.find((c) => c.id === wanted) ?? step.configurations[0],
    input: Array.from(simulation.input),
    nameOf: (id) => doc.states.find((s) => s.id === id)?.name ?? '',
  };
}

/** Whether results of the one are still true for the other: only places, notes or tests differ. */
export function isSameMachine(a: TcDocument | null, b: TcDocument | null): boolean {
  if (!isGraph(a) || !isGraph(b)) return false;
  const machine = (d: GraphDocument): string =>
    JSON.stringify([
      d.id,
      d.states.map((s) => ({ ...s, x: 0, y: 0 })),
      d.transitions,
      d.kind === 'pda' && d.acceptance,
      d.kind === 'tm' && d.tapes,
    ]);
  return machine(a) === machine(b);
}

/** A run of the machine as it was would be wrong now. */
useDocumentStore.subscribe(({ doc, openCount }, before) => {
  if (openCount !== before.openCount) {
    setState(AT_REST);
    return;
  }
  if (doc === before.doc) return;
  if (!isSameMachine(doc, before.doc)) stopRun();
  forgetWhatIsGone(doc);
});

/** Deleting or undoing can take away what is selected, edited or being connected. */
function forgetWhatIsGone(doc: TcDocument | null): void {
  if (!isGraph(doc)) return;
  const known = new Set([...doc.states, ...doc.transitions, ...doc.notes].map((item) => item.id));
  const { selection, editing, connecting, newTransition } = getState();
  if ([...selection].some((id) => !known.has(id))) {
    select([...selection].filter((id) => known.has(id)));
  }
  if (editing && !known.has(editing.id)) setState({ editing: null });
  if (
    connecting &&
    ![connecting.from, connecting.over ?? connecting.from].every((id) => known.has(id))
  ) {
    setState({ connecting: null });
  }
  if (newTransition && !(known.has(newTransition.from) && known.has(newTransition.to))) {
    setState({ newTransition: null });
  }
}
