import type {
  AnyLabel,
  DocNote,
  DocState,
  DocTest,
  DocTransition,
  GraphDocument,
  GraphKind,
  Move,
  TcDocument,
} from '../../types/document';
import type { AutomataEdge, AutomataNode, CanvasAnnotation } from '../../types/ui';
import { fromLegacyGraph } from '../model/adapters';
import { formatLabel, parseLabels, sameLabel } from '../model/labels';

interface MachineKind {
  kind: GraphKind;
  tapes: number;
}
/** What an old file probably is; its kind may be a word this version does not know. */
export interface LikelyKind {
  kind: string;
  tapes: number;
}

export type ReadResult =
  | { status: 'ok'; doc: TcDocument; notice: string | null }
  | {
      status: 'ask';
      kinds: MachineKind[];
      choose: (index: number) => ReadResult;
    }
  | { status: 'error'; message: string };

export const NOT_OUR_FILE = 'This is not a TuringCanvas or JFLAP file.';
const VERSION = 2;

/** Its message goes to the user. */
export class FileError extends Error {}

export function serializeDocument(doc: TcDocument): string {
  return JSON.stringify({ format: 'turingcanvas', version: VERSION, document: doc }, null, 2);
}

/** Checks everything, so that nothing on screen changes when a file is refused. */
export function readJson(text: string, name: string, likely?: LikelyKind): ReadResult {
  try {
    const file = parse(text);
    if (isRecord(file) && file.format === 'turingcanvas' && typeof file.version === 'number') {
      if (file.version > VERSION) {
        throw new FileError('This file was made with a newer TuringCanvas.');
      }
      return { status: 'ok', doc: readDocument(record(file.document, 'The file')), notice: null };
    }
    if (isRecord(file) && Array.isArray(file.nodes) && Array.isArray(file.edges)) {
      return readOldFile(file, name, likely);
    }
    throw new FileError(NOT_OUR_FILE);
  } catch (error) {
    if (error instanceof FileError) return { status: 'error', message: error.message };
    throw error;
  }
}

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw new FileError(NOT_OUR_FILE);
  }
}

// ── Reading fields ───────────────────────────────────────────────────────────

type Fields = Record<string, unknown>;

const isRecord = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isString = (value: unknown): value is string => typeof value === 'string';
const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean';
const isNumber = (value: unknown): value is number => Number.isFinite(value);
const isStrings = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every(isString);
const oneOf =
  <T>(...values: T[]) =>
  (value: unknown): value is T =>
    (values as unknown[]).includes(value);

function record(value: unknown, place: string): Fields {
  if (!isRecord(value)) throw new FileError(`${place} is damaged.`);
  return value;
}

function field<T>(from: Fields, key: string, is: (value: unknown) => value is T, place: string): T {
  const value = from[key];
  if (!is(value)) throw new FileError(`${place} has no valid ${key}.`);
  return value;
}

/** Reads a list; `noun` and the number of the item say where something is wrong. */
function list<T>(
  from: Fields,
  key: string,
  noun: string,
  read: (item: Fields, place: string) => T,
): T[] {
  return field(from, key, Array.isArray as (value: unknown) => value is unknown[], 'The file').map(
    (item, i) => {
      const place = `${noun} ${(i + 1).toString()}`;
      return read(record(item, place), place);
    },
  );
}

// ── Version 2 ────────────────────────────────────────────────────────────────

const readTests = (from: Fields): DocTest[] =>
  list(from, 'tests', 'Test', (test, place) => ({
    id: field(test, 'id', isString, place),
    input: field(test, 'input', isString, place),
    expected: field(test, 'expected', oneOf('accept' as const, 'reject' as const, null), place),
  }));

function readDocument(from: Fields): TcDocument {
  const kind = field(
    from,
    'kind',
    oneOf<TcDocument['kind']>('fa', 'pda', 'tm', 'mealy', 'moore', 'grammar', 'regex'),
    'The file',
  );
  const base = {
    id: field(from, 'id', isString, 'The file'),
    name: field(from, 'name', isString, 'The file'),
  };
  if (kind === 'grammar') {
    const rules = list(from, 'rules', 'Rule', (rule, place) => ({
      id: field(rule, 'id', isString, place),
      left: field(rule, 'left', isString, place),
      right: field(rule, 'right', isString, place),
    }));
    return { ...base, kind, rules };
  }
  if (kind === 'regex') {
    const expression = field(from, 'expression', isString, 'The file');
    return { ...base, kind, expression, tests: readTests(from) };
  }
  return readGraph(from, kind, base);
}

