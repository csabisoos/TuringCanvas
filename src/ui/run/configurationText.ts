import { BLANK } from '../../core/model/labels';
import type { Configuration, TapeView } from '../../core/sim/types';
import type { GraphDocument } from '../../types/document';

/** Apart, so that the view can set the name of the state in italics. */
export interface ConfigurationLine {
  before: string;
  state: string;
  after: string;
}

/** (q0, 110), (q1, bb, aaZ), (q1, 01 | output 10); for a Turing machine 10 q1 10 for each tape. */
export function configurationLines(
  doc: GraphDocument,
  { stateId, position, stack, tapes, output }: Configuration,
  input: string,
): ConfigurationLine[] {
  const state = doc.states.find((s) => s.id === stateId)?.name ?? '';
  if (tapes) return tapes.map((tape) => tapeLine(tape, state));
  const parts = [Array.from(input).slice(position).join('') || 'ε'];
  if (stack) parts.push(stack.join('') || 'ε');
  const out = output === undefined ? '' : ` | output ${output || 'ε'}`;
  return [{ before: '(', state, after: `, ${parts.join(', ')}${out})` }];
}

function tapeLine({ cells, head }: TapeView, state: string): ConfigurationLine {
  const isBlank = (cell: { symbol: string } | undefined): boolean => cell?.symbol === BLANK;
  let start = 0;
  let end = cells.length;
  while (cells[start].index < head && isBlank(cells[start])) start++;
  while (end > 0 && cells[end - 1].index > head && isBlank(cells[end - 1])) end--;
  const text = (from: number, to: number): string =>
    cells
      .slice(from, to)
      .map((c) => c.symbol)
      .join('');
  const at = cells.findIndex((c) => c.index === head);
  // A symbol in the first or last cell means that the view does not show the whole tape.
  const left = (at > 0 && !isBlank(cells[0]) ? '…' : '') + text(start, at);
  const isCut = at < cells.length - 1 && !isBlank(cells[cells.length - 1]);
  return {
    before: left && `${left} `,
    state,
    after: ` ${text(at, end)}${isCut ? '…' : ''}`,
  };
}

export const configurationText = (
  doc: GraphDocument,
  configuration: Configuration,
  input: string,
): string =>
  configurationLines(doc, configuration, input)
    .map(({ before, state, after }) => before + state + after)
    .join('\n');

/** At most `length` characters: the middle gives way to …. */
export function shorten(text: string, length: number): string {
  const letters = Array.from(text);
  if (letters.length <= length) return text;
  const half = (length - 1) / 2;
  return [
    ...letters.slice(0, Math.ceil(half)),
    '…',
    ...letters.slice(letters.length - Math.floor(half)),
  ].join('');
}
