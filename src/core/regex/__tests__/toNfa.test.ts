import { describe, expect, it } from 'vitest';
import { pick, rng, wordsUpTo } from '../../../__tests__/helpers/random';
import type { FaDocument, RegexDocument } from '../../../types/document';
import { createDocument } from '../../model/edit';
import { matches, regexToNfa } from '../toNfa';

const doc = (expression: string): RegexDocument => ({
  ...(createDocument('regex', { name: 'E' }) as RegexDocument),
  expression,
});

function randomExpression(next: () => number, depth = 4): string {
  if (depth === 0 || next() < 0.25) return pick(next, ['a', 'b', 'ε']);
  const part = (): string => randomExpression(next, depth - 1);
  return pick(next, [
    (): string => `(${part()}+${part()})`,
    (): string => `(${part()}|${part()})`,
    (): string => part() + part(),
    (): string => `(${part()})*`,
  ])();
}

describe('matches', () => {
  it('agrees with the RegExp of JavaScript', () => {
    const words = wordsUpTo(['a', 'b'], 5);
    const wrong: string[] = [];
    for (let seed = 1; seed <= 200; seed++) {
      const expression = randomExpression(rng(seed));
      const theirs = new RegExp(`^(?:${expression.replace(/\+/g, '|').replace(/ε/g, '(?:)')})$`);
      const own = matches(expression, words);
      if (!own.ok || words.some((word, i) => own.results[i] !== theirs.test(word))) {
        wrong.push(expression);
      }
    }
    expect(wrong).toEqual([]);
  });

  it('says where an expression is wrong', () => {
    expect(matches('(a|b', [])).toEqual({
      ok: false,
      message: 'Close the bracket opened at position 1.',
      position: 0,
    });
    expect(matches('a|b)', [])).toMatchObject({ ok: false, position: 3 });
    expect(matches('a||b', [])).toMatchObject({ ok: false, position: 2 });
  });

  it('reads separators, spaces and emoji as letters', () => {
    expect(matches('(,|\\ |🙂)*', [', 🙂', ',a'])).toEqual({ ok: true, results: [true, false] });
  });

  it('takes a long word and a long expression', () => {
    expect(matches('(a|b)*abb', ['ab'.repeat(5000) + 'abb'])).toEqual({
      ok: true,
      results: [true],
    });
    expect(matches('ab|'.repeat(4000) + 'a', ['ab', 'b'])).toEqual({
      ok: true,
      results: [true, false],
    });
  });
});

describe('regexToNfa', () => {
  const convert = (expression: string): Extract<ReturnType<typeof regexToNfa>, { ok: true }> => {
    const conversion = regexToNfa(doc(expression));
    if (!conversion.ok) throw new Error(conversion.reason);
    return conversion;
  };

  it('builds the automaton of the mockup', () => {
    const { result } = convert('(a|b)*abb');
    const { states, transitions } = result as FaDocument;
    expect(states.map((s) => s.name)).toEqual(
      Array.from({ length: 11 }, (_, i) => `q${String(i)}`),
    );
    expect(states.filter((s) => s.initial).map((s) => s.name)).toEqual(['q0']);
    expect(states.filter((s) => s.accepting).map((s) => s.name)).toEqual(['q10']);
    expect(transitions).toHaveLength(13);
  });

  it('explains one part of the expression in each step', () => {
    const { steps } = convert('(a|b)*c');
    expect(steps.map((s) => s().explanation)).toEqual([
      'a: one transition from q2 to q3 reads a.',
      'b: one transition from q4 to q5 reads b.',
      'a|b: q1 leads with ε to the start of each part, and the end of each part leads with ε to q6.',
      '(a|b)*: q0 leads with ε past the part to q7, for zero times, or into it. From its end q6, ε leads back to q1 for one more time, or on to q7.',
      'c: one transition from q7 to q8 reads c.',
      '(a|b)*c: the end of each part is the start of the next, so nothing is added. That is all: the automaton starts in q0 and accepts in q8.',
    ]);
    const drawn = steps.map((s) => (s().result as FaDocument).states.length);
    expect(drawn).toEqual([2, 4, 6, 8, 9, 9]);
  });

  it('draws no two states at the same place', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const { result } = convert(randomExpression(rng(seed)));
      const { states } = result as FaDocument;
      for (const [i, a] of states.entries()) {
        for (const b of states.slice(i + 1)) {
          expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(55);
        }
      }
    }
  });

  it('refuses letters that a label cannot hold', () => {
    expect(regexToNfa(doc('a,b'))).toEqual({
      ok: false,
      reason:
        'The letter , has another meaning in the labels of a drawing, so the editor cannot show this automaton.',
    });
  });

  it('gives the reason for a wrong expression', () => {
    expect(regexToNfa(doc('(a'))).toEqual({
      ok: false,
      reason: 'Close the bracket opened at position 1.',
    });
  });
});
