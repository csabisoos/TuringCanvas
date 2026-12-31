import type { AnyLabel, GraphKind, LabelByKind, Move } from '../../types/document';

export const BLANK = '□';

export type LabelResult<L> = { ok: true; labels: L[] } | { ok: false; error: string };

const SEPARATORS = 'The characters , ; / and | separate parts and cannot be symbols.';
const NO_INPUT = 'Enter the input letter this transition reads.';

/** Thrown and caught in this file only; its message goes to the user. */
class LabelError extends Error {}

const isEmpty = (text: string): boolean => text === '' || text === 'ε' || text === 'λ';

/** An input symbol, '' for ε. It may have several letters. */
function readSymbol(text: string): string {
  const symbol = text.trim();
  if (/[,;/|]/.test(symbol)) throw new LabelError(SEPARATORS);
  if (/\s/.test(symbol)) {
    throw new LabelError('Separate symbols with commas, for example 0, 1.');
  }
  return isEmpty(symbol) ? '' : symbol;
}

/** The input of a Mealy or Moore machine: exactly one letter. */
function readLetter(text: string): string {
  const letter = readSymbol(text);
  const length = Array.from(letter).length;
  if (length === 0) throw new LabelError(NO_INPUT);
  if (length > 1) {
    throw new LabelError(
      `A transition reads one letter, but "${letter}" has ${length.toString()}.`,
    );
  }
  return letter;
}

/** Stack symbols: single letters, or several letters in angle brackets. */
function readStack(text: string): string[] {
  if (/[,;/|]/.test(text)) throw new LabelError(SEPARATORS);
  return Array.from(text.matchAll(/<([<>]|[^<>]+)>|\S/gu), (match) => match[1] || match[0]).filter(
    (symbol) => !isEmpty(symbol),
  );
}

/** Symbols of several letters are written in <>; no symbol is ε. */
export function formatStack(symbols: string[]): string {
  if (symbols.length === 0) return 'ε';
  const text = symbols.map((s) => (Array.from(s).length === 1 ? s : `<${s}>`)).join('');
  // Single < and > next to other symbols can look like a bracketed one.
  return readStack(text).join(',') === symbols.join(',')
    ? text
    : symbols.map((s) => `<${s}>`).join('');
}

function readCell(text: string): string {
  if (/[/|]/.test(text)) throw new LabelError(SEPARATORS);
  if (isEmpty(text)) return BLANK;
  const length = Array.from(text).length;
  if (length > 1) {
    throw new LabelError(`A tape cell holds one symbol, but "${text}" has ${length.toString()}.`);
  }
  return text;
}

function readMove(text: string): Move {
  const move = text.toUpperCase();
  if (move === 'L' || move === '<') return 'L';
  if (move === 'R' || move === '>') return 'R';
  if (move === 'S') return 'S';
  throw new LabelError('The move must be L, R or S.');
}

const count = (n: number, noun: string): string => `${n.toString()} ${noun}${n === 1 ? '' : 's'}`;

function tapeExample(tapes: number): string {
  if (tapes === 1) return '0; 1, R';
  const row = (first: string, rest: string): string =>
    [first, ...Array<string>(tapes - 1).fill(rest)].join(', ');
  return `${row('a', BLANK)}; ${row('a', 'a')}, ${row('R', 'R')}`;
}

function readTm(text: string, tapes: number): LabelByKind['tm'] {
  const parts = text.split(';').map((part) => part.split(',').map((cell) => cell.trim()));
  const [reads, right = []] = parts;
  if (parts.length > 2) throw new LabelError(SEPARATORS);
  if (tapes === 1 && reads.length === 1 && right.length < 2) {
    throw new LabelError('Add the move after a comma: L, R or S, for example 0; 1, R.');
  }
  if (reads.length !== tapes || right.length !== 2 * tapes) {
    throw new LabelError(
      `This machine has ${count(tapes, 'tape')}. Write ${count(tapes, 'read')}; then ` +
        `${count(tapes, 'write')} and ${count(tapes, 'move')}, for example ${tapeExample(tapes)}.`,
    );
  }
  return {
    read: reads.map(readCell),
    write: right.slice(0, tapes).map(readCell),
    move: right.slice(tapes).map(readMove),
  };
}

