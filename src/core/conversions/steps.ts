import type { TcDocument } from '../../types/document';

export type Mark = 'active' | 'next' | 'used';
export type Marks = ReadonlyMap<string, Mark>;

export interface StepTable {
  caption: string;
  columns: string[];
  /** The first cell of a row is its heading. */
  rows: string[][];
  /** The cell or, with `column: null`, the row this step is about. */
  current: { row: number; column: number | null } | null;
}

/** One explained step. State names are words of their own in the texts, never ids. */
export interface ConversionStep {
  explanation: string;
  /** The result so far; null: nothing to show yet. */
  result: TcDocument | null;
  sourceMarks: Marks;
  resultMarks: Marks;
  table: StepTable | null;
  text: string | null;
}

export type Conversion =
  | {
      ok: true;
      /** What the steps talk about: the document, or an equivalent one with single letters. */
      source: TcDocument;
      /** Functions, because thousands of drawings at once would fill the memory. */
      steps: (() => ConversionStep)[];
      result: TcDocument;
    }
  | { ok: false; reason: string };

const NO_MARKS: Marks = new Map();

export function step(explanation: string, parts: Partial<ConversionStep> = {}): ConversionStep {
  return {
    explanation,
    result: null,
    sourceMarks: NO_MARKS,
    resultMarks: NO_MARKS,
    table: null,
    text: null,
    ...parts,
  };
}

/** 'a', 'a and b', 'a, b and c'. */
export function list(items: string[]): string {
  return items.length < 2
    ? items.join('')
    : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/** '{q0, q1}', or ∅. */
export const setText = (names: string[]): string =>
  names.length === 0 ? '∅' : `{${names.join(', ')}}`;
