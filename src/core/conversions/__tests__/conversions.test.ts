import { describe, expect, it } from 'vitest';
import { machine } from '../../../__tests__/helpers/machine';
import {
  accepts,
  derives,
  randomDfa,
  randomNfa,
  rng,
  wordsUpTo,
} from '../../../__tests__/helpers/random';
import { EXAMPLES } from '../../../examples';
import type {
  FaDocument,
  GrammarDocument,
  GraphDocument,
  MealyDocument,
  MooreDocument,
  PdaDocument,
  RegexDocument,
  TcDocument,
} from '../../../types/document';
import { fromLegacyGraph, toLegacyGraph } from '../../model/adapters';
import { parseRegex } from '../../regex/RegexParser';
import { compileRegex } from '../../regex/ThompsonCompiler';
import { grammarOf } from '../../grammar/fromDocument';
import { createSimulation, runBatch, runToEnd } from '../../sim/engine';
import { compareLanguages } from '../compare';
import { completeDfa } from '../complete';
import { minimise } from '../minimise';
import { pdaToGrammar } from '../pdaToGrammar';
import { splitLongReads } from '../prepare';
import type { Conversion, ConversionStep } from '../steps';
import { nfaToDfa } from '../toDfa';
import { automatonToRegex } from '../toRegex';
import { mealyToMoore, mooreToMealy } from '../transducers';

const WORDS = wordsUpTo(['a', 'b'], 6);
const fa = (...args: [string, string[]]): FaDocument => machine('fa', ...args) as FaDocument;
const fromGraph = (graph: ReturnType<typeof randomNfa>): FaDocument =>
  fromLegacyGraph('fa', graph).doc as FaDocument;
const language = (doc: TcDocument): string =>
  WORDS.filter((w) => accepts(toLegacyGraph(doc as FaDocument), w)).join();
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

const endsWithAb = fa('>q0 q1 *q2', ['q0 q0 a, b', 'q0 q1 a', 'q1 q2 b']);

describe('splitLongReads', () => {
  it('keeps the language', () => {
    for (const seed of seeds(50)) {
      const next = rng(seed);
      const doc = fromGraph(randomNfa(next, { alphabet: ['a', 'ab', 'bab'] }));
      const split = splitLongReads(doc);
      expect(
        split.transitions.every((t) => t.labels.every((l) => Array.from(l.read).length < 2)),
      ).toBe(true);
      const outcomes = runBatch(doc, WORDS).map((r) => r.outcome === 'accepted');
      expect(WORDS.map((w) => accepts(toLegacyGraph(split), w))).toEqual(outcomes);
    }
  });

  it('gives back the same document if there is nothing to split', () => {
    expect(splitLongReads(endsWithAb)).toBe(endsWithAb);
  });
});

