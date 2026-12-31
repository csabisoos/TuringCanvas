/**
 * Runs a machine of the old canvas with the engine that belongs to its kind.
 * Single, fast and batch run all use this, so they cannot disagree.
 * shortcut: temporary bridge for the old interface, removed with it in Milestone 4.
 */
import { buildPDAFromCanvas } from '../core/PDA';
import { buildTMFromCanvas } from '../core/TM';
import type { PDASimulationStep } from '../types/pda';
import type { RunOutcome } from '../types/simulation';
import type { TMStep } from '../types/tm';
import type { TransducerStep } from '../types/transducers';
import type { AutomataEdge, AutomataNode } from '../types/ui';
import { buildAndSimulate } from './simulationAdapter';
import { buildMealyFromCanvas, buildMooreFromCanvas } from './transducerAdapter';
import type { MachineType } from './useAutomataStore';

export interface LegacyRun {
  outcome: RunOutcome;
  message: string | null;
  /** Active states per step; step 0 is the start. */
  steps: Set<string>[];
  /** What was read to reach each step; null for step 0. */
  consumed: (string | null)[];
  pdaSteps: PDASimulationStep[] | null;
  tmSteps: TMStep[] | null;
  transducerSteps: TransducerStep[] | null;
}

const EMPTY = {
  message: null,
  steps: [],
  consumed: [],
  pdaSteps: null,
  tmSteps: null,
  transducerSteps: null,
};

function failed(message: string): LegacyRun {
  return { ...EMPTY, outcome: 'error', message };
}

/** Files from before the machine kind was stored: the labels tell what they are. */
function guessType(nodes: AutomataNode[], edges: AutomataEdge[]): MachineType {
  const labels = edges.flatMap((e) => e.symbols);
  if (labels.some((s) => /;.*,\s*[LRS]/.test(s))) return 'tm';
  if (labels.some((s) => s.includes('/') && !s.includes(';'))) return 'mealy';
  if (nodes.some((n) => n.mooreOutput !== undefined)) return 'moore';
  return labels.some((s) => s.includes(';')) ? 'pda' : 'fa';
}

export function runLegacy(
  type: MachineType | null,
  nodes: AutomataNode[],
  edges: AutomataEdge[],
  input: string,
): LegacyRun {
  try {
    switch (type ?? guessType(nodes, edges)) {
      case 'mtm':
        return failed('Multi-tape machines cannot run yet.');
      case 'pda':
        return runPda(nodes, edges, input);
      case 'tm':
        return runTm(nodes, edges, input);
      case 'mealy':
        return runTransducer('mealy', nodes, edges, input);
      case 'moore':
        return runTransducer('moore', nodes, edges, input);
      default:
        return runFa(nodes, edges, input);
    }
  } catch (err) {
    return failed(err instanceof Error ? err.message : String(err));
  }
}

function runFa(nodes: AutomataNode[], edges: AutomataEdge[], input: string): LegacyRun {
  const result = buildAndSimulate(nodes, edges, input);
  if ('kind' in result) {
    return failed(
      result.kind === 'ENGINE_ERROR'
        ? result.message
        : 'The automaton must have exactly one initial state.',
    );
  }
  return {
    ...EMPTY,
    outcome: result.accepted ? 'accepted' : 'rejected',
    steps: [result.initialStep, ...result.steps],
    consumed: [null, ...Array.from(input)],
  };
}

function runPda(nodes: AutomataNode[], edges: AutomataEdge[], input: string): LegacyRun {
  const { pda, error } = buildPDAFromCanvas(nodes, edges);
  if (!pda) return failed(error ?? 'This pushdown automaton cannot run.');
  const { steps: pdaSteps, limitReached } = pda.run(input, input.length);
  const accepted = pdaSteps.some((s) => s.accepted);
  return {
    ...EMPTY,
    outcome: accepted ? 'accepted' : limitReached ? 'limit' : 'rejected',
    steps: pdaSteps.map((s) => new Set(s.configurations.map((c) => c.stateId))),
    consumed: pdaSteps.map((_, i) => (i === 0 ? null : (input[i - 1] ?? null))),
    pdaSteps,
  };
}

function runTm(nodes: AutomataNode[], edges: AutomataEdge[], input: string): LegacyRun {
  const { tm, error } = buildTMFromCanvas(nodes, edges);
  if (!tm) return failed(error ?? 'This Turing machine cannot run.');
  const { accepted, halted, steps: tmSteps } = tm.simulate(input);
  const read = (s: TMStep): string => s.tapeSnapshot[s.headPosition] ?? tm.data.blankSymbol;
  return {
    ...EMPTY,
    outcome: !halted ? 'limit' : accepted ? 'accepted' : 'rejected',
    steps: tmSteps.map((s) => new Set([s.stateId])),
    consumed: tmSteps.map((_, i) => (i === 0 ? null : read(tmSteps[i - 1]))),
    tmSteps,
  };
}

function runTransducer(
  type: 'mealy' | 'moore',
  nodes: AutomataNode[],
  edges: AutomataEdge[],
  input: string,
): LegacyRun {
  const built =
    type === 'mealy' ? buildMealyFromCanvas(nodes, edges) : buildMooreFromCanvas(nodes, edges);
  const machine = 'mealy' in built ? built.mealy : 'moore' in built ? built.moore : undefined;
  if (!machine) return failed(built.error ?? 'This machine cannot run.');
  const { steps, message } = machine.simulate(input);
  let transducerSteps = steps;
  if (type === 'mealy') {
    // Unlike the Moore engine, the Mealy engine does not report the start.
    const start: TransducerStep = {
      stepIndex: 0,
      stateId: machine.getData().initialStateId,
      inputConsumed: '',
      outputProduced: '',
      cumulativeOutput: '',
      remainingInput: input,
    };
    transducerSteps = [start, ...transducerSteps.map((s, i) => ({ ...s, stepIndex: i + 1 }))];
  }
  return {
    ...EMPTY,
    outcome: message === null ? 'accepted' : 'error',
    message,
    steps: transducerSteps.map((s) => new Set([s.stateId])),
    consumed: transducerSteps.map((s, i) => (i === 0 ? null : s.inputConsumed)),
    transducerSteps,
  };
}
