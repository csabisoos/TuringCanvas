import { describe, expect, it } from 'vitest';
import { machine } from '../../../__tests__/helpers/machine';
import {
  accepts,
  derives,
  pick,
  randomGrammar,
  randomNfa,
  rng,
  wordsUpTo,
} from '../../../__tests__/helpers/random';
import type { FaDocument, GrammarDocument, PdaDocument, TcDocument } from '../../../types/document';
import { facts, grammarOf } from '../../grammar/fromDocument';
import { rulesFromText } from '../../grammar/text';
import { fromLegacyGraph, toLegacyGraph } from '../../model/adapters';
import { createDocument } from '../../model/edit';
import { formatLabel } from '../../model/labels';
import { createSimulation, runBatch } from '../../sim/engine';
import { grammarToPda } from '../grammarToPda';
import { faToRegularGrammar, regularGrammarToFa } from '../regularGrammar';
import type { Conversion, ConversionStep } from '../steps';

const grammar = (text: string): GrammarDocument => ({
  ...(createDocument('grammar', { name: 'G' }) as GrammarDocument),
  rules: rulesFromText(text),
});
function done(conversion: Conversion): { result: TcDocument; steps: ConversionStep[] } {
  if (!conversion.ok) throw new Error(conversion.reason);
  const steps = conversion.steps.map((step) => step());
  expect(steps[steps.length - 1].result).toEqual(conversion.result);
  for (const { explanation } of steps) {
    expect(explanation).not.toMatch(/undefined|null|NaN/);
    expect(explanation).toMatch(/[.:]$/);
  }
  return { result: conversion.result, steps };
}
const reason = (conversion: Conversion): string => (conversion.ok ? 'ok' : conversion.reason);
const seeds = (count: number): number[] => Array.from({ length: count }, (_, i) => i + 1);
/** With spaces, for the test's own search. */
const spaced = (doc: GrammarDocument): string =>
  (grammarOf(doc).grammar?.productions ?? [])
    .map(({ lhs, rhs }) => `${lhs} -> ${rhs.join(' ')}`)
    .join('\n');
const WORDS = wordsUpTo(['a', 'b'], 6);

describe('finite automaton and regular grammar', () => {
  it('keep the language there and back for 100 random automata', () => {
    for (const seed of seeds(100)) {
      const nfa = fromLegacyGraph('fa', randomNfa(rng(seed))).doc as FaDocument;
      const rules = done(faToRegularGrammar(nfa)).result as GrammarDocument;
      const { grammar: data } = grammarOf(rules);
      if (!data) throw new Error('no grammar');
      expect(facts(data)[0].text, seed.toString()).toBe('Regular (type 3)');
      const back = done(regularGrammarToFa(rules)).result as FaDocument;
      const words = (doc: FaDocument): string =>
        WORDS.filter((w) => accepts(toLegacyGraph(doc), w)).join();
      expect(words(back), seed.toString()).toBe(words(nfa));
    }
  });

  it('gives right- and left-linear grammars their language', () => {
    for (const isRight of [true, false]) {
      for (const seed of seeds(50)) {
        const next = rng(seed);
        const text = ['S', 'A', 'B']
          .map((left) => {
            const rights = seeds(1 + Math.floor(next() * 3)).map(() => {
              const letters = seeds(Math.floor(next() * 3)).map(() => pick(next, ['a', 'b']));
              const variable = next() < 0.6 ? [pick(next, ['S', 'A', 'B'])] : [];
              const all = isRight ? [...letters, ...variable] : [...variable, ...letters];
              return all.length > 0 ? all.join(' ') : 'ε';
            });
            return `${left} -> ${rights.join(' | ')}`;
          })
          .join('\n');
        const { result } = done(regularGrammarToFa(grammar(text)));
        for (const word of wordsUpTo(['a', 'b'], 5)) {
          expect(accepts(toLegacyGraph(result as FaDocument), word), `${text}\n${word}`).toBe(
            derives(text, word),
          );
        }
      }
    }
  });

  it('explains the rules one by one', () => {
    const { result, steps } = done(regularGrammarToFa(grammar('S -> aS | abA\nA -> ε')));
    const states = (result as FaDocument).states;
    expect(states.map((s) => s.name)).toEqual(['S', 'A', 'f', 'q0']);
    expect(states.map((s) => [s.initial, s.accepting])).toEqual([
      [true, false],
      [false, false],
      [false, true],
      [false, false],
    ]);
    expect(steps.map((s) => s.explanation)).toEqual([
      'Each variable becomes a state. S is the start symbol, so its state is initial. The new state f accepts.',
      'S → aS: from S, reading a leads to S.',
      'S → abA: from S, reading ab leads to A, through 1 new state.',
      'A → ε: from A, ε leads to f. That is all.',
    ]);
    const left = done(regularGrammarToFa(grammar('S -> Sa | b')));
    expect(left.steps[0].explanation).toContain('The variables stand on the left');
  });

  it('says why a grammar is not regular', () => {
    expect(reason(regularGrammarToFa(grammar('S -> aA | b\nA -> Sb')))).toBe(
      'This grammar mixes left- and right-linear rules, so it is not regular.',
    );
    expect(reason(regularGrammarToFa(grammar('S -> aSb | ε')))).toBe(
      'The rule S → aSb is not regular: a variable must be the first or the last symbol, and there can be only one.',
    );
    expect(reason(regularGrammarToFa(grammar('')))).toBe('Write a rule first.');
    expect(reason(regularGrammarToFa(grammar('S -> a,S | ,')))).toContain('The letter ,');
  });

  it('names the variables in order and writes ε for accepting states', () => {
    const doc = machine('fa', '>q0 *q1 S', ['q0 q1 a', 'q1 S ε', 'S q0 b']) as FaDocument;
    const { result, steps } = done(faToRegularGrammar(doc));
    expect((result as GrammarDocument).rules).toMatchObject([
      { left: 'S', right: 'aA' },
      { left: 'A', right: 'B | ε' },
      { left: 'B', right: 'bS' },
    ]);
    expect(steps[0].explanation).toBe(
      'Each state becomes a variable: q0 becomes S, q1 becomes A and S becomes B. The initial state gives the start symbol S.',
    );
    expect(steps[2].explanation).toBe(
      'From q1, ε leads to S. q1 accepts, so A can also end with ε.',
    );
    const capital = machine('fa', '>q0 *q1', ['q0 q1 A']) as FaDocument;
    expect(reason(faToRegularGrammar(capital))).toContain('capital letters are variables');
  });
});

