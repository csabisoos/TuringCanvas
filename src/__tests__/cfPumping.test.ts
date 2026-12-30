import { describe, it, expect } from 'vitest';
import {
  CF_LANGUAGES,
  allCFPartitions,
  winningCFPump,
  validateCFPartition,
  pumpCFString,
  evaluateCFPump,
} from '../core/pumping/CFPumpingGame';

describe('Context-Free Pumping Lemma Game Engine', () => {
  const anbncn = CF_LANGUAGES.find((l) => l.id === 'anbncn');
  if (!anbncn) throw new Error('Language anbncn not found');

  it('generates string in language of length >= m', () => {
    const w = anbncn.generateString(3);
    expect(w).toBe('aaabbbccc');
    expect(anbncn.isInLanguage(w)).toBe(true);
  });

  it('validates 5-segment partition u v x y z', () => {
    const w = 'aaabbbccc';
    const m = 3;

    // u='aa', v='a', x='b', y='b', z='bccc'
    // |vxy| = 1 + 1 + 1 = 3 <= 3, |vy| = 2 >= 1
    const res = validateCFPartition(w, m, 2, 1, 1, 1);
    expect(res.valid).toBe(true);
    expect(res.partition).toEqual({
      u: 'aa',
      v: 'a',
      x: 'b',
      y: 'b',
      z: 'bccc',
    });
  });

  it('pumps string u v^i x y^i z and demonstrates contradiction', () => {
    const partition = {
      u: 'aa',
      v: 'a',
      x: 'b',
      y: 'b',
      z: 'bccc',
    };

    // i = 0: u x z = aa + b + bccc = aabbccc -> 2 'a', 2 'b', 3 'c' -> not in L!
    const pumped0 = pumpCFString(partition, 0);
    expect(pumped0).toBe('aabbccc');
    expect(anbncn.isInLanguage(pumped0)).toBe(false);

    const evalRes = evaluateCFPump(anbncn, partition, 0, 3);
    expect(evalRes.inLanguage).toBe(false);
  });

  it('tests duplicate word language L = {w w}', () => {
    const wwLang = CF_LANGUAGES.find((l) => l.id === 'ww');
    if (!wwLang) throw new Error('ww not found');
    expect(wwLang.isInLanguage('abab')).toBe(true);
    expect(wwLang.isInLanguage('aabaab')).toBe(true);
    expect(wwLang.isInLanguage('abac')).toBe(false);
    expect(wwLang.isInLanguage('aba')).toBe(false);
  });

  it('lists every allowed split once', () => {
    const splits = allCFPartitions('abc', 2);
    const keys = splits.map(({ u, v, x, y, z }) => [u, v, x, y, z].join('|'));
    expect(new Set(keys).size).toBe(keys.length);
    // |vxy| = 1: 3 places, 2 ways; |vxy| = 2: 2 places, 5 ways. None with |vy| = 0.
    expect(keys).toHaveLength(16);
    for (const { u, v, x, y, z } of splits) {
      expect(u + v + x + y + z).toBe('abc');
      expect((v + x + y).length).toBeLessThanOrEqual(2);
      expect((v + y).length).toBeGreaterThan(0);
    }
  });

  for (const language of CF_LANGUAGES) {
    it(`${language.id}: every split of the chosen word can be broken`, () => {
      for (const m of [1, 2, 3, 4]) {
        const word = language.generateString(m);
        expect(language.isInLanguage(word)).toBe(true);
        expect(word.length).toBeGreaterThanOrEqual(m);
        const safe = allCFPartitions(word, m).filter((p) => winningCFPump(language, p) === null);
        expect(safe).toEqual([]);
      }
    });
  }
});
