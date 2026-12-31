/**
 * PDA to CFG Conversion (Triples Construction)
 * Pure TypeScript — zero UI, zero DOM dependencies.
 */

import type { GrammarData } from '../../types/grammar';
import type { PDAData } from '../../types/pda';
import { freshName } from '../grammar/Grammar';
import { removeUselessProductions } from '../grammar/GrammarTransformations';

/** One move that pops exactly one symbol and pushes at most two (index 0 is the top). */
interface Move {
  from: string;
  to: string;
  input: string;
  pop: string;
  push: string[];
}

export interface NormalPda {
  moves: Move[];
  start: string;
  /** The only state in which the stack, bottom included, gets empty. */
  end: string;
  bottom: string;
  names: Map<string, string>;
}

/**
 * Rewrites the PDA so that it accepts exactly by emptying its stack in one state, and so
 * that every move pops one symbol and pushes at most two.
 */
export function normalise(pda: PDAData): NormalPda {
  const names = new Map<string, string>();
  const newState = (id: string, name: string): string => {
    const key = freshName(id, new Set([...pda.states.keys(), ...names.keys()]));
    names.set(key, freshName(name, new Set(names.values())));
    return key;
  };
  for (const [id, state] of pda.states) {
    // Variables are written as [p,A,q], so these characters would make them unreadable.
    const name = state.name.replace(/[\s,|[\]]+/g, '_') || 'state';
    names.set(id, freshName(name, new Set(names.values())));
  }
  const start = newState('start', 'start');
  const end = newState('end', 'end');
  const bottom = freshName('⊥', pda.stackAlphabet);
  const stackSymbols = [...pda.stackAlphabet, bottom];

  const moves: Move[] = [];
  /** Adds a move; long pushes go through new states, the lowest symbols first. */
  const add = (from: string, input: string, pop: string, push: string[], to: string): void => {
    if (push.length <= 2) {
      moves.push({ from, to, input, pop, push });
      return;
    }
    const middle = newState('push', 'push');
    moves.push({ from, to: middle, input, pop, push: push.slice(-2) });
    add(middle, '', push[push.length - 2], push.slice(0, -1), to);
  };

  const initial = [...pda.states.values()].find((s) => s.isInitial);
  if (initial) add(start, '', bottom, [pda.initialStackSymbol, bottom], initial.id);

  for (const t of pda.transitions) {
    // A move that does not look at the stack works on every symbol and leaves it there.
    const pops = t.popSymbol === '' ? stackSymbols : [t.popSymbol];
    for (const pop of pops) {
      const push = t.popSymbol === '' ? [...t.pushSymbols, pop] : t.pushSymbols;
      add(t.fromStateId, t.inputSymbol, pop, push, t.toStateId);
    }
  }

  for (const state of pda.states.values()) {
    if (pda.acceptanceCriteria !== 'emptyStack' && !state.isAccepting) continue;
    const pops = pda.acceptanceCriteria === 'finalState' ? stackSymbols : [bottom];
    for (const pop of pops) add(state.id, '', pop, [], end);
  }
  if (pda.acceptanceCriteria === 'finalState') {
    for (const pop of stackSymbols) add(end, '', pop, [], end);
  }
  return { moves, start, end, bottom, names };
}

/** Converts a pushdown automaton into a grammar for the same language. */
export function pdaToCFG(pda: PDAData): GrammarData {
  return removeUselessProductions(triplesGrammar(pda, normalise(pda)));
}

/**
 * The triples construction: [p,A,q] derives the words that lead from p to q while the A on top
 * of the stack goes away. null: it would need more than maxRules rules.
 */
export function triplesGrammar(pda: PDAData, normal: NormalPda): GrammarData;
export function triplesGrammar(
  pda: PDAData,
  normal: NormalPda,
  maxRules: number,
): GrammarData | null;
export function triplesGrammar(
  pda: PDAData,
  normal: NormalPda,
  maxRules = Infinity,
): GrammarData | null {
  const { moves, start, end, bottom, names } = normal;

  // For p and A: every q for which [p,A,q] derives a word. Only these triples get rules;
  // all states cubed would be far too many.
  const reached = new Map<string, Set<string>>();
  const key = (state: string, symbol: string): string => JSON.stringify([state, symbol]);
  /** The ways to read off `push` from state `from`: the states after each symbol. */
  const paths = (from: string, push: string[]): string[][] =>
    push.reduce<string[][]>(
      (all, symbol) =>
        all.flatMap((path) =>
          [...(reached.get(key(path[path.length - 1], symbol)) ?? [])].map((q) => [...path, q]),
        ),
      [[from]],
    );

  for (let grown = true; grown;) {
    grown = false;
    for (const move of moves) {
      const id = key(move.from, move.pop);
      const states = reached.get(id) ?? new Set<string>();
      const before = states.size;
      for (const path of paths(move.to, move.push)) states.add(path[path.length - 1]);
      reached.set(id, states);
      if (states.size > before) grown = true;
    }
  }

  const variables = new Map<string, string>();
  const used = new Set(pda.inputAlphabet);
  const startVariable = freshName('S', used);
  used.add(startVariable);
  const variable = (p: string, symbol: string, q: string): string => {
    const id = JSON.stringify([p, symbol, q]);
    let name = variables.get(id);
    if (name === undefined) {
      name = freshName(`[${names.get(p) ?? ''},${symbol},${names.get(q) ?? ''}]`, used);
      used.add(name);
      variables.set(id, name);
    }
    return name;
  };

  const rules: { lhs: string; rhs: string[] }[] = [];
  if (reached.get(key(start, bottom))?.has(end)) {
    rules.push({ lhs: startVariable, rhs: [variable(start, bottom, end)] });
  }
  for (const move of moves) {
    for (const path of paths(move.to, move.push)) {
      const rhs = move.push.map((symbol, i) => variable(path[i], symbol, path[i + 1]));
      if (move.input !== '') rhs.unshift(move.input);
      rules.push({
        lhs: variable(move.from, move.pop, path[path.length - 1]),
        rhs: rhs.length > 0 ? rhs : ['ε'],
      });
      if (rules.length > maxRules) return null;
    }
  }

  return {
    variables: new Set([startVariable, ...variables.values()]),
    terminals: new Set(pda.inputAlphabet),
    startVariable,
    productions: rules.map((rule, i) => ({ id: `p-${(i + 1).toString()}`, ...rule })),
  };
}