describe('grammar to pushdown automaton', () => {
  it('keeps the language of 60 random grammars', () => {
    let decided = 0;
    for (const seed of seeds(60)) {
      const text = randomGrammar(rng(seed));
      const pda = done(grammarToPda(grammar(text))).result as PdaDocument;
      const words = wordsUpTo(['a', 'b'], 3);
      // Left recursion never ends, so a low limit: those words say nothing here anyway.
      words.forEach((word, i) => {
        const run = createSimulation(pda, word, { maxConfigurations: 2000 });
        while (run.next());
        const outcome = run.outcome();
        if (outcome === 'limit') return;
        decided++;
        expect(outcome === 'accepted', `${text}\n${words[i]}`).toBe(derives(text, words[i]));
      });
    }
    expect(decided).toBeGreaterThan(200);
  });

  it('works with symbols of several letters', () => {
    const doc = grammar('Expr -> id + Expr | id');
    const pda = done(grammarToPda(doc)).result as PdaDocument;
    expect(runBatch(pda, ['id+id', 'id+']).map((r) => r.outcome)).toEqual(['accepted', 'rejected']);
    expect(spaced(doc)).toContain('Expr -> id + Expr');
  });

  it('explains the three parts, and refuses separators', () => {
    const named = done(grammarToPda(grammar('S -> aZ\nZ -> b')));
    const texts = named.steps.map((s) => s.explanation).join(' ');
    expect(texts).toContain('S → aZ gives ε, S; a<Z_1> and Z → b gives ε, <Z_1>; b');
    expect(texts).toContain('Z is the bottom of the stack, so the Z of the grammar is written Z_1');
    const drawn = (named.result as PdaDocument).transitions.flatMap((t) =>
      t.labels.map((l) => formatLabel('pda', l)),
    );
    expect(drawn).toEqual(expect.arrayContaining(['ε, S; a<Z_1>', 'ε, <Z_1>; b']));
    const { steps, result } = done(grammarToPda(grammar('S -> aSb | ab')));
    expect((result as PdaDocument).acceptance).toBe('finalState');
    expect((result as PdaDocument).states).toHaveLength(3);
    expect(steps).toHaveLength(4);
    expect(steps[1].explanation).toContain('S → aSb');
    expect(reason(grammarToPda(grammar('S -> a,S | ,')))).toBe(
      'A pushdown automaton here cannot use the symbol , because it separates the parts of a label.',
    );
    expect(reason(grammarToPda(grammar('aS -> b')))).toBe(
      'Only context-free grammars become a pushdown automaton. The rule aS → b has two symbols on the left.',
    );
  });
});
