/**
 * LR(0) / SLR(1) Parsing Suite and Parse Tree Construction
 * Pure TypeScript — zero UI, zero DOM.
 */

import type { GrammarData, ParseOutcome } from '../../types/grammar';
import { endMarker, freshName, parseStepLimit, readWord } from './Grammar';
import { computeFirstSets, computeFollowSets, unexpected } from './LL1Parser';

export interface LR0Item {
  ruleIndex: number;
  lhs: string;
  rhs: string[];
  dot: number;
}

export interface LRState {
  id: number;
  items: LR0Item[];
}

export interface LRTransition {
  fromStateId: number;
  toStateId: number;
  symbol: string;
}

export interface ParseTreeNode {
  id: string;
  label: string;
  children: ParseTreeNode[];
}

export interface LRAction {
  type: 'shift' | 'reduce' | 'accept';
  targetStateId?: number;
  ruleIndex?: number;
}

export interface SLR1TableResult {
  states: LRState[];
  transitions: LRTransition[];
  actionTable: Map<number, Map<string, LRAction[]>>;
  gotoTable: Map<number, Map<string, number>>;
  hasConflicts: boolean;
  rules: { lhs: string; rhs: string[] }[];
}

/** A configuration and the action that follows from it. */
export interface SLR1Step {
  stateStack: number[];
  /** One symbol less than states; the trees above them are `nodes`. */
  symbolStack: string[];
  nodes: ParseTreeNode[];
  /** The input that is left, with the end marker. */
  unread: string[];
  /** null when there is none, or more than one. */
  action: LRAction | null;
  /** The state after the action. */
  nextState: number | null;
}

export interface SLR1SimulationResult {
  outcome: ParseOutcome;
  accepted: boolean;
  error?: string;
  steps: SLR1Step[];
  parseTreeRoot?: ParseTreeNode;
}

function itemKey(item: LR0Item): string {
  return `${String(item.ruleIndex)}:${String(item.dot)}`;
}

function itemsKey(items: LR0Item[]): string {
  return items.map(itemKey).sort().join('|');
}

type Rules = ReadonlyMap<string, LR0Item[]>;

/**
 * Computes the closure of a set of LR(0) items. `starts` has the items a variable begins with.
 */
function closure(initialItems: LR0Item[], starts: Rules): LR0Item[] {
  const items = new Map(initialItems.map((item) => [itemKey(item), item]));
  const added = new Set<string>();
  // The loop also reaches what it adds.
  for (const { rhs, dot } of items.values()) {
    if (dot >= rhs.length || added.has(rhs[dot])) continue;
    added.add(rhs[dot]);
    for (const item of starts.get(rhs[dot]) ?? []) {
      const key = itemKey(item);
      if (!items.has(key)) items.set(key, item);
    }
  }
  return [...items.values()];
}

/** The items after each symbol that stands behind a dot. */
function moves(items: LR0Item[]): Map<string, LR0Item[]> {
  const moved = new Map<string, LR0Item[]>();
  for (const item of items) {
    if (item.dot >= item.rhs.length) continue;
    const symbol = item.rhs[item.dot];
    const same = moved.get(symbol);
    const next = { ...item, dot: item.dot + 1 };
    if (same) same.push(next);
    else moved.set(symbol, [next]);
  }
  return moved;
}

/**
 * Builds the canonical collection of LR(0) item sets and transition DFA.
 */
export function buildLR0ItemSets(g: GrammarData): {
  states: LRState[];
  transitions: LRTransition[];
  rules: { lhs: string; rhs: string[] }[];
} {
  const startPrime = freshName(`${g.startVariable}'`, new Set([...g.variables, ...g.terminals]));
  const augmentedRules: { lhs: string; rhs: string[] }[] = [
    { lhs: startPrime, rhs: [g.startVariable] },
    ...g.productions.map((p) => ({ lhs: p.lhs, rhs: [...p.rhs] })),
  ];

  const variables = new Set(g.variables);
  variables.add(startPrime);

  const allSymbols = new Set<string>();
  for (const v of variables) allSymbols.add(v);
  for (const t of g.terminals) allSymbols.add(t);

  const starts = new Map<string, LR0Item[]>([...variables].map((v) => [v, []]));
  for (const [ruleIndex, { lhs, rhs }] of augmentedRules.entries()) {
    starts.get(lhs)?.push({ ruleIndex, lhs, rhs: rhs[0] === 'ε' ? [] : rhs, dot: 0 });
  }

  // Initial state 0
  const initClosure = closure(starts.get(startPrime) ?? [], starts);

  const states: LRState[] = [{ id: 0, items: initClosure }];
  const stateKeyMap = new Map<string, number>();
  stateKeyMap.set(itemsKey(starts.get(startPrime) ?? []), 0);

  const transitions: LRTransition[] = [];

  let stateIdx = 0;
  while (stateIdx < states.length) {
    const currentState = states[stateIdx];

    const moved = moves(currentState.items);

    for (const sym of allSymbols) {
      const kernel = moved.get(sym);
      if (!kernel) continue;

      // The items before the closure decide what the closure adds.
      const targetKey = itemsKey(kernel);
      let targetStateId = stateKeyMap.get(targetKey);

      if (targetStateId === undefined) {
        targetStateId = states.length;
        stateKeyMap.set(targetKey, targetStateId);
        states.push({ id: targetStateId, items: closure(kernel, starts) });
      }

      transitions.push({
        fromStateId: currentState.id,
        toStateId: targetStateId,
        symbol: sym,
      });
    }

    stateIdx++;
  }

  return {
    states,
    transitions,
    rules: augmentedRules,
  };
}

