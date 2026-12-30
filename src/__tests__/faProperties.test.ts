import { describe, expect, it } from 'vitest';
import { checkEquivalence } from '../core/automataEquivalence';
import { DFAMinimizer, type MinimizationResult } from '../core/DFAMinimizer';
import {
  completePowerset,
  initPowersetStep,
  powersetToVisualGraph,
} from '../core/powersetStepEngine';
import { completeDFA } from '../core/trapStateGenerator';
import type { DFAData } from '../types/automata';
import type { AutomataNode } from '../types/ui';
import { accepts, randomDfa, randomNfa, rng, wordsUpTo, type RandomGraph } from './helpers/random';

const WORDS = wordsUpTo(['a', 'b'], 6);
const seeds = (count: number): number[] => Array.from({ length: count }, (_, i) => i + 1);

const state = (id: string, isInitial: boolean, isAccepting: boolean): AutomataNode => ({
  id,
  label: id,
  position: { x: 0, y: 0 },
  isInitial,
  isAccepting,
});

function toData(graph: RandomGraph): DFAData {
  const { dfaData, error } = DFAMinimizer.buildDFADataFromCanvas(graph.nodes, graph.edges);
  if (!dfaData) throw new Error(error);
  return dfaData;
}

function determinise(graph: RandomGraph): RandomGraph {
  const { nodes, edges } = graph;
  return powersetToVisualGraph(completePowerset(initPowersetStep(nodes, edges), nodes, edges));
}

function minimise(graph: RandomGraph): MinimizationResult & { graph: RandomGraph } {
  const result = DFAMinimizer.minimize(toData(graph));
  return { ...result, graph: DFAMinimizer.minimalDfaToVisualGraph(result.minimalDFA) };
}

/** "The k-th letter from the end is a" needs 2^k subsets. */
function kthFromEnd(k: number): RandomGraph {
  const nodes = Array.from({ length: k + 1 }, (_, i) => state(`q${String(i)}`, i === 0, i === k));
  const next = nodes.slice(1).map((node, i) => ({
    id: node.id,
    source: `q${String(i)}`,
    target: node.id,
    symbols: i === 0 ? ['a'] : ['a', 'b'],
  }));
  return {
    nodes,
    edges: [{ id: 'loop', source: 'q0', target: 'q0', symbols: ['a', 'b'] }, ...next],
  };
}

describe('NFA → DFA', () => {
  it('finds all 256 subsets for "the 8th letter from the end is a"', () => {
    const { nodes, edges } = kthFromEnd(8);
    const result = completePowerset(initPowersetStep(nodes, edges), nodes, edges);
    expect(result.discoveredSubsets.size).toBe(256);
    expect(result).toMatchObject({ isComplete: true, limitReached: false });
  });

  it('says so when it stops at the limit', () => {
    const { nodes, edges } = kthFromEnd(8);
    const result = completePowerset(initPowersetStep(nodes, edges), nodes, edges, 100);
    expect(result).toMatchObject({ isComplete: false, limitReached: true });
  });

  it('keeps the language', () => {
    const wrong = seeds(200).filter((seed) => {
      const nfa = randomNfa(rng(seed));
      const dfa = determinise(nfa);
      return WORDS.some((word) => accepts(nfa, word) !== accepts(dfa, word));
    });
    expect(wrong).toEqual([]);
  });

  it('adds no letter to an automaton without letters', () => {
    const graph = { nodes: [state('q0', true, true)], edges: [] };
    const dfa = determinise(graph);
    expect(dfa.nodes).toHaveLength(1);
    expect(dfa.edges).toEqual([]);
  });
});

