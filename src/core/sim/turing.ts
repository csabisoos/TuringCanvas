import type { TmDocument } from '../../types/document';
import { BLANK } from '../model/labels';
import type { Family, Node } from './engine';
import { initialStateId, interner, moves, stateNames, symbolsOf, type Cell } from './shared';
import type { TapeView } from './types';

/** Both sides start next to the head and never end with blanks, so equal tapes are equal. */
interface Tape {
  left: Cell | null;
  head: string;
  right: Cell | null;
  /** The place of the head; 0 is the first input letter. */
  at: number;
}

interface TuringNode extends Node {
  tapes: Tape[];
}

/** Cells shown on each side of the head. */
const REACH = 20;
const MARGIN = 3;

function view({ left, head, right, at }: Tape): TapeView {
  /** The symbols next to the head and how many of them to show for the written area. */
  const side = (list: Cell | null): { symbols: string[]; written: number } => {
    const symbols: string[] = [];
    let written = 0;
    let cell = list;
    for (; cell && symbols.length < REACH; cell = cell.rest) {
      symbols.push(cell.symbol);
      if (cell.symbol !== BLANK) written = symbols.length;
    }
    return { symbols, written: cell ? REACH : written };
  };
  const [before, after] = [side(left), side(right)];
  /**
   * The written area may lie on one side of the head only. The margin then counts from its end,
   * which can be up to MARGIN cells before the head.
   */
  const extent = (here: typeof before, there: typeof before): number => {
    if (here.written > 0 || head !== BLANK || there.written === 0) return here.written + MARGIN;
    const gap = there.symbols.findIndex((s) => s !== BLANK) + 1;
    return Math.max(0, MARGIN - (gap > 0 ? gap : REACH));
  };
  const from = -Math.min(REACH, extent(before, after));
  const to = Math.min(REACH, extent(after, before));
  const cells = [];
  for (let i = from; i <= to; i++) {
    const symbol = i < 0 ? before.symbols[-i - 1] : i > 0 ? after.symbols[i - 1] : head;
    cells.push({ index: at + i, symbol: (symbol as string | undefined) ?? BLANK });
  }
  return { cells, head: at };
}

function content({ left, head, right }: Tape): string {
  const symbols = [...symbolsOf(left).reverse(), head, ...symbolsOf(right)];
  const isWritten = (symbol: string): boolean => symbol !== BLANK;
  const first = symbols.findIndex(isWritten);
  if (first < 0) return '';
  const last = symbols.length - [...symbols].reverse().findIndex(isWritten);
  return symbols.slice(first, last).join('');
}

export function turingFamily(doc: TmDocument, input: string[]): Family<TuringNode> {
  const name = stateNames(doc);
  const accepting = new Set(doc.states.filter((s) => s.accepting).map((s) => s.id));
  const cell = interner();
  const put = (symbol: string, rest: Cell | null): Cell | null =>
    symbol === BLANK && rest === null ? null : cell(symbol, rest);
  const from = moves(doc.transitions, ({ read, write, move }) => ({ read, write, move }));

  const shift = ({ left, right, at }: Tape, head: string, move: 'L' | 'R' | 'S'): Tape => {
    if (move === 'S') return { left, head, right, at };
    return move === 'R'
      ? {
          left: put(head, left),
          head: right?.symbol ?? BLANK,
          right: right?.rest ?? null,
          at: at + 1,
        }
      : {
          left: left?.rest ?? null,
          head: left?.symbol ?? BLANK,
          right: put(head, right),
          at: at - 1,
        };
  };
  const node = (stateId: string, tapes: Tape[]): TuringNode => ({
    stateId,
    position: 0,
    tapes,
    key: [
      stateId,
      ...tapes.map((t) => JSON.stringify([t.left?.id ?? 0, t.head, t.right?.id ?? 0])),
    ].join('|'),
  });
  const successors: Family<TuringNode>['successors'] = ({ stateId, tapes }) =>
    from(stateId)
      .filter(({ read }) => tapes.every((tape, i) => tape.head === read[i]))
      .map(({ transitionId, to, write, move }) => ({
        transitionId,
        node: node(
          to,
          tapes.map((tape, i) => shift(tape, write[i], move[i])),
        ),
      }));

  return {
    start: (): TuringNode => {
      const right = input.slice(1).reduceRight<Cell | null>((rest, s) => put(s, rest), null);
      const first: Tape = { left: null, head: input.length > 0 ? input[0] : BLANK, right, at: 0 };
      const empty: Tape = { left: null, head: BLANK, right: null, at: 0 };
      return node(
        initialStateId(doc),
        Array.from({ length: doc.tapes }, (_, i) => (i === 0 ? first : empty)),
      );
    },
    successors,
    accepted: ({ stateId }) => accepting.has(stateId),
    view: ({ tapes }) => ({ tapes: tapes.map(view) }),
    result: ({ tapes }) => ({ tapes: tapes.map(content) }),
    acceptReason: ({ stateId }) => `The machine reached ${name(stateId)}, an accepting state.`,
    rejectReason: (_all, [last], isSingle): string => {
      if (!isSingle) return 'No branch reaches an accepting state.';
      if (successors(last).length > 0) {
        return 'The machine repeats the same configurations for ever, so it never accepts.';
      }
      const symbols = last.tapes.map((tape) => tape.head).join(', ');
      return `${name(last.stateId)} has no transition for reading ${symbols}.`;
    },
  };
}
