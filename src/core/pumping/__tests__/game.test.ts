import { describe, expect, it } from 'vitest';
import { rng } from '../../../__tests__/helpers/random';
import {
  allSplits,
  choosePump,
  chooseWord,
  languagesOf,
  MAX_EXPONENT,
  newGame,
  proofCases,
  proofFor,
  pumped,
  splitText,
  suggestWord,
  winningExponent,
  type Family,
  type Game,
} from '../game';

const ALL = (['regular', 'context-free'] as const).flatMap((family) =>
  languagesOf(family).map((language) => ({ family, language })),
);
const inPump = (game: Game): Extract<Game, { phase: 'pump' }> => {
  if (game.phase !== 'pump') throw new Error(`phase ${game.phase}`);
  return game;
};
const inResult = (game: Game): Extract<Game, { phase: 'result' }> => {
  if (game.phase !== 'result') throw new Error(`phase ${game.phase}`);
  return game;
};
/** A game with this m. */
const withM = (family: Family, id: string, m: number): Game => ({
  ...newGame(family, id, () => 0),
  m,
});

describe('the game', () => {
  it('has six regular and four context-free languages', () => {
    expect(languagesOf('regular')).toHaveLength(6);
    expect(languagesOf('context-free')).toHaveLength(4);
  });

  for (const { family, language } of ALL) {
    it(`${family} ${language.id}: the suggested word always wins with the right i`, () => {
      const range = new Set<number>();
      for (let seed = 1; seed <= 40; seed++) {
        const random = rng(seed);
        const game = newGame(family, language.id, random);
        range.add(game.m);
        const word = suggestWord(game);
        const split = inPump(chooseWord(game, word, random));
        expect(split.split.parts.map((p) => p.text).join('')).toBe(word);
        const i = winningExponent(split);
        expect(i).not.toBeNull();
        expect(i).toBeLessThanOrEqual(MAX_EXPONENT);
        const result = inResult(choosePump(split, i ?? 1));
        expect(result.won).toBe(true);
        expect(result.reason).toMatch(/ so the word is not in L\.$/);
        expect(result.pumped).toBe(pumped(split.split, i ?? 1));
        expect(inResult(choosePump(split, 1))).toMatchObject({ won: false, pumped: word });
      }
      expect([...range].sort()).toEqual(family === 'regular' ? [3, 4, 5, 6] : [2, 3, 4]);
    });

    it(`${family} ${language.id}: explains every short word truly`, () => {
      const words = [''];
      for (const w of words) {
        if (w.length < 5) words.push(...language.alphabet.map((letter) => w + letter));
        const text = language.explain(w);
        expect(text).toMatch(
          language.isInLanguage(w) ? / so the word is in L\.$/ : / so the word is not in L\.$/,
        );
      }
    });

    it(`${family} ${language.id}: the full proof covers every split and is right`, () => {
      expect(proofFor(family, language.id).cases.length).toBeGreaterThan(0);
      for (let m = 1; m <= 5; m++) {
        const word = language.generateString(m);
        for (const split of allSplits(family, word, m)) {
          const cases = proofCases(family, language.id).filter((c) => c.applies(split, m));
          expect(cases.length, `${m.toString()} ${splitText(split)}`).toBeGreaterThan(0);
          for (const { exponent } of cases) {
            expect(language.isInLanguage(pumped(split, exponent(word)))).toBe(false);
          }
        }
      }
    });
  }

  it('says what is wrong with a word', () => {
    const game = withM('regular', 'anbn', 4);
    const problem = (word: string): string | null => {
      const next = chooseWord(game, word, () => 0);
      return next.phase === 'word' ? next.problem : 'fine';
    };
    expect(problem('abab')).toBe(
      'This word is not in L. The letters are not in the order a, b, so the word is not in L.',
    );
    expect(problem('aaab')).toBe('This word is not in L. 3 a’s but 1 b, so the word is not in L.');
    expect(problem('ab')).toBe('The word must have at least 4 letters.');
    expect(problem('')).toBe('The word must have at least 4 letters.');
    expect(problem('a'.repeat(30) + 'b'.repeat(30))).toBe(
      'The word can have at most 40 letters here.',
    );
    expect(problem('axb!')).toContain('Only the letters a, b are allowed');
    expect(problem('aaabbb')).toBe('fine');
  });

  it('plays a split that cannot be beaten if the word allows one', () => {
    // 6 a's and 1 b: with n > m, taking one a away or adding more never leaves L.
    const game = withM('regular', 'angtbm', 3);
    for (let seed = 1; seed <= 20; seed++) {
      const next = inPump(chooseWord(game, 'aaaaaab', rng(seed)));
      expect(winningExponent(next)).toBeNull();
      expect(inResult(choosePump(next, 0))).toMatchObject({
        won: false,
        reason: 'This split has no such i, so this word does not prove it. Try another word.',
      });
    }
  });

  it('names the word when a winnable round is lost', () => {
    const next = inPump(chooseWord(withM('regular', 'anbn', 3), 'aaabbb', () => 0));
    expect(inResult(choosePump(next, 1)).reason).toBe(
      '3 a’s and 3 b’s, so the word is in L. Try another i.',
    );
  });

  it('keeps i between 0 and 20', () => {
    const next = inPump(chooseWord(withM('regular', 'anbn', 3), 'aaabbb', () => 0));
    expect(inResult(choosePump(next, 25)).i).toBe(20);
    expect(inResult(choosePump(next, -3)).i).toBe(0);
  });

  it('beats within i ≤ 20 whatever can be beaten at all', () => {
    for (const { family, language } of ALL) {
      const m = family === 'regular' ? 6 : 3;
      for (let length = m; length <= 40; length++) {
        // Words of one letter, and of up to four blocks.
        const random = rng(length);
        const words = [language.alphabet[0].repeat(length)];
        for (let n = 0; n < 60; n++) {
          const [p, q, r] = [random(), random(), random()]
            .map((x) => Math.floor(x * length))
            .sort((a, b) => a - b);
          const [x, y, z] = [
            language.alphabet[0],
            language.alphabet[1] ?? '',
            language.alphabet[2] ?? language.alphabet[0],
          ];
          words.push(x.repeat(p) + y.repeat(q - p) + z.repeat(r - q) + y.repeat(length - r));
        }
        for (const word of new Set(words)) {
          if (word.length !== length || !language.isInLanguage(word)) continue;
          for (const split of allSplits(family, word, m)) {
            const far = Array.from({ length: 60 }, (_, i) => i);
            const wins = far.filter((i) => !language.isInLanguage(pumped(split, i)));
            if (wins.length > 0) expect(wins[0]).toBeLessThanOrEqual(MAX_EXPONENT);
          }
        }
      }
    }
  });
});
