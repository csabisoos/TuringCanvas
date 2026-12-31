import { beforeEach, describe, expect, it } from 'vitest';
import { runLegacy } from '../store/legacyRun';
import { useAutomataStore, type MachineType } from '../store/useAutomataStore';
import type { AutomataEdge, AutomataNode } from '../types/ui';

const state = (id: string, flags: Partial<AutomataNode> = {}): AutomataNode => ({
  id,
  label: id,
  position: { x: 0, y: 0 },
  isInitial: false,
  isAccepting: false,
  ...flags,
});
const edge = (source: string, target: string, ...symbols: string[]): AutomataEdge => ({
  id: `${source}-${target}`,
  source,
  target,
  symbols,
});

/** Reads one a, keeps Z, and is stuck on every further letter in an accepting state. */
const stuckPda = {
  nodes: [state('q0', { isInitial: true }), state('q1', { isAccepting: true })],
  edges: [edge('q0', 'q1', 'a, Z; Z')],
};
const loopingTm = {
  nodes: [state('q0', { isInitial: true, isAccepting: true })],
  edges: [edge('q0', 'q0', '□; □, R')],
};
const mealy = {
  nodes: [state('q0', { isInitial: true }), state('q1')],
  edges: [edge('q0', 'q1', 'a/x'), edge('q1', 'q0', 'a/y')],
};

const store = useAutomataStore.getState;
function load(
  machineType: MachineType,
  graph: { nodes: AutomataNode[]; edges: AutomataEdge[] },
): void {
  useAutomataStore.setState({ machineType, ...graph });
}
function stepToEnd(input: string): void {
  store().startSimulation(input);
  while (store().currentStepIndex < store().simulationSteps.length - 1) {
    const before = store().currentStepIndex;
    store().stepForward();
    if (store().currentStepIndex === before) throw new Error(`Stuck at step ${String(before)}`);
  }
}

beforeEach(() => {
  useAutomataStore.setState(useAutomataStore.getInitialState());
});

describe('runLegacy', () => {
  it('writes nothing for the output ε', () => {
    const silent = {
      nodes: mealy.nodes,
      edges: [edge('q0', 'q1', 'a/ε'), edge('q1', 'q0', 'a/y')],
    };
    const run = runLegacy('mealy', silent.nodes, silent.edges, 'aa');
    expect(run.transducerSteps?.map((s) => s.cumulativeOutput)).toEqual(['', '', 'y']);
    const moore = runLegacy(
      'moore',
      [state('q0', { isInitial: true, mooreOutput: 'ε' })],
      [edge('q0', 'q0', 'a')],
      'a',
    );
    expect(moore.transducerSteps?.map((s) => s.cumulativeOutput)).toEqual(['', '']);
  });

  it('rejects when a pushdown automaton is stuck in an accepting state', () => {
    expect(runLegacy('pda', stuckPda.nodes, stuckPda.edges, 'aab').outcome).toBe('rejected');
    expect(runLegacy('pda', stuckPda.nodes, stuckPda.edges, 'a').outcome).toBe('accepted');
  });

  it('reads more than 100 letters with a pushdown automaton', () => {
    const nodes = [state('q0', { isInitial: true, isAccepting: true })];
    const edges = [edge('q0', 'q0', 'a, Z; Z')];
    expect(runLegacy('pda', nodes, edges, 'a'.repeat(150)).outcome).toBe('accepted');
  });

  it('has no verdict for a Turing machine that never halts', () => {
    expect(runLegacy('tm', loopingTm.nodes, loopingTm.edges, '').outcome).toBe('limit');
  });

  it('says that multi-tape machines cannot run yet', () => {
    expect(runLegacy('mtm', loopingTm.nodes, loopingTm.edges, '')).toMatchObject({
      outcome: 'error',
      message: 'Multi-tape machines cannot run yet.',
    });
  });

  it('trusts the machine kind, not the punctuation in the labels', () => {
    const nodes = [state('q0', { isInitial: true }), state('q1', { isAccepting: true })];
    expect(runLegacy('fa', nodes, [edge('q0', 'q1', '/')], '/').outcome).toBe('accepted');
    expect(runLegacy('fa', nodes, [edge('q0', 'q1', ';')], ';').outcome).toBe('accepted');
    expect(runLegacy(null, stuckPda.nodes, stuckPda.edges, 'aab').outcome).toBe('rejected');
  });

  it('reports a missing initial state for every machine', () => {
    for (const type of ['fa', 'pda', 'tm', 'mealy', 'moore'] as const) {
      const run = runLegacy(type, [state('q0')], [], 'a');
      expect(run.outcome).toBe('error');
      expect(run.message).toMatch(/exactly one initial state/);
    }
  });
});

