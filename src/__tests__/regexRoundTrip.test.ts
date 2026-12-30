import { describe, expect, it } from 'vitest';
import { automatonToGNFA } from '../core/GNFA';
import { parseRegex } from '../core/regex/RegexParser';
import { ThompsonCompiler } from '../core/regex/ThompsonCompiler';
import { accepts, randomNfa, rng, wordsUpTo, type RandomGraph } from './helpers/random';

function toRegex(graph: RandomGraph): string {
  const gnfa = automatonToGNFA(graph.nodes, graph.edges);
  gnfa.eliminateAll();
  return gnfa.getFinalRegex();
}

/** Seeds whose expression describes another language than the automaton. */
function wrongSeeds(count: number, alphabet: string[], length: number): number[] {
  const words = wordsUpTo(alphabet, length);
  const wrong: number[] = [];
  for (let seed = 1; seed <= count; seed++) {
    const graph = randomNfa(rng(seed), { alphabet });
    const back = ThompsonCompiler.compile(parseRegex(toRegex(graph)));
    if (words.some((word) => accepts(graph, word) !== accepts(back, word))) wrong.push(seed);
  }
  return wrong;
}

describe('automaton → regular expression → automaton', () => {
  it('keeps the language', () => {
    expect(wrongSeeds(300, ['a', 'b'], 6)).toEqual([]);
  });

  it('keeps the language when the letters are operators', () => {
    expect(wrongSeeds(50, ['+', '*', '('], 4)).toEqual([]);
  });

  it('gives ∅ for an automaton without accepting state', () => {
    const graph = randomNfa(rng(1));
    for (const node of graph.nodes) node.isAccepting = false;
    expect(toRegex(graph)).toBe('∅');
  });
});
