import { create } from 'zustand';
import { createSimulation } from '../core/sim/engine';
import type { Configuration, Simulation, SimStep } from '../core/sim/types';
import { firstError } from '../core/model/diagnose';
import type { GraphDocument, TcDocument } from '../types/document';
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
export interface SessionState {
  run: RunState | null;
}

export const useSessionStore = create<SessionState>()(() => ({ run: null }));
const { getState, setState } = useSessionStore;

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
  setState({ run: { simulation, shown: 0, selectedId: null, version: 0 } });
  return null;
}

/** Computes as far as needed; stays at the last step if there are not that many. */
export function showStep(index: number): void {
  const { run } = getState();
  if (!run) return;
  const { simulation } = run;
  const before = simulation.steps().length;
  while (simulation.steps().length <= index && simulation.next());
  const count = simulation.steps().length;
  const shown = Math.max(0, Math.min(index, count - 1));
  if (shown === run.shown && count === before) return;
  const version = count === before ? run.version : run.version + 1;
  setState({ run: { simulation, shown, selectedId: null, version } });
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
  if (getState().run) setState({ run: null });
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
  if (doc === before.doc && openCount === before.openCount) return;
  if (!isSameMachine(doc, before.doc)) stopRun();
});