describe('NFA to DFA', () => {
  it('keeps the language of 100 random automata and gives complete DFAs', () => {
    for (const seed of seeds(100)) {
      const doc = fromGraph(randomNfa(rng(seed)));
      const { result } = done(nfaToDfa(doc));
      expect(language(result), seed.toString()).toBe(language(doc));
      expect(reason(completeDfa(result as FaDocument))).toBe('No transition is missing.');
    }
  });

  it('explains one move at a time', () => {
    const { steps, result } = done(nfaToDfa({ ...endsWithAb, name: 'Ends with ab' }));
    expect(result.name).toBe('Ends with ab as DFA');
    expect((result as FaDocument).states.map((s) => s.name)).toEqual(['A', 'B', 'C']);
    expect(steps).toHaveLength(7);
    expect(steps[0].explanation).toBe('The DFA starts in A = {q0}, the initial state.');
    expect(steps[4].explanation).toBe(
      'From B on b: q0 goes to q0 and q1 goes to q2. The new set is C. It contains q2, so it accepts.',
    );
    expect(steps[4].table).toMatchObject({
      columns: ['δ', 'a', 'b'],
      rows: [
        ['→ A = {q0}', 'B', 'A'],
        ['B = {q0, q1}', 'B', 'C'],
        ['* C = {q0, q2}', '?', '?'],
      ],
      current: { row: 1, column: 2 },
    });
    expect((steps[4].result as FaDocument).states).toHaveLength(3);
  });

  it('says in the text what the marked cell shows', () => {
    for (const seed of seeds(100)) {
      const { steps } = done(nfaToDfa(fromGraph(randomNfa(rng(seed), { alphabet: ['b', 'a'] }))));
      for (const { explanation, table } of steps.slice(1)) {
        const [, from, letter] = /^From (\w+) on (\w):/.exec(explanation) ?? [];
        const [, to] = /(?:The new set is|That is) (\w+)/.exec(explanation) ?? [];
        const row = table?.rows[table.current?.row ?? -1];
        const column = table?.current?.column ?? -1;
        expect(row?.[0]).toMatch(new RegExp(`(^| )${from} = `));
        expect(table?.columns[column]).toBe(letter);
        expect(row?.[column]).toBe(to);
      }
    }
  });

  it('gives the sets other names than the states have', () => {
    const { steps } = done(nfaToDfa(fa('>A *B', ['A A a', 'A B a'])));
    expect(steps[0].explanation).toBe('The DFA starts in D0 = {A}, the initial state.');
  });

  it('works with ε, long labels, no accepting state and no letters', () => {
    const silent = fa('>q0 *q1', ['q0 q1 ε']);
    expect(done(nfaToDfa(silent)).steps[0].explanation).toBe(
      'The DFA starts in A = {q0, q1}: the initial state and what ε reaches from it. It contains q1, so it accepts. That is all: the DFA has 1 state.',
    );
    expect(language(done(nfaToDfa(fa('>q0 *q1', ['q0 q1 ab, ba']))).result)).toBe('ab,ba');
    expect(language(done(nfaToDfa(fa('>q0', ['q0 q0 a']))).result)).toBe('');
  });

  it('says what is missing', () => {
    expect(reason(nfaToDfa(fa('q0', [])))).toBe('Mark one state as initial.');
    const big = fa(
      '>q0 ' +
        seeds(13)
          .map((i) => `q${i.toString()}`)
          .join(' '),
      [
        'q0 q0 a, b',
        'q0 q1 a',
        ...seeds(12).map((i) => `q${i.toString()} q${(i + 1).toString()} a, b`),
      ],
    );
    expect(reason(nfaToDfa(big))).toMatch(/more than 4,096 states/);
  });

  it('takes under two seconds for 256 states', () => {
    const doc = fa(
      '>q0 ' +
        seeds(8)
          .map((i) => `${i === 8 ? '*' : ''}q${i.toString()}`)
          .join(' '),
      [
        'q0 q0 a, b',
        'q0 q1 a',
        ...seeds(7).map((i) => `q${i.toString()} q${(i + 1).toString()} a, b`),
      ],
    );
    const start = performance.now();
    const conversion = nfaToDfa(doc);
    if (!conversion.ok) throw new Error(conversion.reason);
    const last = conversion.steps[conversion.steps.length - 1]();
    expect((last.result as FaDocument).states).toHaveLength(256);
    expect(performance.now() - start).toBeLessThan(2000);
  });
});

