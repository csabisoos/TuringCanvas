/**
 * Regular Pumping Lemma Game Engine
 * Pure TypeScript — zero UI, zero DOM.
 */

import type { LanguageDef, RegularPartition } from '../../types/pumping';

function isPrime(n: number): boolean {
  if (n <= 1) return false;
  if (n <= 3) return true;
  if (n % 2 === 0 || n % 3 === 0) return false;
  for (let i = 5; i * i <= n; i += 6) {
    if (n % i === 0 || n % (i + 2) === 0) return false;
  }
  return true;
}

export const letters = (word: string, letter: string): number => word.split(letter).length - 1;

export const count = (n: number, noun: string): string =>
  `${n.toString()} ${noun}${n === 1 ? '' : 's'}`;

/** For example "3 a’s". */
export const many = (word: string, letter: string): string => {
  const n = letters(word, letter);
  return `${n.toString()} ${letter}${n === 1 ? '' : '’s'}`;
};

/** null if the blocks of letters stand in this order. */
export function inOrder(word: string, order: string[]): string | null {
  return new RegExp(`^${order.map((letter) => `${letter}*`).join('')}$`).test(word)
    ? null
    : `The letters are not in the order ${order.join(', ')}, so the word is not in L.`;
}

/** Are there as many of each letter? */
export function compare(word: string, order: string[]): string {
  const isSame = order.every((letter) => letters(word, letter) === letters(word, order[0]));
  const all = order.map((letter) => many(word, letter));
  const last = all.pop() ?? '';
  return `${all.join(', ')} ${isSame ? 'and' : 'but'} ${last}, so the word is ${isSame ? '' : 'not '}in L.`;
}

export function explainSquare(word: string): string {
  const isSquare = Number.isInteger(Math.sqrt(word.length));
  return `The length ${word.length.toString()} is ${isSquare ? 'a' : 'not a'} square number, so the word is ${isSquare ? '' : 'not '}in L.`;
}

export const REGULAR_LANGUAGES: LanguageDef[] = [
  {
    id: 'anbn',
    explain: (w) => inOrder(w, ['a', 'b']) ?? compare(w, ['a', 'b']),
    name: '{a^nb^n : n ≥ 0}',
    alphabet: ['a', 'b'],
    generateString: (m): string => 'a'.repeat(m) + 'b'.repeat(m),
    isInLanguage: (w): boolean => {
      const match = /^a*b*$/.test(w);
      if (!match) return false;
      const aCount = (w.match(/a/g) ?? []).length;
      const bCount = (w.match(/b/g) ?? []).length;
      return aCount === bCount;
    },
  },
  {
    id: 'wwR',
    explain: (w) =>
      w.length % 2 !== 0
        ? `${count(w.length, 'letter')} cannot be cut into two halves, so the word is not in L.`
        : w === Array.from(w).reverse().join('')
          ? 'The word reads the same backwards and has two halves, so the word is in L.'
          : 'The word does not read the same backwards, so the word is not in L.',
    name: '{ww^R : w ∈ {a, b}*}',
    alphabet: ['a', 'b'],
    generateString: (m): string => {
      const half = 'a'.repeat(m) + 'b';
      return half + half.split('').reverse().join('');
    },
    isInLanguage: (w): boolean => {
      if (w.length % 2 !== 0) return false;
      return w === w.split('').reverse().join('');
    },
  },
  {
    id: 'angtbm',
    explain: (w): string => {
      const [a, b] = [many(w, 'a'), many(w, 'b')];
      const isMore = letters(w, 'a') > letters(w, 'b');
      return (
        inOrder(w, ['a', 'b']) ??
        `${a} and ${b}, which is ${isMore ? '' : 'not '}more a’s than b’s, so the word is ${isMore ? '' : 'not '}in L.`
      );
    },
    name: '{a^nb^k : n > k}',
    alphabet: ['a', 'b'],
    generateString: (m): string => 'a'.repeat(m + 1) + 'b'.repeat(m),
    isInLanguage: (w): boolean => {
      if (!/^a*b*$/.test(w)) return false;
      const aCount = (w.match(/a/g) ?? []).length;
      const bCount = (w.match(/b/g) ?? []).length;
      return aCount > bCount;
    },
  },
  {
    id: 'square',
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
  {
    id: 'prime',
    explain: (w) =>
      `The length ${w.length.toString()} is ${isPrime(w.length) ? 'a' : 'not a'} prime number, so the word is ${isPrime(w.length) ? '' : 'not '}in L.`,
    name: '{0^p : p is prime}',
    alphabet: ['0'],
    generateString: (m): string => {
      // Find smallest prime >= m
      let p = Math.max(2, m);
      while (!isPrime(p)) {
        p++;
      }
      return '0'.repeat(p);
    },
    isInLanguage: (w): boolean => {
      if (!/^0*$/.test(w)) return false;
      return isPrime(w.length);
    },
  },
  {
    id: 'anbkcnk',
    explain: (w): string => {
      const sum = letters(w, 'a') + letters(w, 'b');
      const isSame = sum === letters(w, 'c');
      return (
        inOrder(w, ['a', 'b', 'c']) ??
        `${sum.toString()} ${sum === 1 ? 'letter is an a or a b' : 'letters are a’s or b’s'} ${isSame ? 'and' : 'but'} ${many(w, 'c')}, so the word is ${isSame ? '' : 'not '}in L.`
      );
    },
    name: '{a^nb^kc^(n+k) : n, k ≥ 0}',
    alphabet: ['a', 'b', 'c'],
    generateString: (m): string => 'a'.repeat(m) + 'b'.repeat(m) + 'c'.repeat(2 * m),
    isInLanguage: (w): boolean => {
      if (!/^a*b*c*$/.test(w)) return false;
      const aCount = (w.match(/a/g) ?? []).length;
      const bCount = (w.match(/b/g) ?? []).length;
      const cCount = (w.match(/c/g) ?? []).length;
      return aCount + bCount === cCount;
    },
  },
];

/**
 * Computes pumped string x y^i z.
 */
export function pumpString(partition: RegularPartition, i: number): string {
  const { x, y, z } = partition;
  return x + y.repeat(i) + z;
}

/** Every split w = xyz with |xy| ≤ m and |y| ≥ 1. */
export function allPartitions(word: string, m: number): RegularPartition[] {
  const all: RegularPartition[] = [];
  for (let end = 1; end <= Math.min(m, word.length); end++) {
    for (let xLen = 0; xLen < end; xLen++) {
      all.push({ x: word.slice(0, xLen), y: word.slice(xLen, end), z: word.slice(end) });
    }
  }
  return all;
}

/** The exponents worth trying for a word: 0, 2, 3, … (1 gives the word itself). */
export function exponents(word: string): number[] {
  return [0, ...Array.from({ length: word.length + 1 }, (_, i) => i + 2)];
}

/** The smallest exponent whose word leaves the language, or null if none of them does. */
export function winningPump(language: LanguageDef, partition: RegularPartition): number | null {
  const word = pumpString(partition, 1);
  return exponents(word).find((i) => !language.isInLanguage(pumpString(partition, i))) ?? null;
}
