/** The drawing as a formal definition. Names of states are plain text; the view sets them in italics. */
import { BLANK, formatStack } from '../../core/model/labels';
import type { GraphDocument, PdaDocument, TmDocument } from '../../types/document';

export interface DefinitionRow {
  symbol: string;
  value: string;
}
export interface TableCell {
  text: string;
  transitionIds: string[];
}
export interface TransitionTableData {
  columns: string[];
  rows: { stateId: string; initial: boolean; accepting: boolean; cells: TableCell[] }[];
}

const TUPLES = {
  fa: 'Q, Σ, δ, q₀, F',
  pda: 'Q, Σ, Γ, δ, q₀, Z, F',
  tm: 'Q, Σ, Γ, δ, q₀, □, F',
  mealy: 'Q, Σ, Γ, δ, λ, q₀',
  moore: 'Q, Σ, Γ, δ, λ, q₀',
};

/** `first` stands before the others if it is there. */
function sorted(symbols: Iterable<string>, first = ''): string[] {
  return [...new Set(symbols)].sort((a, b) =>
    a === first ? -1 : b === first ? 1 : a < b ? -1 : a > b ? 1 : 0,
  );
}

const set = (items: string[]): string => (items.length === 0 ? '∅' : `{${items.join(', ')}}`);

export function definitionRows(doc: GraphDocument): DefinitionRow[] {
  const initial = doc.states.find((s) => s.initial)?.name ?? '?';
  const rows = [
    { symbol: 'M', value: `(${TUPLES[doc.kind].replace('q₀', () => initial)})` },
    { symbol: 'Q', value: set(doc.states.map((s) => s.name)) },
    { symbol: 'Σ', value: set(inputAlphabet(doc)) },
  ];
  const gamma = secondAlphabet(doc);
  if (gamma) rows.push({ symbol: 'Γ', value: set(gamma) });
  if (doc.kind !== 'mealy' && doc.kind !== 'moore') {
    rows.push({
      symbol: 'F',
      value: set(doc.states.filter((s) => s.accepting).map((s) => s.name)),
    });
  }
  return rows;
}

function inputAlphabet(doc: GraphDocument): string[] {
  if (doc.kind === 'tm') {
    // The input is on the first tape. Which of its symbols are only marks cannot be told.
    const read = doc.transitions.flatMap((t) => t.labels.map((l) => l.read[0]));
    return sorted(read).filter((symbol) => symbol !== BLANK);
  }
  const labels: { read: string }[] = doc.transitions.flatMap((t) => t.labels);
  return sorted(labels.flatMap((l) => Array.from(l.read)));
}

/** Of the stack, the tapes or the output. */
function secondAlphabet(doc: GraphDocument): string[] | null {
  switch (doc.kind) {
    case 'fa':
      return null;
    case 'pda':
      return sorted(
        ['Z', ...doc.transitions.flatMap((t) => t.labels.flatMap((l) => [...l.pop, ...l.push]))],
        'Z',
      );
    case 'tm':
      return sorted(
        [
          BLANK,
          ...doc.transitions.flatMap((t) => t.labels.flatMap((l) => [...l.read, ...l.write])),
        ],
        BLANK,
      );
    case 'mealy':
      return sorted(doc.transitions.flatMap((t) => t.labels.flatMap((l) => Array.from(l.write))));
    case 'moore':
      return sorted(doc.states.flatMap((s) => Array.from(s.output ?? '')));
  }
}

/** null: a pushdown automaton or Turing machine, whose moves are listed instead. */
export function transitionTable(doc: GraphDocument): TransitionTableData | null {
  if (doc.kind === 'pda' || doc.kind === 'tm') return null;
  const moves: { id: string; from: string; to: string; read: string; write?: string }[] =
    doc.transitions.flatMap(({ id, from, to, labels }) =>
      labels.map((label: { read: string; write?: string }) => ({ id, from, to, ...label })),
    );
  const reads = sorted(moves.map((m) => m.read)).filter((read) => read !== '');
  if (moves.some((m) => m.read === '')) reads.push('');
  const rows = doc.states.map((state) => {
    const cells = reads.map((read): TableCell => {
      const here = moves.filter((m) => m.from === state.id && m.read === read);
      const targets = doc.states.flatMap(({ id, name }) =>
        here
          .filter((m) => m.to === id)
          .map((m) => (m.write === undefined ? name : `${name} / ${m.write || 'ε'}`)),
      );
      return {
        text: targets.length < 2 ? targets.join('') : set(targets),
        transitionIds: [...new Set(here.map((m) => m.id))],
      };
    });
    if (doc.kind === 'moore') {
      const text = state.output === undefined ? '?' : state.output || 'ε';
      cells.push({ text, transitionIds: [] });
    }
    return { stateId: state.id, initial: state.initial, accepting: state.accepting, cells };
  });
  const columns = reads.map((read) => read || 'ε');
  return { columns: doc.kind === 'moore' ? [...columns, 'λ'] : columns, rows };
}

export function transitionList(
  doc: PdaDocument | TmDocument,
): { text: string; transitionId: string }[] {
  const names = new Map(doc.states.map((s) => [s.id, s.name]));
  const line = (
    t: { id: string; from: string; to: string },
    read: string[],
    result: string[],
  ): { text: string; transitionId: string } => ({
    text: `δ(${[names.get(t.from), ...read].join(', ')}) = (${[names.get(t.to), ...result].join(', ')})`,
    transitionId: t.id,
  });
  return doc.kind === 'pda'
    ? doc.transitions.flatMap((t) =>
        t.labels.map((l) => line(t, [l.read || 'ε', formatStack(l.pop)], [formatStack(l.push)])),
      )
    : doc.transitions.flatMap((t) => t.labels.map((l) => line(t, l.read, [...l.write, ...l.move])));
}
