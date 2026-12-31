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
  result(node: N): { output?: string; tapes?: string[] };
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
  text: string,
  options: Options = {},
): Simulation {
  // ε is never a letter.
  const input = /^[ελ]$/.test(text) ? '' : text;
  const letters = Array.from(input);
  // These always end by themselves within this many steps; the others may run for ever.
  const all = (letters.length + 1) * (doc.states.length + 1);
  const everyConfiguration = { maxSteps: all, maxConfigurations: all, ...options };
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
  /** Ids of the configurations another one came from. */
  const parents = new Set<number>();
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
    for (const { parentId } of added) if (parentId !== null) parents.add(parentId);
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
    next: (): SimStep | null => {
      if (outcome() !== null) return null;
      addStep(ahead);
      return steps[steps.length - 1];
    },
    extend: (extraSteps): void => {
      if (outcome() !== 'limit') return;
      maxSteps = Math.max(maxSteps, steps.length - 1) + extraSteps;
      maxConfigurations += MAX_CONFIGURATIONS;
      for (const entry of ahead) known.delete(entry.node.key);
      settle();
    },
    movesAfter: (stepIndex): string[] => {
      const next = stepIndex + 1 < steps.length ? steps[stepIndex + 1].configurations : ahead;
      const ids = next.map((c) => c.transitionId).filter((id) => id !== null);
      return [...new Set(ids)];
    },
    acceptedId: () => acceptedId,
    fate: (id): 'accepts' | 'continues' | 'stuck' | 'merged' => {
      const { node } = entries[id];
      if (family.accepted(node)) return 'accepts';
      if (parents.has(id)) return 'continues';
      if (family.successors(node).length === 0) return 'stuck';
      return last.includes(id) && outcome() !== 'rejected' ? 'continues' : 'merged';
    },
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

/** The verdict, and the configuration that shows it: the accepting one or the one that read most. */
function finish(sim: Simulation): { id: number; result: RunResult } {
  while (sim.next());
  const steps = sim.steps();
  const last = steps[steps.length - 1];
  const furthest = last.configurations.reduce((a, b) => (b.position > a.position ? b : a));
  const id = sim.acceptedId() ?? furthest.id;
  const result = {
    outcome: last.outcome ?? 'limit',
    reason: last.reason ?? '',
    steps: steps.length - 1,
    ...sim.result(id),
  };
  return { id, result };
}

/** With the path to the configuration that shows the verdict. */
export function runToEnd(sim: Simulation): RunResult & { path: Configuration[] } {
  const { id, result } = finish(sim);
  // Copies, because the originals keep the whole simulation in memory.
  return { ...result, path: pathTo(sim, id).map((configuration) => ({ ...configuration })) };
}

export function runBatch(doc: GraphDocument, inputs: string[]): RunResult[] {
  return inputs.map((input) => finish(createSimulation(doc, input)).result);
}
