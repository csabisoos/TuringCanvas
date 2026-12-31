import { describe, expect, it } from 'vitest';
import { derives, randomGrammar, rng, wordsUpTo } from '../../../__tests__/helpers/random';
import type { GrammarDocument, GrammarRule } from '../../../types/document';
import type { GrammarData } from '../../../types/grammar';
import { createDocument } from '../../model/edit';
import { parseGrammar } from '../Grammar';
import { documentFromGrammar, facts, grammarOf, notContextFree, shortNames } from '../fromDocument';
import { simplifySteps } from '../simplifySteps';
import { rulesFromText } from '../text';

const doc = (rules: GrammarRule[]): GrammarDocument => ({
  ...(createDocument('grammar', { name: 'G' }) as GrammarDocument),
  rules,
});
const read = (text: string): ReturnType<typeof grammarOf> => grammarOf(doc(rulesFromText(text)));
const data = (text: string): GrammarData => {
  const { grammar } = read(text);
  if (!grammar) throw new Error('no grammar');
  return grammar;
};
const row = (id: string, left: string, right: string): GrammarRule => ({ id, left, right });

describe('grammarOf', () => {
  it('starts with the first left side and reads an empty right side as ε', () => {
    const { grammar, errors } = grammarOf(
      doc([row('1', 'E', 'aE'), row('2', 'E', ''), row('3', 'S', 'b')]),
    );
    expect(errors).toEqual([]);
    expect(grammar?.startVariable).toBe('E');
    expect(grammar?.productions.map((p) => [p.lhs, p.rhs.join(' ')])).toEqual([
      ['E', 'a E'],
      ['E', 'ε'],
      ['S', 'b'],
    ]);
  });

  it('leaves out rows without any text', () => {
    expect(grammarOf(doc([row('1', 'S', 'a'), row('2', '', ' ')])).errors).toEqual([]);
    expect(grammarOf(doc([row('1', '', '')]))).toEqual({ grammar: null, errors: [] });
  });

  it('says which row is wrong', () => {
    expect(
      grammarOf(
        doc([
          row('1', 'S', 'a'),
          row('2', '', 'b'),
          row('3', 'A', 'b -> c'),
          row('4', 'A | B', 'c'),
        ]),
      ),
    ).toEqual({
      grammar: null,
      errors: [
        { ruleId: '2', message: 'Write the variable that this rule replaces.' },
        {
          ruleId: '3',
          message: 'Only one arrow for each rule. Put the other rule on a line of its own.',
        },
        { ruleId: '4', message: 'Only the right side can have alternatives with |.' },
      ],
    });
  });

  it('reads the same as the text of the whole grammar', () => {
    for (const text of [
      'S -> id + T\nT -> ( S ) | id',
      'S -> aSb | ε',
      "E -> TE'\nE' -> +TE' | ε\nT -> a",
    ]) {
      const { productions, startVariable } = parseGrammar(text).grammar.getData();
      expect(data(text)).toMatchObject({ productions, startVariable });
    }
  });
});

