import type { AnyLabel, DocTransition, GraphDocument } from '../../types/document';

export function initialStateId(doc: GraphDocument): string {
  const initial = doc.states.find((s) => s.initial);
  if (!initial) throw new Error('The machine has no initial state.');
  return initial.id;
}

export function stateNames(doc: GraphDocument): (id: string) => string {
  const names = new Map(doc.states.map((s) => [s.id, s.name]));
  return (id) => names.get(id) ?? '';
}

/** The moves out of each state, one for every label, in the form the machine works with. */
export function moves<L extends AnyLabel, M>(
  transitions: DocTransition<L>[],
  prepare: (label: L) => M,
): (stateId: string) => (M & { transitionId: string; to: string })[] {
  const from = new Map<string, (M & { transitionId: string; to: string })[]>();
  for (const { id, from: source, to, labels } of transitions) {
    const list = from.get(source) ?? [];
    for (const label of labels) list.push({ ...prepare(label), transitionId: id, to });
    from.set(source, list);
  }
  return (stateId) => from.get(stateId) ?? [];
}

export const startsAt = (input: string[], position: number, read: string[]): boolean =>
  read.every((letter, i) => input[position + i] === letter);

/** A linked list for stacks and tapes. */
export interface Cell {
  /** Equal lists have equal ids. */
  id: number;
  symbol: string;
  rest: Cell | null;
}

/**
 * Makes cells so that equal lists are the same object. Comparing two stacks then takes the same
 * time however long they are, and similar stacks share their memory.
 */
export function interner(): (symbol: string, rest: Cell | null) => Cell {
  const cells = new Map<string, Cell>();
  return (symbol, rest) => {
    const key = `${(rest?.id ?? 0).toString()}|${symbol}`;
    let cell = cells.get(key);
    if (!cell) {
      cell = { id: cells.size + 1, symbol, rest };
      cells.set(key, cell);
    }
    return cell;
  };
}

export function symbolsOf(list: Cell | null): string[] {
  const symbols: string[] = [];
  for (let cell = list; cell; cell = cell.rest) symbols.push(cell.symbol);
  return symbols;
}
