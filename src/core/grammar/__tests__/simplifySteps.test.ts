import { describe, expect, it } from 'vitest';
import { derives, randomGrammar, rng, wordsUpTo } from '../../../__tests__/helpers/random';
import type { GrammarData } from '../../../types/grammar';
import { Grammar, parseGrammar } from '../Grammar';
import { simplifySteps, type SimplifyStep } from '../simplifySteps';

const WORDS = wordsUpTo(['a', 'b'], 4);
const read = (text: string): GrammarData => parseGrammar(text).grammar.getData();
function steps(text: string): SimplifyStep[] {
  const result = simplifySteps(read(text));
  if (typeof result === 'string') throw new Error(result);
  return result;
}
/** The words of a grammar, by the test's own search; the start's rules come first. */
function language(data: GrammarData): string {
  const { productions, startVariable } = data;
  const own = productions.filter((p) => p.lhs === startVariable);
  if (own.length === 0) return '';
  const rest = productions.filter((p) => p.lhs !== startVariable);
  const text = new Grammar({ ...data, productions: [...own, ...rest] }).toString();
  return WORDS.filter((word) => derives(text, word)).join();
}

describe('simplifySteps', () => {
  it('keeps the language after each step, and each step starts where the last one ended', () => {
    for (let seed = 1; seed <= 150; seed++) {
      const text = randomGrammar(rng(seed));
      const all = steps(text);
      expect(all).toHaveLength(4);
      all.forEach((s, i) => {
        expect(s.before).toBe(i === 0 ? all[0].before : all[i - 1].after);
        expect(language(s.after), `${seed.toString()} ${s.title}`).toBe(language(read(text)));
        expect(s.explanation).not.toMatch(/undefined|NaN| {2}/);
        if (s.removed.length + s.added.length === 0)
          expect(s.explanation).toMatch(/already|nothing/);
      });
      for (const { rhs, lhs } of all[3].after.productions) {
        const isCnf =
          (rhs.length === 2 && rhs.every((x) => all[3].after.variables.has(x))) ||
          (rhs.length === 1 && !all[3].after.variables.has(rhs[0]));
        expect(isCnf).toBe(true);
        if (rhs[0] === 'ε') expect(lhs).toBe(all[3].after.startVariable);
      }
    }
  });

  it('says what happens and why', () => {
    const [epsilon, unit, useless, cnf] = steps(
      'S -> ASB | ε\nA -> aAS | a\nB -> SbS | A | bb\nC -> c',
    );
    expect(epsilon.title).toBe('Remove ε-rules');
    expect(epsilon.explanation).toBe(
      'S can become ε. Every rule that uses it is also written without it, and the ε-rules go. The word ε is in the language. CNF keeps it as the single rule S0 → ε.',
    );
    expect(epsilon.removed).toEqual(['S → ε']);
    expect(epsilon.added).toContain('S → AB');
    expect(unit.explanation).toBe(
      'A unit rule only renames a variable: B → A and S0 → S. Each is replaced by the rules of the variable on its right.',
    );
    expect(useless.explanation).toBe('C cannot be reached from S0. The rules with it go.');
    expect(useless.removed).toEqual(['C → c']);
    expect(cnf.title).toBe('Chomsky normal form');
    expect(cnf.explanation).toContain('T_a stands for a and T_b stands for b.');
    expect(cnf.explanation).toContain('Longer right sides are split with the new variables C, C_1');
  });

  it('has something to say about grammars that need no change or have no words', () => {
    expect(steps('S -> AB\nA -> a\nB -> b').map((s) => s.explanation)).toEqual([
      'No rule has ε on its right, so nothing changes.',
      'There is no unit rule, so nothing changes.',
      'Every symbol appears in some word, so nothing changes.',
      'Every right side is one terminal or two variables already.',
    ]);
    expect(steps('S -> aS')[2].explanation).toBe('S derives no word, so no rule is left.');
  });

  it('stops before a rule with many variables that can become ε fills the memory', () => {
    expect(simplifySteps(read(`S -> ${'A'.repeat(30)}\nA -> a | ε`))).toBe(
      'Without ε-rules this grammar would have more than 20,000 rules. Shorten the right sides first.',
    );
  });
});