describe('documentFromGrammar', () => {
  it('writes one row for each variable, the start first, that reads the same again', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const text = randomGrammar(rng(seed));
      const back = documentFromGrammar(data(text), 'x');
      expect(back.rules.map((r) => r.left)).toEqual(['S', 'A', 'B', 'C']);
      const again = grammarOf(back).grammar?.productions.map(
        (p) => `${p.lhs} -> ${p.rhs.join(' ')}`,
      );
      for (const word of wordsUpTo(['a', 'b'], 3)) {
        expect(derives((again ?? []).join('\n'), word)).toBe(derives(text, word));
      }
    }
  });

  it('writes no spaces where every symbol is one character', () => {
    expect(documentFromGrammar(data('S -> a S b | ε'), 'x').rules).toMatchObject([
      { left: 'S', right: 'aSb | ε' },
    ]);
    expect(documentFromGrammar(data('S -> id + S | id'), 'x').rules).toMatchObject([
      { left: 'S', right: 'id + S | id' },
    ]);
  });

  it('a long symbol that stands alone stays one symbol', () => {
    for (const text of [
      'B -> B && B | ! B | id',
      'S -> id := E\nE -> num | E <= E',
      'List -> id Rest\nRest -> ε',
      'Stmt -> print Opt\nOpt -> ε',
    ]) {
      const steps = simplifySteps(data(text));
      if (typeof steps === 'string') throw new Error(steps);
      for (const { after } of steps) {
        const again = grammarOf(documentFromGrammar(after, 'x')).grammar;
        const short = shortNames(after);
        expect(again?.terminals).toEqual(short.terminals);
        const rules = (g: GrammarData | null): string[] =>
          (g?.productions ?? []).map((p) => JSON.stringify([p.lhs, p.rhs])).sort();
        expect(rules(again)).toEqual(rules(short));
      }
    }
  });

  it('keeps a grammar without words a grammar', () => {
    const empty = {
      variables: new Set<string>(),
      terminals: new Set<string>(),
      startVariable: 'S',
      productions: [],
    };
    expect(documentFromGrammar(empty, 'x').rules).toMatchObject([{ left: 'S', right: 'S' }]);
  });
});

describe('shortNames', () => {
  it('gives long names single letters, and keeps the start', () => {
    const g = shortNames(data('S -> [p,A,q] B C_1\n[p,A,q] -> a\nB -> A\nC_1 -> c'));
    expect(g.productions.map((p) => `${p.lhs} ${p.rhs.join('')}`)).toEqual([
      'S CBD',
      'C a',
      'B A',
      'D c',
    ]);
    expect(g.startVariable).toBe('S');
  });

  it('never uses a name twice', () => {
    const rules = Array.from({ length: 40 }, (_, i) => `[p,A,q${String(i)}] -> a`);
    const g = shortNames(data(`S -> a\n${rules.join('\n')}`));
    expect(new Set(g.productions.map((p) => p.lhs)).size).toBe(41);
    expect(g.variables.size).toBe(41);
  });
});

describe('facts', () => {
  it('names the type, LL(1) and useless symbols', () => {
    expect(facts(data('E -> TD\nD -> +TD | ε\nT -> FU\nU -> *FU | ε\nF -> (E) | i'))).toEqual([
      { ok: true, text: 'Context-free (type 2)' },
      { ok: true, text: 'LL(1): no conflicts' },
      { ok: true, text: 'No useless symbols' },
    ]);
    expect(facts(data('S -> aS | a | Bb\nC -> c'))).toEqual([
      { ok: true, text: 'Context-free (type 2)' },
      { ok: false, text: 'LL(1): conflict, S has 2 rules for a' },
      { ok: false, text: 'Useless symbols: B, C, b, c' },
    ]);
    expect(facts(data('S -> aS'))[2]).toEqual({
      ok: false,
      text: 'S derives no word, so the language is empty',
    });
    expect(facts(data('S -> aS | b'))[0].text).toBe('Regular (type 3)');
    expect(facts(data('S -> aBC\naB -> ab\nC -> c'))).toEqual([
      { ok: true, text: 'Context-sensitive (type 1)' },
    ]);
    expect(facts(data('S -> aB\naB -> b'))).toEqual([{ ok: true, text: 'Unrestricted (type 0)' }]);
  });

  it('says why a grammar is not context-free', () => {
    expect(notContextFree(data('S -> aA\naA -> b'))).toBe(
      'Only context-free grammars can be parsed here. The rule aA → b has two symbols on the left.',
    );
    expect(notContextFree(data('S -> a'))).toBeNull();
  });

  it('is quick for thousands of rules', () => {
    const lines = Array.from(
      { length: 3000 },
      (_, i) => `X_${String(i)} -> a X_${String((i + 1) % 3000)} b | c X_${String((i * 7) % 3000)}`,
    );
    const g = data(`S -> X_0\n${lines.join('\n')}`);
    const start = performance.now();
    facts(g);
    expect(performance.now() - start).toBeLessThan(300);
  });
});
