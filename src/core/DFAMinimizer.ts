/**
 * DFAMinimizer — State Minimization via Table-Filling & Equivalence Partitioning
 *
 * This module is pure TypeScript: zero UI, zero React, zero DOM.
 */
import { DFA } from './DFA';
import { applyCircularLayout } from './layout/graphLayout';
import type { DFAData, State, Transition } from '../types/automata';
import type { AutomataEdge, AutomataNode } from '../types/ui';

export interface MinimizationResult {
  unreachableStates: string[];
  /** "qA,qB" where qA < qB. Computed on first use: its size grows with the square of the states. */
  readonly distinguishablePairs: Set<string>;
  /** Final equivalence classes. If `trapAdded`, one of them contains TRAP_ID. */
  partitions: Set<string>[];
  /** The partition after every round, starting with accepting / not accepting. */
  partitionSteps: Set<string>[][];
  /** Whether missing transitions made an implicit trap state necessary. */
  trapAdded: boolean;
  minimalDFA: DFA;
}

/** The implicit trap state. No real state has an empty id. */
export const TRAP_ID = '';

export const DFAMinimizer = {
  /**
   * Helper to create a canonical pair key for two state IDs.
   */
  makePairKey(stateA: string, stateB: string): string {
    return stateA < stateB ? `${stateA},${stateB}` : `${stateB},${stateA}`;
  },

  /**
   * Helper to convert visual canvas nodes/edges to DFAData.
   */
  buildDFADataFromCanvas(
    nodes: AutomataNode[],
    edges: AutomataEdge[],
  ): { dfaData?: DFAData; error?: string } {
    const initialNodes = nodes.filter((n) => n.isInitial);
    if (initialNodes.length !== 1) {
      return { error: 'Automaton must have exactly one initial state.' };
    }

    const alphabet = new Set<string>();
    for (const e of edges) {
      for (const s of e.symbols) {
        if (s === 'ε' || s === '') {
          return {
            error: 'Automaton contains epsilon (ε) transitions. Convert NFA to DFA first.',
          };
        }
        alphabet.add(s);
      }
    }

    const stateMap = new Map<string, State>();
    for (const n of nodes) {
      stateMap.set(n.id, {
        id: n.id,
        name: n.label,
        isInitial: n.isInitial,
        isAccepting: n.isAccepting,
      });
    }

    const transitions: Transition[] = [];
    const seen = new Set<string>();

    for (const e of edges) {
      for (const s of e.symbols) {
        const key = `${e.source}:${s}`;
        if (seen.has(key)) {
          return {
            error: `Nondeterministic branch detected at state for symbol "${s}". Convert NFA to DFA first.`,
          };
        }
        seen.add(key);
        transitions.push({
          fromStateId: e.source,
          toStateId: e.target,
          symbol: s,
        });
      }
    }

    return {
      dfaData: {
        states: stateMap,
        alphabet,
        transitions,
      },
    };
  },

  /**
   * Converts a minimal DFA back into visual AutomataNode[] and AutomataEdge[].
   */
  minimalDfaToVisualGraph(minimalDfa: DFA): {
    nodes: AutomataNode[];
    edges: AutomataEdge[];
  } {
    const rawNodes: AutomataNode[] = [];
    for (const s of minimalDfa.data.states.values()) {
      rawNodes.push({
        id: s.id,
        position: { x: 0, y: 0 },
        label: s.name,
        isInitial: s.isInitial,
        isAccepting: s.isAccepting,
      });
    }

    const nodes = applyCircularLayout(rawNodes);

    const edgeMap = new Map<string, { source: string; target: string; symbols: Set<string> }>();
    for (const t of minimalDfa.data.transitions) {
      const pairKey = `${t.fromStateId}->${t.toStateId}`;
      let entry = edgeMap.get(pairKey);
      if (!entry) {
        entry = { source: t.fromStateId, target: t.toStateId, symbols: new Set() };
        edgeMap.set(pairKey, entry);
      }
      entry.symbols.add(t.symbol);
    }

    const edges: AutomataEdge[] = [];
    let edgeIndex = 0;
    for (const entry of edgeMap.values()) {
      edges.push({
        id: `e_min_${edgeIndex.toString()}`,
        source: entry.source,
        target: entry.target,
        symbols: Array.from(entry.symbols),
      });
      edgeIndex++;
    }

    return { nodes, edges };
  },

  /**
   * Finds all states reachable from the initial state via transitions.
   */
  getReachableStates(dfa: DFAData): {
    reachable: State[];
    unreachable: string[];
  } {
    let initial: State | undefined;
    for (const state of dfa.states.values()) {
      if (state.isInitial) {
        initial = state;
        break;
      }
    }

    if (!initial) {
      return { reachable: [], unreachable: Array.from(dfa.states.keys()) };
    }

    // Build adjacency list
    const adj = new Map<string, Set<string>>();
    for (const stateId of dfa.states.keys()) {
      adj.set(stateId, new Set());
    }
    for (const t of dfa.transitions) {
      adj.get(t.fromStateId)?.add(t.toStateId);
    }

    // BFS
    const visited = new Set<string>([initial.id]);
    const queue: string[] = [initial.id];

    while (queue.length > 0) {
      const curr = queue.shift();
      if (!curr) continue;
      const neighbors = adj.get(curr);
      if (neighbors) {
        for (const neighbor of neighbors) {
          if (!visited.has(neighbor)) {
            visited.add(neighbor);
            queue.push(neighbor);
          }
        }
      }
    }

    const reachable: State[] = [];
    const unreachable: string[] = [];

    for (const [id, state] of dfa.states) {
      if (visited.has(id)) {
        reachable.push(state);
      } else {
        unreachable.push(id);
      }
    }

    return { reachable, unreachable };
  },

  /**
   * Whether each pair of reachable states can be told apart by some word.
   */
  getDistinguishableTable(dfa: DFAData): Map<string, Map<string, boolean>> {
    const { partitions } = this.minimize(dfa);
    const classOf = new Map(partitions.flatMap((part) => [...part].map((id) => [id, part])));
    classOf.delete(TRAP_ID);
    return new Map(
      [...classOf].map(([a, classA]) => [
        a,
        new Map([...classOf].map(([b, classB]) => [b, classA !== classB])),
      ]),
    );
  },

  /**
   * Minimizes a DFA by partition refinement (Moore). A missing transition goes to an implicit
   * trap state, so a state from which nothing can be accepted is equivalent to "no transition".
   */
  minimize(dfa: DFAData): MinimizationResult {
    const { reachable, unreachable } = this.getReachableStates(dfa);
    if (reachable.length === 0) {
      throw new Error('DFA minimization failed: no reachable states.');
    }

    const alphabet = [...dfa.alphabet];
    const states = new Map(reachable.map((s) => [s.id, s]));
    const delta = new Map<string, Map<string, string>>(
      reachable.map((s) => [s.id, new Map<string, string>()]),
    );
    for (const t of dfa.transitions) delta.get(t.fromStateId)?.set(t.symbol, t.toStateId);
    const target = (id: string, symbol: string): string => delta.get(id)?.get(symbol) ?? TRAP_ID;

    const trapAdded = [...delta.values()].some((row) => row.size < alphabet.length);
    const ids = trapAdded ? [...states.keys(), TRAP_ID] : [...states.keys()];

    /** Groups states with the same key; groups keep the order of their first state. */
    const group = (keyOf: (id: string) => string): Set<string>[] => {
      const groups = new Map<string, Set<string>>();
      for (const id of ids) {
        const key = keyOf(id);
        const members = groups.get(key);
        if (members) members.add(id);
        else groups.set(key, new Set([id]));
      }
      return [...groups.values()];
    };

    let partitions = group((id) => String(states.get(id)?.isAccepting ?? false));
    const partitionSteps = [partitions];
    for (;;) {
      const indexOf = new Map(partitions.flatMap((part, i) => [...part].map((id) => [id, i])));
      const refined = group((id) =>
        [id, ...alphabet.map((symbol) => target(id, symbol))]
          .map((member) => indexOf.get(member))
          .join(),
      );
      if (refined.length === partitions.length) break;
      partitions = refined;
      partitionSteps.push(partitions);
    }

    // The class of the trap is only shown when it is where the machine starts.
    const shown = partitions.filter(
      (part) => !part.has(TRAP_ID) || [...part].some((id) => states.get(id)?.isInitial),
    );
    const minimalId = new Map(
      shown.flatMap((part, i) => [...part].map((id) => [id, `q_min_${i.toString()}`])),
    );
    const minimalStates: State[] = shown.map((part, i) => {
      const members = [...part].flatMap((id) => states.get(id) ?? []);
      return {
        id: `q_min_${i.toString()}`,
        name: `{${members.map((s) => s.name).join(',')}}`,
        isInitial: members.some((s) => s.isInitial),
        isAccepting: members.some((s) => s.isAccepting),
      };
    });

    // The DFA class wants at least one letter; without transitions the letter does not matter.
    const minimalDFA = new DFA(minimalStates, alphabet.length > 0 ? dfa.alphabet : new Set(['a']));
    for (const part of shown) {
      const [member] = part;
      const from = minimalId.get(member);
      // The initial class stays without transitions if it can never accept.
      if (from === undefined || part.has(TRAP_ID)) continue;
      for (const symbol of alphabet) {
        const to = minimalId.get(target(member, symbol));
        if (to !== undefined) minimalDFA.addTransition(from, to, symbol);
      }
    }

    let pairs: Set<string> | null = null;
    return {
      unreachableStates: unreachable,
      get distinguishablePairs(): Set<string> {
        pairs ??= pairsApart(partitions);
        return pairs;
      },
      partitions,
      partitionSteps,
      minimalDFA,
      trapAdded,
    };
  },
};

function pairsApart(partitions: Set<string>[]): Set<string> {
  const pairs = new Set<string>();
  for (const [i, first] of partitions.entries()) {
    for (const second of partitions.slice(i + 1)) {
      for (const a of first) {
        for (const b of second) {
          if (a !== TRAP_ID && b !== TRAP_ID) pairs.add(DFAMinimizer.makePairKey(a, b));
        }
      }
    }
  }
  return pairs;
}