describe('minimise', () => {
  it('keeps the language of 100 random DFAs and cannot be repeated with a smaller result', () => {
    for (const seed of seeds(100)) {
      const doc = fromGraph(randomDfa(rng(seed), { states: 7, partial: seed % 2 === 0 }));
      const { result } = done(minimise(doc));
      expect(language(result), seed.toString()).toBe(language(doc));
      const again = done(minimise(result as FaDocument)).result as FaDocument;
      expect(again.states).toHaveLength((result as FaDocument).states.length);
      expect((result as FaDocument).states.length).toBeLessThanOrEqual(doc.states.length);
    }
  });

  it('joins the names, and says what tells states apart', () => {
    const doc = fa('>q0 *q1 *q2 q9', ['q0 q1 a', 'q0 q2 b', 'q1 q1 a, b', 'q2 q2 a, b', 'q9 q0 a']);
    const { result, steps } = done(minimise(doc));
    expect((result as FaDocument).states.map((s) => s.name)).toEqual(['q0', 'q1,q2']);
    expect(steps[0].explanation).toBe(
      'q9 cannot be reached from the initial state, so it is left out.',
    );
    const three = fa('>q0 q1 *q2', ['q0 q1 a', 'q1 q2 a', 'q2 q2 a']);
    expect(done(minimise(three)).steps.map((s) => s.explanation)).toContain(
      'On a, q0 goes to group 1 but q1 goes to group 2. So {q0, q1} splits.',
    );
  });

  it('says in the text what the table shows', () => {
    for (const seed of seeds(100)) {
      const { steps } = done(minimise(fromGraph(randomDfa(rng(seed), { states: 7 }))));
      for (const { explanation, table } of steps) {
        const found = explanation.matchAll(
          /On (\w), (\w+) goes to group (\d+) but (\w+) goes to group (\d+)/g,
        );
        for (const [, letter, a, groupOfA, b, groupOfB] of found) {
          const column = table?.columns.indexOf(letter) ?? -1;
          const cell = (name: string): string | undefined =>
            table?.rows.find((row) => row[0] === name)?.[column];
          expect([cell(a), cell(b)]).toEqual([groupOfA, groupOfB]);
        }
      }
    }
  });

  it('leaves out states that can never accept, and says so', () => {
    const doc = fa('>q0 *q1 dead', ['q0 q1 a', 'q0 dead b', 'dead dead a, b']);
    const { result, steps } = done(minimise(doc));
    expect((result as FaDocument).states.map((s) => s.name)).toEqual(['q0', 'q1']);
    expect(steps[steps.length - 1].explanation).toContain(
      'dead can never lead to an accepting state, so it is left out like a missing transition',
    );
  });

  it('wants a DFA', () => {
    expect(reason(minimise(endsWithAb))).toBe('Convert it to a DFA first. q0 has 2 moves on a.');
    expect(reason(minimise(fa('>q0 *q1', ['q0 q1 ab, ac'])))).toBe(
      'Labels with several letters were split with new states, so that every transition reads one letter. Convert it to a DFA first. q0 has 2 moves on a.',
    );
    expect(reason(minimise(fa('>q0 *q1', ['q0 q1 ε'])))).toBe(
      'Convert it to a DFA first. q0 has a move on ε.',
    );
  });
});

describe('complete', () => {
  it('adds one trap state with a name of its own', () => {
    const doc = fa('>q0 *trap', ['q0 trap a', 'trap q0 b']);
    const { result, steps } = done(completeDfa(doc));
    expect((result as FaDocument).states.map((s) => s.name)).toEqual(['q0', 'trap', 'trap_1']);
    expect(language(result)).toBe(language(doc));
    expect(steps[steps.length - 1].explanation).toMatch(/trap_1/);
    expect(reason(completeDfa(endsWithAb))).toMatch(/^Convert it to a DFA first/);
  });

  it('keeps the language of 100 random automata, also when accepting states are called trap', () => {
    let completed = 0;
    for (const seed of seeds(100)) {
      const graph = randomDfa(rng(seed), { partial: true });
      for (const node of graph.nodes) if (node.isAccepting) node.label = 'trap';
      const doc = fromGraph(graph);
      const conversion = completeDfa(doc);
      if (!conversion.ok) {
        expect(conversion.reason).toBe('No transition is missing.');
        continue;
      }
      completed++;
      const { result } = done(conversion);
      expect(language(result), seed.toString()).toBe(language(doc));
      expect(reason(completeDfa(result as FaDocument))).toBe('No transition is missing.');
    }
    expect(completed).toBeGreaterThan(50);
  });

  it('has nothing to add without letters', () => {
    expect(reason(completeDfa(fa('>q0', [])))).toBe('No transition is missing.');
  });
});

