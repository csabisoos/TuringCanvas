import type { AutomataNode, AutomataEdge } from '../types/ui';
import { NFA } from './NFA';
import { EPSILON } from '../types/automata';
import type { State } from '../types/automata';
import { applyCircularLayout } from './layout/graphLayout';

export interface PowersetStepState {
  alphabet: string[];
  /** The names of the old states by id. */
  names: Map<string, string>;
  discoveredSubsets: Map<string, Set<string>>;
  unexpandedSubsets: string[];
  transitions: { fromKey: string; symbol: string; toKey: string }[];
  initialKey: string;
  acceptingKeys: Set<string>;
  isComplete: boolean;
  /** True when the construction stopped because it needs more than the allowed subsets. */
  limitReached: boolean;
}

export const MAX_SUBSETS = 4096;
export const SUBSET_LIMIT_MESSAGE =
  'This automaton needs more than 4,096 states as a DFA. Reduce it first.';

export function setKey(s: Set<string>): string {
  return [...s].sort().join('|') || '∅';
}

function buildCoreNFA(
  nodes: AutomataNode[],
  edges: AutomataEdge[],
): { nfa: NFA; alphabet: string[] } {
  const initialNodes = nodes.filter((n) => n.isInitial);
  if (initialNodes.length !== 1) {
    throw new Error('Graph must have exactly one initial state for powerset construction.');
  }

  const alphabetSet = new Set<string>();
  for (const edge of edges) {
    for (const sym of edge.symbols) {
      const norm = sym === 'ε' ? EPSILON : sym;
      if (norm !== EPSILON) {
        alphabetSet.add(norm);
      }
    }
  }

  // Sorted, so that sets are found in the order in which a table is filled.
  const alphabet = Array.from(alphabetSet).sort();

  const coreStates: State[] = nodes.map((n) => ({
    id: n.id,
    name: n.label || n.id,
    isInitial: n.isInitial,
    isAccepting: n.isAccepting,
  }));

  // The NFA class wants at least one letter; the construction itself does not.
  const nfa = new NFA(coreStates, new Set(alphabet.length > 0 ? alphabet : ['a']));

  for (const edge of edges) {
    for (const sym of edge.symbols) {
      const norm = sym === 'ε' ? EPSILON : sym;
      nfa.addTransition(edge.source, edge.target, norm);
    }
  }

  return { nfa, alphabet };
}

function move(nfa: NFA, currentStates: Set<string>, symbol: string): Set<string> {
  const result = new Set<string>();
  for (const t of nfa.data.transitions) {
    if (t.symbol === symbol && currentStates.has(t.fromStateId)) {
      result.add(t.toStateId);
    }
  }
  return result;
}

export function initPowersetStep(nodes: AutomataNode[], edges: AutomataEdge[]): PowersetStepState {
  const { nfa, alphabet } = buildCoreNFA(nodes, edges);

  const initialNode = nodes.find((n) => n.isInitial);
  if (!initialNode) {
    throw new Error('Graph must have an initial state for powerset construction.');
  }
  const startSubset = nfa.getEpsilonClosure(new Set([initialNode.id]));
  const startKey = setKey(startSubset);

  const discoveredSubsets = new Map<string, Set<string>>();
  discoveredSubsets.set(startKey, startSubset);

  const acceptingKeys = new Set<string>();
  for (const id of startSubset) {
    const n = nodes.find((node) => node.id === id);
    if (n?.isAccepting) {
      acceptingKeys.add(startKey);
      break;
    }
  }

  return {
    alphabet,
    names: new Map(nodes.map((n) => [n.id, n.label])),
    discoveredSubsets,
    unexpandedSubsets: [startKey],
    transitions: [],
    initialKey: startKey,
    acceptingKeys,
    isComplete: false,
    limitReached: false,
  };
}