describe('the store shows the verdict of the engine', () => {
  it('rejects the stuck pushdown automaton in single, fast and batch run', () => {
    load('pda', stuckPda);
    stepToEnd('aab');
    expect(store().simulationAccepted).toBe(false);
    store().jumpToStep(0);
    expect(store().simulationAccepted).toBeNull();
    store().jumpToStep(store().simulationSteps.length - 1);
    expect(store().simulationAccepted).toBe(false);

    store().runFastSimulation('aab');
    expect(store().fastRunResult).toMatchObject({ accepted: false, outcome: 'rejected' });

    store().addTestCase('aab', 'reject');
    store().addTestCase('a', 'accept');
    store().runAllTestCases();
    expect(store().testCases.map((t) => [t.actual, t.passed])).toEqual([
      ['reject', true],
      ['accept', true],
    ]);
  });

  it('shows no verdict when the step limit is reached', () => {
    load('tm', loopingTm);
    stepToEnd('');
    expect(store().simulationAccepted).toBeNull();
    expect(store().simulationOutcome).toBe('limit');

    store().runFastSimulation('');
    expect(store().fastRunResult?.outcome).toBe('limit');

    store().addTestCase('', 'accept');
    store().runAllTestCases();
    expect(store().testCases[0]).toMatchObject({ actual: 'limit', passed: false });
  });

  it('steps a Mealy machine to the end with its output', () => {
    load('mealy', mealy);
    stepToEnd('aaa');
    const { transducerSteps, currentStepIndex, activeNodeIds } = store();
    expect(currentStepIndex).toBe(3);
    expect([...activeNodeIds]).toEqual(['q1']);
    expect(transducerSteps?.map((s) => s.cumulativeOutput)).toEqual(['', 'x', 'xy', 'xyx']);
  });

  it('keeps the steps of a Mealy machine that has no transition', () => {
    load('mealy', mealy);
    stepToEnd('ab');
    expect(store().currentStepIndex).toBe(1);
    expect(store().simulationError).toBe('q1 has no transition for b.');
  });

  it('shows what a Turing machine read in the fast run', () => {
    load('tm', {
      nodes: [state('q0', { isInitial: true }), state('q1', { isAccepting: true })],
      edges: [edge('q0', 'q0', 'a; b, R'), edge('q0', 'q1', '□; □, S')],
    });
    store().runFastSimulation('a');
    expect(store().fastRunResult?.trace.map((t) => t.symbolConsumed)).toEqual([null, 'a', '□']);
  });
});

describe('pushdown automata that grow', () => {
  it('stop without a verdict instead of using up the memory', () => {
    const nodes = [state('q0', { isInitial: true, isAccepting: true }), state('q1')];
    const edges = [
      edge('q0', 'q0', 'ε, ε; A', 'a, A; ε'),
      edge('q0', 'q1', 'b, ε; ε'),
      edge('q1', 'q1', 'ε, ε; A'),
    ];
    const start = performance.now();
    expect(runLegacy('pda', nodes, edges, 'ab').outcome).toBe('limit');
    expect(runLegacy('pda', nodes, edges, 'aaaa').outcome).not.toBe('rejected');
    expect(performance.now() - start).toBeLessThan(3000);
  });

  it('follow a long chain of ε-moves to its end', () => {
    const nodes = Array.from({ length: 131 }, (_, i) =>
      state(`q${String(i)}`, { isInitial: i === 0, isAccepting: i === 130 }),
    );
    const edges = nodes.slice(1).map((n, i) => edge(`q${String(i)}`, n.id, 'ε, ε; ε'));
    expect(runLegacy('pda', nodes, edges, '').outcome).toBe('accepted');
    expect(runLegacy('pda', nodes, edges, 'a').outcome).toBe('rejected');
  });
});