describe('automaton to regular expression', () => {
  it('keeps the language of 100 random automata and shows no ids', () => {
    for (const seed of seeds(100)) {
      const doc = fromGraph(randomNfa(rng(seed)));
      const { result, steps } = done(automatonToRegex(doc));
      const back = compileRegex(parseRegex((result as RegexDocument).expression));
      expect(WORDS.filter((w) => accepts(back, w)).join(), seed.toString()).toBe(language(doc));
      for (const { text, explanation } of steps) {
        expect(`${text ?? ''}${explanation}`).not.toMatch(/\bs\d|q_start|q_accept/);
      }
    }
  });

  it('removes the state with the fewest ways through it first', () => {
    const doc = fa('>q0 q1 *q2', ['q0 q0 a', 'q0 q1 b', 'q1 q0 a', 'q1 q2 b', 'q1 q1 a']);
    const { steps } = done(automatonToRegex(doc));
    expect(steps[1].explanation).toMatch(/^q2 is removed/);
    expect(steps[0].text).toContain('q0 to q1: b');
  });

  it('says when no way leads through a state', () => {
    const { steps } = done(automatonToRegex(fa('>q0 *q1 q2', ['q0 q1 a', 'q2 q1 a'])));
    expect(steps.map((s) => s.explanation)).toContain(
      'q2 is removed. No way leads through it, so nothing else changes.',
    );
  });

  it('writes unions with | and ∅ for the empty language', () => {
    const union = done(automatonToRegex(fa('>q0 *q1', ['q0 q1 a, b']))).result as RegexDocument;
    expect(union.expression).toBe('a|b');
    const none = done(automatonToRegex(fa('>q0', ['q0 q0 a']))).result as RegexDocument;
    expect(none.expression).toBe('∅');
  });

  it('stops before the expression gets endless', () => {
    const names = seeds(14).map((i) => `q${i.toString()}`);
    const all = names.flatMap((p) => names.map((q) => `${p} ${q} ${p}${q}`));
    expect(reason(automatonToRegex(fa(`>${names.join(' *')}`, all)))).toMatch(/Minimising/);
  });
});

describe('compare', () => {
  const regex = (expression: string): RegexDocument => ({
    kind: 'regex',
    id: 'r',
    name: 'r',
    tests: [],
    expression,
  });

  it('agrees with an independent simulation on 100 pairs', () => {
    let same = 0;
    for (const seed of seeds(100)) {
      const next = rng(seed);
      const [a, b] = [0, 1].map(() => fromGraph(randomNfa(next, { states: 3 })));
      const verdict = compareLanguages(a, b);
      if ('error' in verdict) throw new Error(verdict.error);
      if (verdict.same) {
        same++;
        expect(language(a)).toBe(language(b));
      } else {
        expect(accepts(toLegacyGraph(a), verdict.word)).toBe(verdict.acceptedByFirst);
        expect(accepts(toLegacyGraph(b), verdict.word)).toBe(!verdict.acceptedByFirst);
      }
    }
    expect(same).toBeGreaterThan(5);
  });

  it('gives the shortest word, also ε', () => {
    expect(compareLanguages(endsWithAb, regex('(a|b)*ab'))).toEqual({ same: true });
    expect(compareLanguages(endsWithAb, regex('(a|b)*'))).toEqual({
      same: false,
      word: '',
      acceptedByFirst: false,
    });
    expect(compareLanguages(fa('>q0 *q1', ['q0 q1 ab']), regex('∅'))).toEqual({
      same: false,
      word: 'ab',
      acceptedByFirst: true,
    });
  });

  it('says which file cannot be compared', () => {
    expect(compareLanguages({ ...fa('q0', []), name: 'M' }, endsWithAb)).toEqual({
      error: 'M: Mark one state as initial.',
    });
    expect(compareLanguages(endsWithAb, { ...regex('(a'), name: 'E' })).toEqual({
      error: 'E: Close the bracket opened at position 1.',
    });
  });
});