export function expandNextStep(
  state: PowersetStepState,
  nodes: AutomataNode[],
  edges: AutomataEdge[],
): PowersetStepState {
  const next = copyState(state);
  expandFirst(next, buildCoreNFA(nodes, edges).nfa);
  return next;
}

/** Runs the construction to its end, or until more than maxSubsets subsets are needed. */
export function completePowerset(
  state: PowersetStepState,
  nodes: AutomataNode[],
  edges: AutomataEdge[],
  maxSubsets = MAX_SUBSETS,
): PowersetStepState {
  const next = copyState(state);
  const { nfa } = buildCoreNFA(nodes, edges);
  while (!next.isComplete && next.discoveredSubsets.size <= maxSubsets) expandFirst(next, nfa);
  next.limitReached = next.discoveredSubsets.size > maxSubsets;
  if (next.limitReached) next.isComplete = false;
  return next;
}

function copyState(state: PowersetStepState): PowersetStepState {
  return {
    ...state,
    discoveredSubsets: new Map(state.discoveredSubsets),
    unexpandedSubsets: [...state.unexpandedSubsets],
    transitions: [...state.transitions],
    acceptingKeys: new Set(state.acceptingKeys),
  };
}

/** Adds the transitions of the first subset that has none yet. Changes `state`. */
function expandFirst(state: PowersetStepState, nfa: NFA): void {
  const currentKey = state.unexpandedSubsets.shift();
  const currentSubset =
    currentKey === undefined ? undefined : state.discoveredSubsets.get(currentKey);

  if (currentKey !== undefined && currentSubset) {
    for (const symbol of state.alphabet) {
      const nextSubset = nfa.getEpsilonClosure(move(nfa, currentSubset, symbol));
      const nextKey = setKey(nextSubset);
      state.transitions.push({ fromKey: currentKey, symbol, toKey: nextKey });
      if (state.discoveredSubsets.has(nextKey)) continue;

      state.discoveredSubsets.set(nextKey, nextSubset);
      state.unexpandedSubsets.push(nextKey);
      if ([...nextSubset].some((id) => nfa.data.states.get(id)?.isAccepting)) {
        state.acceptingKeys.add(nextKey);
      }
    }
  }

  state.isComplete = state.unexpandedSubsets.length === 0;
}

/** '{q0,q2}', or '∅'. */
export function subsetName(state: PowersetStepState, key: string): string {
  const names = [...(state.discoveredSubsets.get(key) ?? [])].map(
    (id) => state.names.get(id) ?? '',
  );
  names.sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  return names.length === 0 ? '∅' : `{${names.join(',')}}`;
}

export function powersetToVisualGraph(state: PowersetStepState): {
  nodes: AutomataNode[];
  edges: AutomataEdge[];
} {
  const rawNodes: AutomataNode[] = [];

  for (const key of state.discoveredSubsets.keys()) {
    rawNodes.push({
      id: key,
      position: { x: 0, y: 0 },
      label: subsetName(state, key),
      isInitial: key === state.initialKey,
      isAccepting: state.acceptingKeys.has(key),
    });
  }

  // Layout the macro-state nodes neatly around a circle
  const nodes = applyCircularLayout(rawNodes);

  // Group transitions by from -> to
  const edgeMap = new Map<string, { source: string; target: string; symbols: Set<string> }>();
  for (const t of state.transitions) {
    const pairKey = `${t.fromKey}->${t.toKey}`;
    let entry = edgeMap.get(pairKey);
    if (!entry) {
      entry = { source: t.fromKey, target: t.toKey, symbols: new Set() };
      edgeMap.set(pairKey, entry);
    }
    entry.symbols.add(t.symbol);
  }

  const edges: AutomataEdge[] = [];
  let edgeId = 0;
  for (const entry of edgeMap.values()) {
    edges.push({
      id: `e_dfa_${edgeId.toString()}`,
      source: entry.source,
      target: entry.target,
      symbols: Array.from(entry.symbols),
    });
    edgeId++;
  }

  return { nodes, edges };
}
