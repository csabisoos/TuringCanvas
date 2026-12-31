import type { LanguageDef } from '../../types/pumping';
import { allCFPartitions, CF_LANGUAGES } from './CFPumpingGame';
import { allPartitions, REGULAR_LANGUAGES } from './RegularPumpingGame';

export type Family = 'regular' | 'context-free';
export interface Split {
  /** x y z, or u v x y z for context-free languages. */
  parts: { name: 'x' | 'y' | 'z' | 'u' | 'v'; text: string }[];
}

interface Round {
  family: Family;
  languageId: string;
  m: number;
}
/** The student chooses the word and i, the computer m and the split. */
export type Game = Round &
  (
    | { phase: 'word'; problem: string | null }
    | { phase: 'pump'; word: string; split: Split; i: number }
    | {
        phase: 'result';
        word: string;
        split: Split;
        i: number;
        pumped: string;
        won: boolean;
        reason: string;
      }
  );

/** Enough for every word up to MAX_LETTERS: what can be beaten at all is beaten by then. */
export const MAX_EXPONENT = 20;
const MAX_LETTERS = 40;
const M = { regular: [3, 6], 'context-free': [2, 4] } as const;

export const languagesOf = (family: Family): LanguageDef[] =>
  family === 'regular' ? REGULAR_LANGUAGES : CF_LANGUAGES;

export function languageOf({
  family,
  languageId,
}: Pick<Round, 'family' | 'languageId'>): LanguageDef {
  const all = languagesOf(family);
  return all.find((language) => language.id === languageId) ?? all[0];
}

/** The parts that are repeated. */
export const isPumped = (family: Family, name: string): boolean =>
  name === 'y' || (family === 'context-free' && name === 'v');

const familyOf = ({ parts }: Split): Family => (parts.length === 3 ? 'regular' : 'context-free');

/** The parts of the word with exponent i. */
export const pumpedParts = (split: Split, i: number): Split['parts'] =>
  split.parts.map(({ name, text }) => ({
    name,
    text: isPumped(familyOf(split), name) ? text.repeat(i) : text,
  }));

export const pumped = (split: Split, i: number): string =>
  pumpedParts(split, i)
    .map((p) => p.text)
    .join('');

export const splitText = ({ parts }: Split): string =>
  parts.map(({ text }) => text || 'ε').join(', ');

/** Every split the lemma allows. */
export function allSplits(family: Family, word: string, m: number): Split[] {
  return family === 'regular'
    ? allPartitions(word, m).map(({ x, y, z }) => ({
        parts: [
          { name: 'x', text: x },
          { name: 'y', text: y },
          { name: 'z', text: z },
        ],
      }))
    : allCFPartitions(word, m).map(({ u, v, x, y, z }) => ({
        parts: [
          { name: 'u', text: u },
          { name: 'v', text: v },
          { name: 'x', text: x },
          { name: 'y', text: y },
          { name: 'z', text: z },
        ],
      }));
}

function winner(language: LanguageDef, split: Split): number | null {
  for (let i = 0; i <= MAX_EXPONENT; i++) {
    if (!language.isInLanguage(pumped(split, i))) return i;
  }
  return null;
}

/** The smallest i that wins against the split, or null. */
export const winningExponent = (game: Round & { split: Split }): number | null =>
  winner(languageOf(game), game.split);

export function newGame(family: Family, languageId: string, random: () => number): Game {
  const [least, most] = M[family];
  const m = least + Math.floor(random() * (most - least + 1));
  return { phase: 'word', family, languageId, m, problem: null };
}

export const suggestWord = (game: Game): string => languageOf(game).generateString(game.m);

/** The computer answers with a split; if one cannot be beaten, with that one. */
export function chooseWord(game: Game, word: string, random: () => number): Game {
  const { family, languageId, m } = game;
  const language = languageOf(game);
  const problem = problemOf(language, word, m);
  if (problem !== null) return { phase: 'word', family, languageId, m, problem };
  const all = allSplits(family, word, m);
  const safe = all.filter((split) => winner(language, split) === null);
  const from = safe.length > 0 ? safe : all;
  const split = from[Math.floor(random() * from.length)];
  return { phase: 'pump', family, languageId, m, word, split, i: 1 };
}

function problemOf(language: LanguageDef, word: string, m: number): string | null {
  if (Array.from(word).some((letter) => !language.alphabet.includes(letter))) {
    return `Only the letters ${language.alphabet.join(', ')} are allowed.`;
  }
  if (word.length < m) return `The word must have at least ${m.toString()} letters.`;
  if (word.length > MAX_LETTERS) {
    return `The word can have at most ${MAX_LETTERS.toString()} letters here.`;
  }
  return language.isInLanguage(word) ? null : `This word is not in L. ${language.explain(word)}`;
}

/** Also after a result, to try another i. */
export function choosePump(game: Game, wanted: number): Game {
  if (game.phase === 'word') return game;
  const i = Math.max(0, Math.min(MAX_EXPONENT, Math.round(wanted)));
  const { family, languageId, m, word, split } = game;
  const language = languageOf(game);
  const text = pumped(split, i);
  const won = !language.isInLanguage(text);
  const why = language.explain(text);
  const reason = won
    ? why
    : winner(language, split) === null
      ? 'This split has no such i, so this word does not prove it. Try another word.'
      : `${why} Try another i.`;
  return { phase: 'result', family, languageId, m, word, split, i, pumped: text, won, reason };
}

export interface Proof {
  /** Depends on m, in the notation of the names of languages. */
  word: string;
  cases: {
    condition: string;
    /** "p + 1" for example. */
    i: string;
    why: string;
  }[];
}