describe('Mealy and Moore machines', () => {
  const output = (doc: TcDocument, word: string): string | undefined =>
    runToEnd(createSimulation(doc as GraphDocument, word)).output;
  const words = wordsUpTo(['a', 'b'], 5);

  it('write the same there and back for 50 random machines', () => {
    for (const seed of seeds(50)) {
      const next = rng(seed);
      const names = seeds(1 + Math.floor(next() * 4)).map((i) => `q${i.toString()}`);
      const pick = (items: string[]): string => items[Math.floor(next() * items.length)];
      const mealy = machine(
        'mealy',
        `>${names.join(' ')}`,
        names.flatMap((p) =>
          ['a', 'b'].map((x) => `${p} ${pick(names)} ${x}/${pick(['0', '1', 'ε', 'init'])}`),
        ),
      ) as MealyDocument;
      const moore = done(mealyToMoore(mealy)).result;
      const back = done(mooreToMealy(moore as MooreDocument)).result;
      for (const word of words) {
        expect(output(moore, word)).toBe(output(mealy, word));
        expect(output(back, word)).toBe(output(mealy, word));
      }
    }
  });

  it('explain the extra initial state and the copies', () => {
    const mealy = machine('mealy', '>q0 q1', ['q0 q1 a/0', 'q1 q1 a/1', 'q1 q0 b/1']);
    const { steps, result } = done(mealyToMoore(mealy as MealyDocument));
    expect(steps.map((s) => s.explanation)).toEqual([
      'q0 is entered with the output 1. But nothing is written before the first letter, so q0 (start) with the output ε is added as the initial state.',
      'q1 is entered with the outputs 0 and 1, so it becomes one state for each: q1/0 and q1/1.',
      'Every transition keeps its letter and leads to the state with its output.',
    ]);
    expect((result as MooreDocument).states.map((s) => `${s.name}:${s.output ?? '?'}`)).toEqual([
      'q0 (start):',
      'q0/1:1',
      'q1/0:0',
      'q1/1:1',
    ]);
  });

  it('say that the first output of a Moore machine is lost', () => {
    const moore = machine('moore', '>q0/x q1/y', ['q0 q1 a']) as MooreDocument;
    const { steps } = done(mooreToMealy(moore));
    expect(steps[steps.length - 1].explanation).toContain(
      'A Mealy machine writes nothing before the first letter, so the x that q0 writes at the start is lost.',
    );
    expect(reason(mooreToMealy(machine('moore', '>q0', []) as MooreDocument))).toBe(
      'q0 needs an output.',
    );
    const conflict = machine('mealy', '>q0 q1', ['q0 q1 a/0', 'q0 q0 a/0']) as MealyDocument;
    expect(reason(mealyToMoore(conflict))).toBe('q0 has two transitions for a.');
  });
});

describe('PDA to grammar', () => {
  const check = (doc: PdaDocument, letters: string[]): void => {
    const { grammar } = grammarOf(done(pdaToGrammar(doc)).result as GrammarDocument);
    // With spaces, because the rows have none where every symbol is one character.
    const text = (grammar?.productions ?? [])
      .map(({ lhs, rhs }) => `${lhs} -> ${rhs.join(' ')}`)
      .join('\n');
    const words = wordsUpTo(letters, 5);
    const outcomes = runBatch(doc, words).map((r) => r.outcome);
    expect(words.map((w) => (derives(text, w) ? 'accepted' : 'rejected'))).toEqual(outcomes);
  };

  it('keeps the language of every pushdown example, for every way to accept', () => {
    const examples = EXAMPLES.map((e) => e.create()).filter((d) => d.kind === 'pda');
    expect(examples.length).toBeGreaterThan(1);
    for (const doc of examples) {
      const letters = [
        ...new Set(doc.transitions.flatMap((t) => t.labels.map((l) => l.read))),
      ].filter((l) => l !== '');
      for (const acceptance of ['finalState', 'emptyStack', 'both'] as const) {
        check({ ...doc, acceptance }, letters);
      }
    }
  });

  it('explains its steps and gives a grammar for the empty language too', () => {
    const doc = machine('pda', '>q0 *q1', ['q0 q1 a, Z; ε']) as PdaDocument;
    expect(done(pdaToGrammar(doc)).steps).toHaveLength(3);
    const none = done(pdaToGrammar(machine('pda', '>q0', []) as PdaDocument));
    expect((none.result as GrammarDocument).rules).toMatchObject([{ left: 'S', right: 'S' }]);
    expect(none.steps[2].explanation).toContain('accepts no word');
  });

  it('refuses capital letters, which a grammar would read as variables', () => {
    const doc = machine('pda', '>q0 *q1', ['q0 q1 S, Z; Z']) as PdaDocument;
    expect(reason(pdaToGrammar(doc))).toBe(
      'The automaton reads S, but capital letters are variables in a grammar. Use small letters in the automaton.',
    );
  });

  it('refuses an automaton that would give too many rules', () => {
    const names = seeds(20).map((i) => `q${i.toString()}`);
    const doc = machine(
      'pda',
      `>*${names.join(' *')}`,
      names.flatMap((p) => names.map((q) => `${p} ${q} a, A; AA | b, A; ε | a, Z; AZ`)),
    ) as PdaDocument;
    expect(reason(pdaToGrammar(doc))).toBe(
      'This automaton would give more than 5,000 rules. Reduce its states or stack symbols.',
    );
  });
});
