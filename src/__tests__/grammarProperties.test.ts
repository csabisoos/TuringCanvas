import { describe, expect, it } from 'vitest';
import { runCYK } from '../core/grammar/CYKParser';
import { Grammar, parseGrammar } from '../core/grammar/Grammar';
import {
  convertToCNF,
  removeLambdaProductions,
  removeUnitProductions,
  removeUselessProductions,
} from '../core/grammar/GrammarTransformations';
import type { GrammarData } from '../types/grammar';
import { derives, randomGrammar, rng, wordsUpTo } from './helpers/random';

const WORDS = wordsUpTo(['a', 'b'], 4);
const SEEDS = Array.from({ length: 200 }, (_, i) => i + 1);

/** The words of the grammar, by the test's own search; its first rule must be the start's. */
function language(data: GrammarData): string[] {
  const { productions, startVariable } = data;
  const own = productions.filter((p) => p.lhs === startVariable);
  if (own.length === 0) return [];
  const sorted = [...own, ...productions.filter((p) => p.lhs !== startVariable)];
  const text = new Grammar({ ...data, productions: sorted }).toString();
  return WORDS.filter((word) => derives(text, word));
}

const different = (change: (g: GrammarData) => GrammarData): number[] =>
  SEEDS.filter((seed) => {
    const data = parseGrammar(randomGrammar(rng(seed))).grammar.getData();
    return language(change(data)).join() !== language(data).join();
  });

describe('grammar transformations keep the language (200 random grammars)', () => {
  it('without ε-rules', () => {
    expect(different(removeLambdaProductions)).toEqual([]);
  });
  it('without unit rules', () => {
    expect(different(removeUnitProductions)).toEqual([]);
  });
  it('without useless symbols', () => {
    expect(different(removeUselessProductions)).toEqual([]);
  });
  it('in Chomsky normal form, read by CYK', () => {
    const wrong = SEEDS.filter((seed) => {
      const text = randomGrammar(rng(seed));
      const cnf = convertToCNF(parseGrammar(text).grammar.getData());
      return WORDS.some((word) => runCYK(cnf, word).accepted !== derives(text, word));
    });
    expect(wrong).toEqual([]);
  });

  it('when helper names are taken already', () => {
    const text = `S -> a b c C_1 | C_1 T_a_1 d | S0
C_1 -> d | ε
T_a_1 -> b
S0 -> a S | ε`;
    const cnf = convertToCNF(parseGrammar(text).grammar.getData());
    const wrong = wordsUpTo(['a', 'b', 'c', 'd'], 4).filter(
      (word) => runCYK(cnf, word).accepted !== derives(text, word),
    );
    expect(wrong).toEqual([]);
  });

  it('when the start symbol derives ε and stands on right sides', () => {
    const text = 'S -> S S | a S b | ε';
    const cnf = convertToCNF(parseGrammar(text).grammar.getData());
    expect(WORDS.filter((w) => runCYK(cnf, w).accepted)).toEqual(
      WORDS.filter((w) => derives(text, w)),
    );
  });
});
