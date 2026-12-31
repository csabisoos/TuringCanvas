import { describe, expect, it } from 'vitest';
import type { AutomataNode } from '../types/ui';
import {
  accepts,
  derives,
  randomDfa,
  randomGrammar,
  randomNfa,
  rng,
  wordsUpTo,
  type RandomGraph,
} from './helpers/random';

describe('seeded generators', () => {
  it('gives the same graph for the same seed', () => {
    expect(randomNfa(rng(7))).toEqual(randomNfa(rng(7)));
    expect(randomDfa(rng(7))).toEqual(randomDfa(rng(7)));
    expect(randomGrammar(rng(7))).toBe(randomGrammar(rng(7)));
    expect(randomNfa(rng(7))).not.toEqual(randomNfa(rng(8)));
  });

  it('lists words, shortest first', () => {
    expect(wordsUpTo(['a', 'b'], 2)).toEqual(['', 'a', 'b', 'aa', 'ab', 'ba', 'bb']);
  });

  it('makes complete DFAs unless partial ones are asked for', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const { nodes, edges } = randomDfa(rng(seed));
      const moves = edges.flatMap((e) => e.symbols.map((s) => `${e.source} ${s}`));
      expect(new Set(moves).size).toBe(moves.length);
      expect(moves).toHaveLength(nodes.length * 2);
    }
  });

  it('decides words of a hand-made automaton with an ε-move', () => {
    const state = (id: string, isInitial: boolean, isAccepting: boolean): AutomataNode => ({
      id,
      label: id,
      position: { x: 0, y: 0 },
      isInitial,
      isAccepting,
    });
    // a* followed by one b
    const graph: RandomGraph = {
      nodes: [state('p', true, false), state('q', false, false), state('r', false, true)],
      edges: [
        { id: '1', source: 'p', target: 'p', symbols: ['a'] },
        { id: '2', source: 'p', target: 'q', symbols: ['ε'] },
        { id: '3', source: 'q', target: 'r', symbols: ['b'] },
      ],
    };
    expect(['b', 'ab', 'aab'].every((w) => accepts(graph, w))).toBe(true);
    expect(['', 'a', 'bb', 'ba'].some((w) => accepts(graph, w))).toBe(false);
  });

  it('decides words of a grammar', () => {
    const grammar = 'S -> a S b | ε';
    expect(derives(grammar, '')).toBe(true);
    expect(derives(grammar, 'aabb')).toBe(true);
    expect(derives(grammar, 'aab')).toBe(false);
  });
});
