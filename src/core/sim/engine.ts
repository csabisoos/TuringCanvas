/**
 * One breadth-first engine for every kind of machine. A step applies one transition, ε-moves
 * included, in every live branch. The kinds only say which configurations follow another one.
 */
import type { GraphDocument } from '../../types/document';
import { finiteFamily } from './finite';
import { pushdownFamily } from './pushdown';
import { transducerFamily } from './transducer';
import { turingFamily } from './turing';
import type { Configuration, Outcome, RunResult, Simulation, SimStep } from './types';

export interface Node {
  stateId: string;
  /** Letters read. */
  position: number;
  /** Equal keys mean equal configurations; a known one is not explored again. */
  key: string;
}

export interface Family<N extends Node = Node> {
  start(): N;
  successors(node: N): { transitionId: string; node: N }[];
  accepted(node: N): boolean;
  view(node: N): Pick<Configuration, 'stack' | 'tapes' | 'output'>;
  result(node: N): { output?: string; tape?: string };
  acceptReason(node: N): string;
  /**
   * all: every configuration of the run; last: those of the last step.
   * isSingle: the run never had two branches at once.
   */
  rejectReason(all: readonly N[], last: readonly N[], isSingle: boolean): string;
}

interface Options {
  maxSteps?: number;
  maxConfigurations?: number;
}

const MAX_CONFIGURATIONS = 50_000;

/** The document must have an initial state; see `firstError` in core/model/diagnose.ts. */
export function createSimulation(
  doc: GraphDocument,
  input: string,
  options: Options = {},
): Simulation {
  const letters = Array.from(input);
  // These always end by themselves within this many steps; the others may run for ever.
  const everyConfiguration = {
    maxSteps: (letters.length + 1) * (doc.states.length + 1),
    ...options,
  };
  const endless = { maxSteps: 1000 + 10 * letters.length, ...options };
  switch (doc.kind) {
    case 'fa':
      return simulate(finiteFamily(doc, letters), input, everyConfiguration);
    case 'mealy':
    case 'moore':
      return simulate(transducerFamily(doc, letters), input, everyConfiguration);
    case 'pda':
      return simulate(pushdownFamily(doc, letters), input, endless);
    case 'tm':
      return simulate(turingFamily(doc, letters), input, endless);
  }
}

interface Entry<N> {
  node: N;
  parentId: number | null;
  transitionId: string | null;
}

function simulate<N extends Node>(
  family: Family<N>,
  input: string,
  options: { maxSteps: number; maxConfigurations?: number },
): Simulation {
  let maxSteps = options.maxSteps;
  let maxConfigurations = options.maxConfigurations ?? MAX_CONFIGURATIONS;
  const entries: Entry<N>[] = [];
  const known = new Set<string>();
  const steps: SimStep[] = [];
  /** Ids of the configurations of the last step. */
  let last: number[] = [];
  let acceptedId: number | null = null;
  /** The step after the last one, computed ahead to know whether there is one. */
  let ahead: Entry<N>[] = [];

  const configuration = (id: number): Configuration => {
    const { node, parentId, transitionId } = entries[id];
    const { stateId, position } = node;
    const base = { id, parentId, transitionId, stateId, position };
    // Stacks and tapes are only built when someone looks: a run can have 50,000 of them.
    return Object.defineProperties(base, {
      stack: { enumerable: true, get: () => family.view(node).stack },
      tapes: { enumerable: true, get: () => family.view(node).tapes },
      output: { enumerable: true, get: () => family.view(node).output },
    });
  };

  /** null: there are more configurations than allowed. */
  function expand(): Entry<N>[] | null {
    const next: Entry<N>[] = [];
    for (const id of last) {
      for (const { transitionId, node } of family.successors(entries[id].node)) {
        if (known.has(node.key)) continue;
        if (entries.length + next.length >= maxConfigurations) {
          for (const entry of next) known.delete(entry.node.key);
          return null;
        }
        known.add(node.key);
        next.push({ node, parentId: id, transitionId });
      }
    }
    return next;
  }

  /** Gives the last step its outcome, if it has one. */
  function settle(): void {
    const set = (outcome: Outcome | null, reason: string | null): void => {
      steps[steps.length - 1] = { ...steps[steps.length - 1], outcome, reason };
    };
    const nodes = last.map((id) => entries[id].node);
    const accepted = nodes.findIndex((node) => family.accepted(node));
    if (accepted >= 0) {
      acceptedId = last[accepted];
      set('accepted', family.acceptReason(nodes[accepted]));
      return;
    }
    const next = expand();
    const still = 'The machine is still running after';
    if (next === null) {
      const count = maxConfigurations.toLocaleString('en-US');
      set('limit', `${still} exploring ${count} configurations. It may never stop.`);
    } else if (next.length === 0) {
      const all = entries.map((entry) => entry.node);
      set('rejected', family.rejectReason(all, nodes, all.length === steps.length));
    } else {
      ahead = next;
      if (steps.length > maxSteps) {
        const count = maxSteps.toLocaleString('en-US');
        set('limit', `${still} ${count} steps. It may never stop.`);
      } else {
        set(null, null);
      }
    }
  }

  function addStep(added: Entry<N>[]): void {
    last = added.map((entry) => entries.push(entry) - 1);
    ahead = [];
    const configurations = last.map(configuration);
    steps.push({ index: steps.length, configurations, outcome: null, reason: null });
    settle();
  }

  const outcome = (): Outcome | null => steps[steps.length - 1].outcome;

  const start = family.start();
  known.add(start.key);
  addStep([{ node: start, parentId: null, transitionId: null }]);

  return {
    input,
    steps: () => steps,
    outcome,
    next: () => {
      if (outcome() !== null) return null;
      addStep(ahead);
      return steps[steps.length - 1];
    },
    extend: (extraSteps) => {
      if (outcome() !== 'limit') return;
      maxSteps = Math.max(maxSteps, steps.length - 1) + extraSteps;
      maxConfigurations += MAX_CONFIGURATIONS;
      for (const entry of ahead) known.delete(entry.node.key);
      settle();
    },
    acceptedId: () => acceptedId,
    result: (id) => family.result(entries[id].node),
  };
}

export function pathTo(sim: Simulation, configurationId: number): Configuration[] {
  const all = new Map<number, Configuration>();
  for (const step of sim.steps()) for (const c of step.configurations) all.set(c.id, c);
  const path: Configuration[] = [];
  let current = all.get(configurationId);
  while (current) {
    path.push(current);
    current = current.parentId === null ? undefined : all.get(current.parentId);
  }
  return path.reverse();
}

/**
 * The path leads to the configuration that accepts; without one, to the branch of the last step
 * that read most.
 */
export function runToEnd(sim: Simulation): RunResult {
  while (sim.next());
  const steps = sim.steps();
  const last = steps[steps.length - 1];
  const furthest = last.configurations.reduce((a, b) => (b.position > a.position ? b : a));
  const id = sim.acceptedId() ?? furthest.id;
  return {
    outcome: last.outcome ?? 'limit',
    reason: last.reason ?? '',
    steps: steps.length - 1,
    ...sim.result(id),
    path: pathTo(sim, id),
  };
}

export function runBatch(doc: GraphDocument, inputs: string[]): RunResult[] {
  return inputs.map((input) => runToEnd(createSimulation(doc, input)));
}