describe('minimising', () => {
  it('drops a dead state, because a missing transition means the same', () => {
    const { graph, trapAdded } = minimise({
      nodes: [state('q0', true, false), state('q1', false, true), state('q2', false, false)],
      edges: [
        { id: '1', source: 'q0', target: 'q1', symbols: ['a'] },
        { id: '2', source: 'q0', target: 'q2', symbols: ['b'] },
        { id: '3', source: 'q2', target: 'q2', symbols: ['b'] },
      ],
    });
    expect(graph.nodes).toHaveLength(2);
    expect(trapAdded).toBe(true);
  });

  it('keeps the initial state when nothing is accepted', () => {
    const { graph } = minimise({
      nodes: [state('q0', true, false), state('q1', false, false)],
      edges: [{ id: '1', source: 'q0', target: 'q1', symbols: ['a'] }],
    });
    expect(graph.nodes).toHaveLength(1);
    expect(graph.nodes[0]).toMatchObject({ isInitial: true, isAccepting: false });
  });

  it('works for one state without transitions', () => {
    const { graph } = minimise({ nodes: [state('q0', true, true)], edges: [] });
    expect(graph.nodes).toHaveLength(1);
    expect(graph.edges).toEqual([]);
  });

  it('records every round of splitting', () => {
    // a chain q0 → q1 → q2 → q3 (accepting): each round separates one more state
    const nodes = ['q0', 'q1', 'q2', 'q3'].map((id, i) => state(id, i === 0, i === 3));
    const { partitionSteps, partitions } = minimise({
      nodes,
      edges: [0, 1, 2, 3].map((i) => ({
        id: String(i),
        source: `q${String(i)}`,
        target: `q${String(Math.min(i + 1, 3))}`,
        symbols: ['a'],
      })),
    });
    expect(partitionSteps.map((step) => step.length)).toEqual([2, 3, 4]);
    expect(partitionSteps[partitionSteps.length - 1]).toEqual(partitions);
  });

  it('keeps the language and leaves no two equivalent states in partial DFAs', () => {
    const wrong = seeds(200).filter((seed) => {
      const dfa = randomDfa(rng(seed), { partial: true });
      const { graph } = minimise(dfa);
      if (WORDS.some((word) => accepts(dfa, word) !== accepts(graph, word))) return true;
      const languages = graph.nodes.map((start) => {
        const nodes = graph.nodes.map((n) => ({ ...n, isInitial: n.id === start.id }));
        return WORDS.map((word) => (accepts({ ...graph, nodes }, word) ? '1' : '0')).join('');
      });
      return new Set(languages).size !== languages.length;
    });
    expect(wrong).toEqual([]);
  });
});

describe('comparing', () => {
  it('calls a DFA and its minimal DFA equivalent', () => {
    const wrong = seeds(200).filter((seed) => {
      const dfa = determinise(randomNfa(rng(seed)));
      return !checkEquivalence(toData(dfa), toData(minimise(dfa).graph)).areEquivalent;
    });
    expect(wrong).toEqual([]);
  });

  it('is right about random pairs, with a true counterexample', () => {
    let different = 0;
    for (const seed of seeds(200)) {
      const first = randomDfa(rng(seed), { partial: true });
      const second = randomDfa(rng(seed + 1000), { partial: true });
      const { areEquivalent, counterexample } = checkEquivalence(toData(first), toData(second));
      if (areEquivalent) {
        expect(WORDS.filter((word) => accepts(first, word) !== accepts(second, word))).toEqual([]);
      } else {
        different++;
        const word = counterexample ?? '';
        expect(accepts(first, word)).not.toBe(accepts(second, word));
      }
    }
    expect(different).toBeGreaterThan(50);
  });
});

describe('completing', () => {
  function deepFreeze<T>(value: T): T {
    if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
      Object.freeze(value);
      Object.values(value).forEach(deepFreeze);
    }
    return value;
  }

  it('leaves its input unchanged', () => {
    const graph = deepFreeze({
      nodes: [state('q0', true, true), state('trap', false, false)],
      edges: [
        { id: '1', source: 'q0', target: 'trap', symbols: ['a'] },
        { id: '2', source: 'trap', target: 'trap', symbols: ['a'] },
        { id: '3', source: 'q0', target: 'q0', symbols: ['c'] },
      ],
    });
    const { nodes, edges } = completeDFA(graph.nodes, graph.edges);
    expect(nodes).toHaveLength(2);
    expect(edges.flatMap((e) => e.symbols)).toHaveLength(4);
  });

  it('keeps the language, also when an accepting state is called trap', () => {
    const wrong = seeds(100).filter((seed) => {
      const dfa = randomDfa(rng(seed), { partial: true });
      for (const node of dfa.nodes) if (node.isAccepting) node.label = 'trap';
      const complete = completeDFA(dfa.nodes, dfa.edges);
      const ids = new Set(complete.nodes.map((n) => n.id));
      return (
        ids.size !== complete.nodes.length ||
        WORDS.some((word) => accepts(dfa, word) !== accepts(complete, word))
      );
    });
    expect(wrong).toEqual([]);
  });

  it('does nothing without letters', () => {
    const nodes = [state('q0', true, false)];
    expect(completeDFA(nodes, [])).toEqual({ nodes, edges: [] });
  });
});
