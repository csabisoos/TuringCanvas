/**
 * Context-Free Pumping Lemma Game Engine
 * Pure TypeScript — zero UI, zero DOM.
 */

import type { LanguageDef, CFPartition } from '../../types/pumping';
import { compare, count, explainSquare, exponents, inOrder } from './RegularPumpingGame';

export const CF_LANGUAGES: LanguageDef[] = [
  {
    id: 'anbncn',
    explain: (w) => inOrder(w, ['a', 'b', 'c']) ?? compare(w, ['a', 'b', 'c']),
    name: '{a^nb^nc^n : n ≥ 0}',
    alphabet: ['a', 'b', 'c'],
    generateString: (m): string => 'a'.repeat(m) + 'b'.repeat(m) + 'c'.repeat(m),
    isInLanguage: (w): boolean => {
      if (!/^a*b*c*$/.test(w)) return false;
      const aCount = (w.match(/a/g) ?? []).length;
      const bCount = (w.match(/b/g) ?? []).length;
      const cCount = (w.match(/c/g) ?? []).length;
      return aCount === bCount && bCount === cCount;
    },
  },
  {
    id: 'ww',
    explain: (w): string => {
      const half = w.length / 2;
      if (w.length % 2 !== 0) {
        return `${count(w.length, 'letter')} cannot be cut into two halves, so the word is not in L.`;
      }
      return w.slice(0, half) === w.slice(half)
        ? 'Both halves are the same, so the word is in L.'
        : `The halves ${w.slice(0, half)} and ${w.slice(half)} differ, so the word is not in L.`;
    },
    name: '{ww : w ∈ {a, b}*}',
    alphabet: ['a', 'b'],
    generateString: (m): string => {
      // aᵐbaᵐb would not do: v and y can both be the a's next to the middle b.
      const half = 'a'.repeat(m) + 'b'.repeat(m);
      return half + half;
    },
    isInLanguage: (w): boolean => {
      if (w.length % 2 !== 0) return false;
      const half = w.length / 2;
      return w.slice(0, half) === w.slice(half);
    },
  },
  {
    id: 'anbncndn',
    explain: (w) => inOrder(w, ['a', 'b', 'c', 'd']) ?? compare(w, ['a', 'b', 'c', 'd']),
    name: '{a^nb^nc^nd^n : n ≥ 0}',
    alphabet: ['a', 'b', 'c', 'd'],
    generateString: (m): string => 'a'.repeat(m) + 'b'.repeat(m) + 'c'.repeat(m) + 'd'.repeat(m),
    isInLanguage: (w): boolean => {
      if (!/^a*b*c*d*$/.test(w)) return false;
      const aCount = (w.match(/a/g) ?? []).length;
      const bCount = (w.match(/b/g) ?? []).length;
      const cCount = (w.match(/c/g) ?? []).length;
      const dCount = (w.match(/d/g) ?? []).length;
      return aCount === bCount && bCount === cCount && cCount === dCount;
    },
  },
  {
    id: 'cfsquare',
    explain: explainSquare,
    name: '{a^(n²) : n ≥ 0}',
    alphabet: ['a'],
    generateString: (m): string => 'a'.repeat(m * m),
    isInLanguage: (w): boolean => {
      if (!/^a*$/.test(w)) return false;
      const root = Math.round(Math.sqrt(w.length));
      return root * root === w.length;
    },
  },
];

/**
 * Computes pumped string u v^i x y^i z.
 */
export function pumpCFString(partition: CFPartition, i: number): string {
  const { u, v, x, y, z } = partition;
  return u + v.repeat(i) + x + y.repeat(i) + z;
}

/** Every split w = uvxyz with |vxy| ≤ m and |vy| ≥ 1. */
export function allCFPartitions(word: string, m: number): CFPartition[] {
  const all: CFPartition[] = [];
  for (let start = 0; start < word.length; start++) {
    for (let end = start + 1; end <= Math.min(start + m, word.length); end++) {
      for (let xStart = start; xStart <= end; xStart++) {
        for (let xEnd = xStart; xEnd <= end; xEnd++) {
          if (xStart === start && xEnd === end) continue;
          all.push({
            u: word.slice(0, start),
            v: word.slice(start, xStart),
            x: word.slice(xStart, xEnd),
            y: word.slice(xEnd, end),
            z: word.slice(end),
          });
        }
      }
    }
  }
  return all;
}

/** The smallest exponent whose word leaves the language, or null if none of them does. */
export function winningCFPump(language: LanguageDef, partition: CFPartition): number | null {
  const word = pumpCFString(partition, 1);
  return exponents(word).find((i) => !language.isInLanguage(pumpCFString(partition, i))) ?? null;
}