const parsers: { [K in GraphKind]: (text: string, tapes: number) => LabelByKind[K] } = {
  fa: (text) => ({ read: readSymbol(text) }),
  moore: (text) => ({ read: readLetter(text) }),
  mealy: (text) => {
    const parts = text.split('/');
    const read = readLetter(parts[0]);
    if (parts.length > 2) throw new LabelError(SEPARATORS);
    if (parts.length < 2) {
      throw new LabelError('Add the output after a slash, for example 0/1.');
    }
    return { read, write: readSymbol(parts[1]) };
  },
  pda: (text) => {
    const sides = text.split(';');
    if (sides.length < 2) {
      throw new LabelError('Add the push part after a semicolon, for example a, Z; aZ.');
    }
    const left = sides[0].split(',');
    if (left.length < 2) {
      throw new LabelError('Write what to read and what to pop, for example a, Z; aZ.');
    }
    if (sides.length > 2 || left.length > 2) throw new LabelError(SEPARATORS);
    return { read: readSymbol(left[0]), pop: readStack(left[1]), push: readStack(sides[1]) };
  },
  tm: readTm,
};

/** Reads the text of a label field. Repeated labels count once. */
export function parseLabels<K extends GraphKind>(
  kind: K,
  text: string,
  tapes = 1,
): LabelResult<LabelByKind[K]> {
  const parts = text
    .split(kind === 'pda' || kind === 'tm' ? /[\n|]/ : /[\n,]/)
    .filter((part) => part.trim() !== '');
  if (parts.length === 0) {
    if (/[,|]/.test(text)) return { ok: false, error: SEPARATORS };
    parts.push('');
  }
  const labels: LabelByKind[K][] = [];
  try {
    for (const part of parts) {
      const label = parsers[kind](part, tapes);
      if (!labels.some((other) => sameLabel(other, label))) labels.push(label);
    }
  } catch (error) {
    if (error instanceof LabelError) return { ok: false, error: error.message };
    throw error;
  }
  return { ok: true, labels };
}

const formatters: { [K in GraphKind]: (label: LabelByKind[K]) => string } = {
  fa: ({ read }) => read || 'ε',
  moore: ({ read }) => read,
  mealy: ({ read, write }) => `${read}/${write || 'ε'}`,
  pda: ({ read, pop, push }) => `${read || 'ε'}, ${formatStack(pop)}; ${formatStack(push)}`,
  tm: ({ read, write, move }) => `${read.join(', ')}; ${[...write, ...move].join(', ')}`,
};

/** One label for people: 'a, Z; aZ', with ε and □ written out. */
export function formatLabel(kind: GraphKind, label: AnyLabel): string {
  return (formatters[kind] as (label: AnyLabel) => string)(label);
}

/** Text for the label field; parseLabels reads it back. */
export function formatLabels(kind: GraphKind, labels: AnyLabel[]): string {
  return labels
    .map((label) => formatLabel(kind, label))
    .join(kind === 'pda' || kind === 'tm' ? '\n' : ', ');
}

export function sameLabel(a: AnyLabel, b: AnyLabel): boolean {
  const key = (label: AnyLabel): string =>
    JSON.stringify([
      label.read,
      'pop' in label ? [label.pop, label.push] : 'write' in label ? label.write : null,
      'move' in label ? label.move : null,
    ]);
  return key(a) === key(b);
}

export function labelHint(kind: GraphKind, tapes = 1): string {
  switch (kind) {
    case 'fa':
      return 'Separate symbols with commas. Leave empty for ε.';
    case 'pda':
      return 'Read, pop; push. Leave a part empty for ε. The first pushed letter is on top.';
    case 'tm':
      return tapes === 1
        ? 'Read; write, move. Leave a symbol empty for a blank (□).'
        : `${count(tapes, 'read')}; ${count(tapes, 'write')}, ${count(tapes, 'move')}, for example ${tapeExample(tapes)}. Leave a symbol empty for a blank (□).`;
    case 'mealy':
      return 'Input/output. Separate several with commas.';
    case 'moore':
      return 'Separate letters with commas.';
  }
}