function readGraph(
  from: Fields,
  kind: GraphKind,
  base: { id: string; name: string },
): GraphDocument {
  const ids = new Set<string>();
  const newId = (item: Fields, place: string): string => {
    const id = field(item, 'id', isString, place);
    if (ids.has(id)) throw new FileError(`${place} has the same id as something else in the file.`);
    ids.add(id);
    return id;
  };

  let hasInitial = false;
  const states = list(from, 'states', 'State', (item, place): DocState => {
    const state: DocState = {
      id: newId(item, place),
      name: field(item, 'name', isString, place),
      x: field(item, 'x', isNumber, place),
      y: field(item, 'y', isNumber, place),
      initial: field(item, 'initial', isBoolean, place),
      accepting: field(item, 'accepting', isBoolean, place),
    };
    if (state.initial && hasInitial) {
      throw new FileError(`${place} is a second initial state. A machine has one.`);
    }
    hasInitial ||= state.initial;
    if (item.output !== undefined) {
      if (kind !== 'moore') {
        throw new FileError(`${place} has an output, but only Moore machines have outputs.`);
      }
      state.output = field(item, 'output', isString, place);
    }
    return state;
  });

  const tapes = kind === 'tm' ? field(from, 'tapes', oneOf(1, 2, 3, 4, 5), 'The file') : 1;
  const stateIds = new Set(states.map((state) => state.id));
  const pairs = new Set<string>();
  const transitions = list(from, 'transitions', 'Transition', (item, place): DocTransition => {
    const transition = {
      id: newId(item, place),
      from: field(item, 'from', isString, place),
      to: field(item, 'to', isString, place),
      labels: field(item, 'labels', Array.isArray as (v: unknown) => v is unknown[], place).map(
        (label) => readLabel(kind, label, tapes, place),
      ),
    };
    if (!stateIds.has(transition.from)) {
      throw new FileError(`${place} starts at state ${transition.from}, which is not in the file.`);
    }
    if (!stateIds.has(transition.to)) {
      throw new FileError(`${place} points to state ${transition.to}, which is not in the file.`);
    }
    const pair = JSON.stringify([transition.from, transition.to]);
    if (pairs.has(pair)) {
      throw new FileError(`${place} connects the same states as an earlier one.`);
    }
    pairs.add(pair);
    const { labels } = transition;
    if (labels.length === 0) throw new FileError(`${place} has no label.`);
    if (labels.some((label, i) => labels.slice(0, i).some((other) => sameLabel(label, other)))) {
      throw new FileError(`${place} has the same label twice.`);
    }
    return transition;
  });

  const notes = list(from, 'notes', 'Note', (item, place): DocNote => ({
    id: newId(item, place),
    x: field(item, 'x', isNumber, place),
    y: field(item, 'y', isNumber, place),
    text: field(item, 'text', isString, place),
  }));

  const graph = { ...base, kind, states, transitions, notes, tests: readTests(from) };
  const extra =
    kind === 'tm'
      ? { tapes }
      : kind === 'pda'
        ? {
            acceptance: field(
              from,
              'acceptance',
              oneOf('finalState', 'emptyStack', 'both'),
              'The file',
            ),
          }
        : {};
  // Every label was read as one of this kind.
  return { ...graph, ...extra } as GraphDocument;
}