interface ProofCase {
  condition: string;
  i: string;
  why: string;
  exponent: (word: string) => number;
  applies: (split: Split, m: number) => boolean;
}

const always = (): boolean => true;
const repeated = (split: Split): string =>
  split.parts
    .filter(({ name }) => isPumped(familyOf(split), name))
    .map((p) => p.text)
    .join('');
/** Where the part between u and z begins and ends. */
const middle = ({ parts }: Split): [start: number, end: number] => {
  const [u, v, x, y] = parts.map((p) => p.text.length);
  return [u, u + v + x + y];
};

const ONLY_A = 'Every split: xy has at most m letters, so y is one or more a’s';
const SHORTER_THAN_NEXT =
  'The word gets at least 1 and at most m letters longer. Its length is then more than m² and at most m² + m, which is less than (m + 1)². There is no square number between m² and (m + 1)².';

const PROOFS: Record<string, { word: string; cases: ProofCase[] }> = {
  anbn: {
    word: 'a^mb^m',
    cases: [
      {
        condition: ONLY_A,
        i: '2',
        why: 'The word gets more a’s, but it still has m b’s.',
        exponent: () => 2,
        applies: always,
      },
    ],
  },
  wwR: {
    word: 'a^mbba^m',
    cases: [
      {
        condition: ONLY_A,
        i: '2',
        why: 'More than m a’s stand before bb, but only m after it, so the word does not read the same backwards.',
        exponent: () => 2,
        applies: always,
      },
    ],
  },
  angtbm: {
    word: 'a^(m+1)b^m',
    cases: [
      {
        condition: ONLY_A,
        i: '0',
        why: 'At most m a’s are left, which is not more than the m b’s.',
        exponent: () => 0,
        applies: always,
      },
    ],
  },
  square: {
    word: 'a^(m²)',
    cases: [
      {
        condition: 'Every split: y has between 1 and m letters',
        i: '2',
        why: SHORTER_THAN_NEXT,
        exponent: () => 2,
        applies: always,
      },
    ],
  },
  prime: {
    word: '0^p, where p is a prime number that is at least m',
    cases: [
      {
        condition: 'Every split: y has k letters, and k is at least 1',
        i: 'p + 1',
        why: 'The word then has p + pk = p(k + 1) letters. Both factors are at least 2, so the length is not prime.',
        exponent: (word) => word.length + 1,
        applies: always,
      },
    ],
  },
  anbkcnk: {
    word: 'a^mb^mc^(2m)',
    cases: [
      {
        condition: ONLY_A,
        i: '2',
        why: 'There are more than 2m a’s and b’s, but still 2m c’s.',
        exponent: () => 2,
        applies: always,
      },
    ],
  },
  anbncn: {
    word: 'a^mb^mc^m',
    cases: [
      {
        condition: 'There is no a in v and y',
        i: '0',
        why: 'The word still has m a’s, but it has lost b’s or c’s.',
        exponent: () => 0,
        applies: (split) => !repeated(split).includes('a'),
      },
      {
        condition:
          'There is an a in v or y. Then vxy, with at most m letters, does not reach the c’s',
        i: '0',
        why: 'The word has lost a’s, but it still has m c’s.',
        exponent: () => 0,
        applies: (split) => repeated(split).includes('a'),
      },
    ],
  },
  ww: {
    word: 'a^mb^ma^mb^m',
    cases: [
      {
        condition: 'vxy lies in the first half',
        i: '0',
        why: 'If the length becomes odd, the word is not in L. Otherwise the word gets shorter, so its middle moves into the second block of a’s. The first half then ends with a, but the second half with b.',
        exponent: () => 0,
        applies: (split, m) => middle(split)[1] <= 2 * m,
      },
      {
        condition: 'vxy lies in the second half',
        i: '0',
        why: 'If the length becomes odd, the word is not in L. Otherwise the word gets shorter, so its middle moves into the first block of b’s. The first half then begins with a, but the second half with b.',
        exponent: () => 0,
        applies: (split, m) => middle(split)[0] >= 2 * m,
      },
      {
        condition:
          'vxy lies across the middle. With at most m letters it reaches neither end block',
        i: '0',
        why: 'The word still begins with m a’s and ends with m b’s. Each half would need both, but it has fewer than 2m letters.',
        exponent: () => 0,
        applies: (split, m) => middle(split)[0] < 2 * m && middle(split)[1] > 2 * m,
      },
    ],
  },
  anbncndn: {
    word: 'a^mb^mc^md^m',
    cases: [
      {
        condition: 'There is no a in v and y',
        i: '0',
        why: 'The word still has m a’s, but it has lost other letters.',
        exponent: () => 0,
        applies: (split) => !repeated(split).includes('a'),
      },
      {
        condition:
          'There is an a in v or y. Then vxy, with at most m letters, does not reach the d’s',
        i: '0',
        why: 'The word has lost a’s, but it still has m d’s.',
        exponent: () => 0,
        applies: (split) => repeated(split).includes('a'),
      },
    ],
  },
  cfsquare: {
    word: 'a^(m²)',
    cases: [
      {
        condition: 'Every split: v and y have between 1 and m letters together',
        i: '2',
        why: SHORTER_THAN_NEXT,
        exponent: () => 2,
        applies: always,
      },
    ],
  },
};

/** With the conditions as functions, so that a test can try them on every split. */
export const proofCases = (family: Family, languageId: string): ProofCase[] =>
  PROOFS[languageOf({ family, languageId }).id].cases;

export function proofFor(family: Family, languageId: string): Proof {
  const { word, cases } = PROOFS[languageOf({ family, languageId }).id];
  return { word, cases: cases.map(({ condition, i, why }) => ({ condition, i, why })) };
}