/**
 * Constructs the SLR(1) ACTION and GOTO tables.
 */
export function buildSLR1Table(g: GrammarData): SLR1TableResult {
  const { states, transitions, rules } = buildLR0ItemSets(g);
  const first = computeFirstSets(g);
  const follow = computeFollowSets(g, first);

  const actionTable = new Map<number, Map<string, LRAction[]>>();
  const gotoTable = new Map<number, Map<string, number>>();
  let hasConflicts = false;

  for (const s of states) {
    actionTable.set(s.id, new Map<string, LRAction[]>());
    gotoTable.set(s.id, new Map<string, number>());
  }

  // 1. Shift actions and GOTO table from transitions
  for (const t of transitions) {
    if (g.terminals.has(t.symbol)) {
      const row = actionTable.get(t.fromStateId);
      const cell = row?.get(t.symbol) ?? [];
      cell.push({ type: 'shift', targetStateId: t.toStateId });
      row?.set(t.symbol, cell);
      if (cell.length > 1) hasConflicts = true;
    } else if (g.variables.has(t.symbol)) {
      const row = gotoTable.get(t.fromStateId);
      row?.set(t.symbol, t.toStateId);
    }
  }

  const end = endMarker(g);
  // 2. Reduce and Accept actions from completed items
  for (const s of states) {
    const row = actionTable.get(s.id);
    if (!row) continue;

    for (const item of s.items) {
      if (item.dot === item.rhs.length) {
        if (item.ruleIndex === 0) {
          // S' -> S . ==> accept on $
          const cell = row.get(end) ?? [];
          cell.push({ type: 'accept' });
          row.set(end, cell);
          if (cell.length > 1) hasConflicts = true;
        } else {
          // A -> alpha . ==> reduce on FOLLOW(A)
          const followSet = follow.get(item.lhs) ?? new Set<string>();
          for (const lookahead of followSet) {
            const cell = row.get(lookahead) ?? [];
            cell.push({ type: 'reduce', ruleIndex: item.ruleIndex });
            row.set(lookahead, cell);
            if (cell.length > 1) hasConflicts = true;
          }
        }
      }
    }
  }

  return {
    states,
    transitions,
    actionTable,
    gotoTable,
    hasConflicts,
    rules,
  };
}

/**
 * Simulates Shift-Reduce SLR(1) parsing and builds the parse tree.
 */
export function simulateSLR1(
  slr: SLR1TableResult,
  g: GrammarData,
  input: string,
  maxSteps?: number,
): SLR1SimulationResult {
  const tokens = readWord(input, g.terminals);
  const limit = maxSteps ?? parseStepLimit(tokens.length);
  const end = endMarker(g);
  tokens.push(end);
  const isEnd = (): boolean => tokenIdx === tokens.length - 1;
  /** The next symbol; a typed $ is not the end, and no table has a column for it. */
  const look = (): string => (tokens[tokenIdx] === end && !isEnd() ? '' : tokens[tokenIdx]);

  const stateStack: number[] = [0];
  const symbolStack: string[] = [];
  const nodeStack: ParseTreeNode[] = [];
  const steps: SLR1Step[] = [];
  let tokenIdx = 0;
  let nodeCount = 0;
  const node = (label: string, children: ParseTreeNode[]): ParseTreeNode => ({
    id: `node_${(++nodeCount).toString()}`,
    label,
    children,
  });
  const record = (action: LRAction | null, nextState: number | null): void => {
    steps.push({
      stateStack: [...stateStack],
      symbolStack: [...symbolStack],
      nodes: [...nodeStack],
      unread: tokens.slice(tokenIdx),
      action,
      nextState,
    });
  };
  const stop = (outcome: ParseOutcome, error: string): SLR1SimulationResult => {
    record(null, null);
    return { outcome, accepted: false, error, steps };
  };

  while (steps.length < limit) {
    const state = stateStack[stateStack.length - 1];
    const token = tokens[tokenIdx];
    const row = slr.actionTable.get(state);
    const actions = row?.get(look()) ?? [];

    if (actions.length === 0) {
      const expected = [...g.terminals, end].filter((t) => row?.has(t));
      return stop('rejected', unexpected(isEnd() ? null : token, expected, end));
    }
    if (actions.length > 1) {
      return stop(
        'conflict',
        `The table has ${actions.length.toString()} entries for state ${state.toString()} and ${token}, so SLR(1) cannot decide.`,
      );
    }
    const [action] = actions;
    if (action.type === 'accept') {
      record(action, null);
      return { outcome: 'accepted', accepted: true, steps, parseTreeRoot: nodeStack[0] };
    }
    if (action.type === 'shift') {
      const next = action.targetStateId ?? 0;
      record(action, next);
      stateStack.push(next);
      symbolStack.push(token);
      nodeStack.push(node(token, []));
      tokenIdx++;
      continue;
    }
    const rule = slr.rules[action.ruleIndex ?? 0];
    const size = rule.rhs[0] === 'ε' ? 0 : rule.rhs.length;
    const kept = nodeStack.length - size;
    const next = slr.gotoTable.get(stateStack[kept])?.get(rule.lhs) ?? 0;
    record(action, next);
    const children = nodeStack.splice(kept);
    symbolStack.splice(kept);
    stateStack.splice(kept + 1);
    nodeStack.push(node(rule.lhs, size === 0 ? [node('ε', [])] : children));
    symbolStack.push(rule.lhs);
    stateStack.push(next);
  }
  return stop('limit', `Stopped after ${limit.toString()} steps without a result.`);
}
