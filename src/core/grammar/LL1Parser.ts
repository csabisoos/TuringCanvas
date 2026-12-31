/**
 * LL(1) Parsing Suite
 * Pure TypeScript — zero UI, zero DOM.
 *
 * Implements:
 * - FIRST set computation
 * - FOLLOW set computation
 * - LL(1) Parse Table construction and conflict detection
 * - Step-by-step LL(1) parsing simulation
 */

import type { GrammarData, ParseOutcome, ProductionRule } from '../../types/grammar';
import { endMarker, parseStepLimit, readWord } from './Grammar';
import type { ParseTreeNode } from './LRParser';

export interface LL1TableResult {
  table: Map<string, Map<string, ProductionRule[]>>;
  hasConflicts: boolean;
  firstSets: Map<string, Set<string>>;
  followSets: Map<string, Set<string>>;
}

/** A configuration and what follows from it. */
export interface LL1Step {
  /** The top is first. */
  stack: string[];
  /** The input that is left, with the end marker. */
  unread: string[];
  /** The rule that is applied next; null when a terminal is read or the parse ends. */
  rule: ProductionRule | null;
}

export interface LL1SimulationResult {
  outcome: ParseOutcome;
  accepted: boolean;
  error?: string;
  steps: LL1Step[];
  parseTreeRoot?: ParseTreeNode;
}

/**
 * Computes FIRST(X) for all symbols in the grammar.
 */
export function computeFirstSets(g: GrammarData): Map<string, Set<string>> {
  const { variables, terminals, productions } = g;
  const first = new Map<string, Set<string>>();

  // Terminals: FIRST(a) = {a}
  for (const t of terminals) {
    first.set(t, new Set([t]));
  }
  first.set('ε', new Set(['ε']));

  // Variables: initialize with empty set
  for (const v of variables) {
    first.set(v, new Set<string>());
  }

  let changed = true;
  while (changed) {
    changed = false;
    for (const p of productions) {
      const vFirst = first.get(p.lhs) ?? new Set<string>();
      first.set(p.lhs, vFirst);

      if (p.rhs.length === 1 && p.rhs[0] === 'ε') {
        if (!vFirst.has('ε')) {
          vFirst.add('ε');
          changed = true;
        }
        continue;
      }

      // FIRST of sequence Y1 Y2 ... Yk
      let allHaveEpsilon = true;
      for (const sym of p.rhs) {
        const symFirst = first.get(sym) ?? new Set<string>();
        for (const item of symFirst) {
          if (item !== 'ε' && !vFirst.has(item)) {
            vFirst.add(item);
            changed = true;
          }
        }
        if (!symFirst.has('ε')) {
          allHaveEpsilon = false;
          break;
        }
      }

      if (allHaveEpsilon && !vFirst.has('ε')) {
        vFirst.add('ε');
        changed = true;
      }
    }
  }

  return first;
}

/**
 * Computes FIRST of a sequence of symbols alpha = X1 X2 ... Xk.
 */
export function computeFirstOfSequence(
  sequence: string[],
  firstSets: Map<string, Set<string>>,
): Set<string> {
  const result = new Set<string>();
  if (sequence.length === 0 || (sequence.length === 1 && sequence[0] === 'ε')) {
    result.add('ε');
    return result;
  }

  let allHaveEpsilon = true;
  for (const sym of sequence) {
    const symFirst = firstSets.get(sym) ?? new Set<string>([sym]);
    for (const item of symFirst) {
      if (item !== 'ε') {
        result.add(item);
      }
    }
    if (!symFirst.has('ε')) {
      allHaveEpsilon = false;
      break;
    }
  }

  if (allHaveEpsilon) {
    result.add('ε');
  }

  return result;
}

/**
 * Computes FOLLOW(A) for all variables in the grammar.
 */
export function computeFollowSets(
  g: GrammarData,
  firstSets: Map<string, Set<string>>,
): Map<string, Set<string>> {
  const { variables, startVariable, productions } = g;
  const follow = new Map<string, Set<string>>();

  for (const v of variables) {
    follow.set(v, new Set<string>());
  }

  // FOLLOW(S) contains $ (end-of-input marker)
  follow.get(startVariable)?.add(endMarker(g));

  let changed = true;
  while (changed) {
    changed = false;
    for (const p of productions) {
      const a = p.lhs;

      for (let i = 0; i < p.rhs.length; i++) {
        const b = p.rhs[i] ?? '';
        if (!variables.has(b)) continue;

        const bFollow = follow.get(b) ?? new Set<string>();
        follow.set(b, bFollow);

        // beta = remaining symbols after B
        const beta = p.rhs.slice(i + 1);
        const betaFirst = computeFirstOfSequence(beta, firstSets);

        // Rule 1: FIRST(beta) \ {ε} subset of FOLLOW(B)
        for (const item of betaFirst) {
          if (item !== 'ε' && !bFollow.has(item)) {
            bFollow.add(item);
            changed = true;
          }
        }

        // Rule 2: If beta derives ε (or beta is empty), FOLLOW(A) subset of FOLLOW(B)
        if (betaFirst.has('ε')) {
          const aFollow = follow.get(a) ?? new Set<string>();
          for (const item of aFollow) {
            if (!bFollow.has(item)) {
              bFollow.add(item);
              changed = true;
            }
          }
        }
      }
    }
  }

  return follow;
}

