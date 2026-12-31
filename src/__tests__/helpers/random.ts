import type { AnyLabel, GraphKind, LabelByKind, Move } from '../../types/document';
import type { AutomataEdge, AutomataNode } from '../../types/ui';

/** Seeded pseudo-random numbers in [0, 1) (mulberry32), so a failing seed can be run again. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** All words up to a length, shortest first, '' included. */
export function wordsUpTo(alphabet: string[], length: number): string[] {
  const words = [''];
  let layer = [''];
  for (let i = 0; i < length; i++) {
    layer = layer.flatMap((word) => alphabet.map((letter) => word + letter));
    words.push(...layer);
  }
  return words;
}

export interface RandomGraph {
  nodes: AutomataNode[];
  edges: AutomataEdge[];
}

function randomStates(next: () => number, count: number): AutomataNode[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `s${String(i)}`,
    label: `q${String(i)}`,
    position: { x: i * 100, y: 0 },
    isInitial: i === 0,
    isAccepting: next() < 0.4,
  }));
}

/** One edge per pair of states, as the editor draws them. */
function toEdges(moves: [from: string, to: string, symbol: string][]): AutomataEdge[] {
  const edges = new Map<string, AutomataEdge>();
  for (const [source, target, symbol] of moves) {
    const id = `${source}-${target}`;
    const edge = edges.get(id) ?? { id, source, target, symbols: [] };
    if (!edge.symbols.includes(symbol)) edge.symbols.push(symbol);
    edges.set(id, edge);
  }
  return [...edges.values()];
}

export function randomNfa(
  next: () => number,
  options: { states?: number; alphabet?: string[]; epsilon?: boolean } = {},
): RandomGraph {
  const { states = 5, alphabet = ['a', 'b'], epsilon = true } = options;
  const nodes = randomStates(next, 1 + Math.floor(next() * states));
  const symbols = epsilon ? [...alphabet, 'ε'] : alphabet;
  const pick = <T>(items: T[]): T => items[Math.floor(next() * items.length)];
  const count = Math.floor(next() * nodes.length * 3);
  const moves = Array.from({ length: count }, (): [string, string, string] => [
    pick(nodes).id,
    pick(nodes).id,
    pick(symbols),
  ]);
  return { nodes, edges: toEdges(moves) };
}

export function randomDfa(
  next: () => number,
  options: { states?: number; alphabet?: string[]; partial?: boolean } = {},
): RandomGraph {
  const { states = 5, alphabet = ['a', 'b'], partial = false } = options;
  const nodes = randomStates(next, 1 + Math.floor(next() * states));
  const moves: [string, string, string][] = [];
  for (const { id } of nodes) {
    for (const letter of alphabet) {
      const target = nodes[Math.floor(next() * nodes.length)].id;
      if (!partial || next() < 0.7) moves.push([id, target, letter]);
    }
  }
  return { nodes, edges: toEdges(moves) };
}

/** Grammar text with the variables S, A, B, C, the terminals a, b and right sides of 0 to 3 symbols. */
export function randomGrammar(next: () => number): string {
  const symbols = ['S', 'A', 'B', 'C', 'a', 'b', 'a', 'b'];
  return ['S', 'A', 'B', 'C']
    .map((left) => {
      const alternatives = Array.from({ length: 1 + Math.floor(next() * 3) }, () => {
        const right = Array.from(
          { length: Math.floor(next() * 4) },
          () => symbols[Math.floor(next() * symbols.length)],
        );
        return right.length > 0 ? right.join(' ') : 'ε';
      });
      return `${left} -> ${alternatives.join(' | ')}`;
    })
    .join('\n');
}

/** Own subset simulation; independent of src/core on purpose. */
export function accepts(graph: RandomGraph, word: string): boolean {
  const step = (from: Set<string>, symbols: string[]): Set<string> =>
    new Set(
      graph.edges
        .filter((e) => from.has(e.source) && e.symbols.some((s) => symbols.includes(s)))
        .map((e) => e.target),
    );
  const close = (states: Set<string>): Set<string> => {
    for (;;) {
      const size = states.size;
      for (const id of step(states, ['ε', ''])) states.add(id);
      if (states.size === size) return states;
    }
  };
  let current = close(new Set(graph.nodes.filter((n) => n.isInitial).map((n) => n.id)));
  for (const letter of word) current = close(step(current, [letter]));
  return graph.nodes.some((n) => n.isAccepting && current.has(n.id));
}

/**
 * Own membership test for grammars whose symbols are separated by spaces: a fixpoint over
 * "variable derives word[i, j)". Independent of src/core on purpose.
 */
export function derives(grammarText: string, word: string): boolean {
  const rules = grammarText.split('\n').flatMap((line) => {
    const [left, right] = line.split('->').map((part) => part.trim());
    return right.split('|').map((alternative) => ({
      left,
      right: alternative
        .trim()
        .split(/\s+/)
        .filter((symbol) => symbol !== 'ε' && symbol !== ''),
    }));
  });
  const variables = new Set(rules.map((rule) => rule.left));
  const known = new Set<string>();
  const key = (variable: string, i: number, j: number): string =>
    `${variable} ${String(i)} ${String(j)}`;

  /** Ends j for which the symbols derive word[i, j). */
  const ends = (symbols: string[], i: number): Set<number> => {
    let current = new Set([i]);
    for (const symbol of symbols) {
      const reached = new Set<number>();
      for (const from of current) {
        if (!variables.has(symbol)) {
          if (word[from] === symbol) reached.add(from + 1);
          continue;
        }
        for (let j = from; j <= word.length; j++) {
          if (known.has(key(symbol, from, j))) reached.add(j);
        }
      }
      current = reached;
    }
    return current;
  };

  for (;;) {
    const size = known.size;
    for (const { left, right } of rules) {
      for (let i = 0; i <= word.length; i++) {
        for (const j of ends(right, i)) known.add(key(left, i, j));
      }
    }
    if (known.size === size) return known.has(key(rules[0].left, 0, word.length));
  }
}

export function pick<T>(next: () => number, items: readonly T[]): T {
  return items[Math.floor(next() * items.length)];
}

/** A random valid label; ε, blanks and stack symbols of several letters included. */
export function randomLabel(next: () => number, kind: GraphKind, tapes = 1): AnyLabel {
  const several = <T>(max: number, item: () => T): T[] =>
    Array.from({ length: Math.floor(next() * (max + 1)) }, item);
  const stack = (): string => pick(next, ['Z', 'a', '<', '>', 'T_a', 'C_1']);
  const cell = (): string => pick(next, ['□', '0', '1', '#', '<']);
  const cells = (): string[] => Array.from({ length: tapes }, cell);
  const make: { [K in GraphKind]: () => LabelByKind[K] } = {
    fa: () => ({ read: pick(next, ['', 'a', '0', 'ab', '(']) }),
    pda: () => ({
      read: pick(next, ['', 'a', 'b']),
      pop: several(2, stack),
      push: several(4, stack),
    }),
    tm: () => ({
      read: cells(),
      write: cells(),
      move: Array.from({ length: tapes }, () => pick<Move>(next, ['L', 'R', 'S'])),
    }),
    mealy: () => ({ read: pick(next, ['a', 'b', '0']), write: pick(next, ['', '1', 'xy']) }),
    moore: () => ({ read: pick(next, ['a', 'b', '0']) }),
  };
  return make[kind]();
}