function readLabel(kind: GraphKind, value: unknown, tapes: number, place: string): AnyLabel {
  const wrong = `${place} has a label that does not fit this kind of machine.`;
  const from = record(value, place);
  const label = ((): AnyLabel | null => {
    const { read, write, pop, push, move } = from;
    if (kind === 'tm') {
      const isMoves = (v: unknown): v is Move[] =>
        Array.isArray(v) && v.every(oneOf<Move>('L', 'R', 'S'));
      const size = tapes;
      return isStrings(read) && isStrings(write) && isMoves(move) && read.length === size
        ? { read, write, move }
        : null;
    }
    if (!isString(read)) return null;
    if (kind === 'pda') return isStrings(pop) && isStrings(push) ? { read, pop, push } : null;
    if (kind === 'mealy') return isString(write) ? { read, write } : null;
    return { read };
  })();
  if (label === null) throw new FileError(wrong);
  // A label is valid exactly if its own text reads back as the same label.
  const again = parseLabels(kind, formatLabel(kind, label), tapes);
  if (!again.ok || again.labels.length !== 1 || !sameLabel(again.labels[0], label)) {
    throw new FileError(wrong);
  }
  return label;
}

// ── Files of the old version: { nodes, edges, annotations? } without a kind ──

const OLD_KINDS: MachineKind[] = [
  { kind: 'fa', tapes: 1 },
  { kind: 'pda', tapes: 1 },
  ...[1, 2, 3, 4, 5].map((tapes) => ({ kind: 'tm' as const, tapes })),
  { kind: 'mealy', tapes: 1 },
  { kind: 'moore', tapes: 1 },
];

function readOldFile(file: Fields, name: string, likely?: LikelyKind): ReadResult {
  const flag = (value: unknown): value is boolean | undefined =>
    value === undefined || isBoolean(value);
  const position = (item: Fields, place: string): { x: number; y: number } => {
    const at = field(item, 'position', isRecord, place);
    return { x: field(at, 'x', isNumber, place), y: field(at, 'y', isNumber, place) };
  };
  const nodes = list(file, 'nodes', 'State', (item, place): AutomataNode => {
    const output = item.mooreOutput;
    return {
      id: field(item, 'id', isString, place),
      label: field(item, 'label', isString, place),
      position: position(item, place),
      isInitial: field(item, 'isInitial', flag, place) ?? false,
      isAccepting: field(item, 'isAccepting', flag, place) ?? false,
      ...(isString(output) ? { mooreOutput: output } : {}),
    };
  });
  const edges = list(file, 'edges', 'Transition', (item, place): AutomataEdge => ({
    id: field(item, 'id', isString, place),
    source: field(item, 'source', isString, place),
    target: field(item, 'target', isString, place),
    symbols: field(item, 'symbols', isStrings, place),
  }));
  const annotations =
    file.annotations === undefined
      ? []
      : list(file, 'annotations', 'Note', (item, place): CanvasAnnotation => ({
          id: field(item, 'id', isString, place),
          text: field(item, 'text', isString, place),
          position: position(item, place),
        }));

  const open = ({ kind, tapes }: MachineKind): ReadResult => {
    const graph = { nodes, edges, annotations };
    const { doc, unreadable } = fromLegacyGraph(kind, graph, { name, tapes });
    return { status: 'ok', doc, notice: unreadableNotice(unreadable) };
  };

  // Only Moore machines have outputs in their states.
  const wanted = nodes.some((node) => node.mooreOutput !== undefined)
    ? { kind: 'moore', tapes: 1 }
    : likely;
  const matches = (k: MachineKind): boolean => k.kind === wanted?.kind && k.tapes === wanted.tapes;
  const symbols = edges.flatMap((edge) => edge.symbols);
  if (symbols.length === 0) {
    const known = OLD_KINDS.find(matches);
    if (known) return open(known);
    const kinds = OLD_KINDS.filter(({ tapes }) => tapes <= 2);
    return { status: 'ask', kinds, choose: (index) => open(kinds[index]) };
  }
  // Every new transition used to be labelled ε, whatever the machine, so ε alone says nothing.
  const telling = symbols.filter((symbol) => symbol.trim() !== 'ε');
  const readable = OLD_KINDS.map(
    ({ kind, tapes }) => telling.filter((s) => parseLabels(kind, s, tapes).ok).length,
  );
  const best = OLD_KINDS.filter((_, i) => readable[i] === Math.max(...readable));
  return open(best.find(matches) ?? best[0]);
}

export function unreadableNotice(count: number): string | null {
  if (count === 0) return null;
  return count === 1
    ? '1 label could not be read. It is kept as a note.'
    : `${count.toString()} labels could not be read. They are kept as notes.`;
}