/**
 * Builds the LL(1) Parse Table M[A, a].
 */
export function buildLL1Table(g: GrammarData): LL1TableResult {
  const firstSets = computeFirstSets(g);
  const followSets = computeFollowSets(g, firstSets);
  const table = new Map<string, Map<string, ProductionRule[]>>();
  let hasConflicts = false;

  for (const v of g.variables) {
    table.set(v, new Map<string, ProductionRule[]>());
  }

  for (const p of g.productions) {
    const a = p.lhs;
    const row = table.get(a) ?? new Map<string, ProductionRule[]>();
    table.set(a, row);

    const rhsFirst = computeFirstOfSequence(p.rhs, firstSets);

    // For each terminal a in FIRST(alpha)
    for (const term of rhsFirst) {
      if (term !== 'ε') {
        const cell = row.get(term) ?? [];
        cell.push(p);
        if (cell.length > 1) {
          hasConflicts = true;
        }
        row.set(term, cell);
      }
    }

    // If ε in FIRST(alpha), for each b in FOLLOW(A)
    if (rhsFirst.has('ε')) {
      const aFollow = followSets.get(a) ?? new Set<string>();
      for (const b of aFollow) {
        const cell = row.get(b) ?? [];
        if (!cell.includes(p)) {
          cell.push(p);
        }
        if (cell.length > 1) {
          hasConflicts = true;
        }
        row.set(b, cell);
      }
    }
  }

  return {
    table,
    hasConflicts,
    firstSets,
    followSets,
  };
}

/**
 * Simulates LL(1) top-down parsing on an input string.
 */
export function simulateLL1(
  table: Map<string, Map<string, ProductionRule[]>>,
  g: GrammarData,
  input: string,
  maxSteps?: number,
): LL1SimulationResult {
  const tokens = readWord(input, g.terminals);
  const limit = maxSteps ?? parseStepLimit(tokens.length);
  const end = endMarker(g);
  tokens.push(end);
  const isEnd = (): boolean => tokenIdx === tokens.length - 1;
  /** The next symbol; a typed $ is not the end, and no table has a column for it. */
  const look = (): string => (tokens[tokenIdx] === end && !isEnd() ? '' : tokens[tokenIdx]);

  let nodeCount = 0;
  const node = (label: string): ParseTreeNode => ({
    id: `node_${(++nodeCount).toString()}`,
    label,
    children: [],
  });
  const root = node(g.startVariable);
  /** The symbols still to be read, as nodes of the tree; the top is at the end. */
  const stack: ParseTreeNode[] = [node(end), root];
  const steps: LL1Step[] = [];
  let tokenIdx = 0;

  const record = (rule: ProductionRule | null): void => {
    steps.push({
      stack: stack.map((n) => n.label).reverse(),
      unread: tokens.slice(tokenIdx),
      rule,
    });
  };
  const stop = (outcome: ParseOutcome, error: string): LL1SimulationResult => {
    record(null);
    return { outcome, accepted: false, error, steps };
  };

  while (steps.length < limit) {
    const top = stack[stack.length - 1];
    const token = tokens[tokenIdx];

    if (stack.length === 1 && tokenIdx === tokens.length - 1) {
      record(null);
      return { outcome: 'accepted', accepted: true, steps, parseTreeRoot: root };
    }

    if (g.variables.has(top.label)) {
      const cell = table.get(top.label)?.get(look()) ?? [];
      if (cell.length === 0) {
        const expected = [...g.terminals, end].filter((t) => table.get(top.label)?.has(t));
        return stop('rejected', unexpected(isEnd() ? null : token, expected, end));
      }
      if (cell.length > 1) {
        return stop(
          'conflict',
          `The table has ${cell.length.toString()} entries for ${top.label} and ${token}, so LL(1) cannot decide.`,
        );
      }
      const [rule] = cell;
      record(rule);
      top.children = rule.rhs.map(node);
      stack.pop();
      if (rule.rhs[0] !== 'ε') stack.push(...[...top.children].reverse());
      continue;
    }

    if (top.label !== look() || stack.length === 1) {
      return stop('rejected', unexpected(isEnd() ? null : token, [top.label], end));
    }
    record(null);
    stack.pop();
    tokenIdx++;
  }

  return stop('limit', `Stopped after ${limit.toString()} steps without a result.`);
}

/** What comes next (null: nothing) and what could have come, for the reason of a rejection. */
export function unexpected(token: string | null, expected: string[], end: string): string {
  const names = expected.map((t) => (t === end ? 'the end' : t));
  const wanted =
    names.length < 2
      ? names.join('')
      : `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}`;
  const found = token === null ? 'The input ends' : `${token} comes next`;
  return names.length === 0
    ? `${found}, and no rule fits.`
    : `${found}, but ${wanted} was expected.`;
}
