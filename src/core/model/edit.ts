import type {
  AnyLabel,
  DocNote,
  DocState,
  DocTest,
  DocTransition,
  DocumentKind,
  GraphDocument,
  MooreDocument,
  Point,
  RegexDocument,
  TcDocument,
  TmDocument,
} from '../../types/document';
import { autoLayout, type LayoutAlgorithm } from '../layout/graphLayout';
import { toLegacyGraph } from './adapters';
import { BLANK, sameLabel } from './labels';

/*
 * Every function returns a new document, or the same object if nothing changes.
 * They keep the invariants of docs/superpowers/specs/2026-12-31-revival-design.md, 4.2.
 */

export const newDocumentId = (): string =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

export function createDocument(
  kind: DocumentKind,
  options: { name?: string; tapes?: number } = {},
): TcDocument {
  const base = { id: newDocumentId(), name: options.name ?? 'Untitled' };
  const graph = { ...base, states: [], transitions: [], notes: [], tests: [] };
  switch (kind) {
    case 'pda':
      return { ...graph, kind, acceptance: 'finalState' };
    case 'tm':
      return { ...graph, kind, tapes: options.tapes ?? 1 };
    case 'fa':
    case 'mealy':
    case 'moore':
      return { ...graph, kind };
    case 'grammar':
      return { ...base, kind, rules: [] };
    case 'regex':
      return { ...base, kind, expression: '', tests: [] };
  }
}

const usedIds = (doc: GraphDocument): Set<string> =>
  new Set([...doc.states, ...doc.transitions, ...doc.notes].map((item) => item.id));

/** An id that no state, transition or note of the document has. */
function freshId(doc: GraphDocument, prefix: string): string {
  const used = usedIds(doc);
  let n = used.size;
  while (used.has(`${prefix}${n.toString()}`)) n++;
  return `${prefix}${n.toString()}`;
}

/** Replaces the items a function changes; keeps the array if it changes none. */
function mapItems<T>(items: T[], change: (item: T) => T): T[] {
  const changed = items.map(change);
  return changed.some((item, i) => item !== items[i]) ? changed : items;
}

function withStates<D extends GraphDocument>(doc: D, change: (state: DocState) => DocState): D {
  const states = mapItems(doc.states, change);
  return states === doc.states ? doc : { ...doc, states };
}

export function freeStateName(taken: ReadonlySet<string>): string {
  let n = 0;
  while (taken.has(`q${n.toString()}`)) n++;
  return `q${n.toString()}`;
}

export function addState<D extends GraphDocument>(doc: D, at: Point): { doc: D; id: string } {
  const id = freshId(doc, 's');
  const state: DocState = {
    id,
    name: freeStateName(new Set(doc.states.map((s) => s.name))),
    x: at.x,
    y: at.y,
    initial: doc.states.length === 0,
    accepting: false,
  };
  return { doc: { ...doc, states: [...doc.states, state] }, id };
}

export function renameProblem(doc: GraphDocument, id: string, name: string): string | null {
  const wanted = name.trim();
  if (wanted === '') return 'Give the state a name.';
  return doc.states.some((s) => s.id !== id && s.name === wanted)
    ? `Another state is already called ${wanted}.`
    : null;
}

export function renameState<D extends GraphDocument>(doc: D, id: string, name: string): D {
  if (renameProblem(doc, id, name) !== null) return doc;
  const wanted = name.trim();
  return withStates(doc, (s) => (s.id === id && s.name !== wanted ? { ...s, name: wanted } : s));
}

export function setInitial<D extends GraphDocument>(doc: D, id: string | null): D {
  if (id !== null && !doc.states.some((s) => s.id === id)) return doc;
  return withStates(doc, (s) => (s.initial === (s.id === id) ? s : { ...s, initial: s.id === id }));
}

export function setAccepting<D extends GraphDocument>(doc: D, id: string, accepting: boolean): D {
  return withStates(doc, (s) =>
    s.id === id && s.accepting !== accepting ? { ...s, accepting } : s,
  );
}

/** undefined: not set yet; '': ε. */
export function setOutput(
  doc: MooreDocument,
  id: string,
  output: string | undefined,
): MooreDocument {
  return withStates(doc, (s) => {
    if (s.id !== id || s.output === output) return s;
    const next = { ...s, output };
    if (output === undefined) delete next.output;
    return next;
  });
}

const distinct = (labels: AnyLabel[]): AnyLabel[] =>
  labels.filter((label, i) => !labels.slice(0, i).some((other) => sameLabel(label, other)));

/** Labels and transitions belong to one kind; the caller passes labels of the document's kind. */
const withTransitions = <D extends GraphDocument>(doc: D, transitions: DocTransition[]): D => ({
  ...doc,
  transitions,
});

/**
 * Adds labels to the transition between two states, and makes it if there is none.
 * A new transition gets the wanted id if that is free.
 */
export function connect<D extends GraphDocument>(
  doc: D,
  from: string,
  to: string,
  labels: AnyLabel[],
  wantedId = '',
): { doc: D; id: string } {
  const transitions: DocTransition[] = doc.transitions;
  const existing = transitions.find((t) => t.from === from && t.to === to);
  if (existing) {
    return { doc: setLabels(doc, existing.id, [...existing.labels, ...labels]), id: existing.id };
  }
  const known = (id: string): boolean => doc.states.some((s) => s.id === id);
  if (labels.length === 0 || !known(from) || !known(to)) return { doc, id: '' };
  const id = wantedId === '' || usedIds(doc).has(wantedId) ? freshId(doc, 't') : wantedId;
  const added = { id, from, to, labels: distinct(labels) };
  return { doc: withTransitions(doc, [...transitions, added]), id };
}

/** No labels removes the transition. */
export function setLabels<D extends GraphDocument>(
  doc: D,
  transitionId: string,
  labels: AnyLabel[],
): D {
  if (labels.length === 0) return removeItems(doc, new Set([transitionId]));
  const wanted = distinct(labels);
  const before: DocTransition[] = doc.transitions;
  const after = mapItems(before, (t) =>
    t.id !== transitionId ||
    (t.labels.length === wanted.length && t.labels.every((l, i) => sameLabel(l, wanted[i])))
      ? t
      : { ...t, labels: wanted },
  );
  return after === before ? doc : withTransitions(doc, after);
}

/** Removes states with their transitions, transitions and notes. */
export function removeItems<D extends GraphDocument>(doc: D, ids: ReadonlySet<string>): D {
  const states = doc.states.filter((s) => !ids.has(s.id));
  const before: DocTransition[] = doc.transitions;
  const transitions = before.filter((t) => ![t.id, t.from, t.to].some((id) => ids.has(id)));
  const notes = doc.notes.filter((n) => !ids.has(n.id));
  if (
    states.length === doc.states.length &&
    transitions.length === before.length &&
    notes.length === doc.notes.length
  ) {
    return doc;
  }
  return { ...withTransitions(doc, transitions), states, notes };
}

/** Moves states and notes. */
export function moveItems<D extends GraphDocument>(
  doc: D,
  positions: ReadonlyMap<string, Point>,
): D {
  const move = <T extends Point & { id: string }>(item: T): T => {
    const to = positions.get(item.id);
    return to && (to.x !== item.x || to.y !== item.y) ? { ...item, x: to.x, y: to.y } : item;
  };
  const states = mapItems(doc.states, move);
  const notes = mapItems(doc.notes, move);
  return states === doc.states && notes === doc.notes ? doc : { ...doc, states, notes };
}

export function addNote<D extends GraphDocument>(
  doc: D,
  at: Point,
  text = '',
): { doc: D; id: string } {
  const note: DocNote = { id: freshId(doc, 'n'), x: at.x, y: at.y, text };
  return { doc: { ...doc, notes: [...doc.notes, note] }, id: note.id };
}

export function setNoteText<D extends GraphDocument>(doc: D, id: string, text: string): D {
  const notes = mapItems(doc.notes, (n) => (n.id === id && n.text !== text ? { ...n, text } : n));
  return notes === doc.notes ? doc : { ...doc, notes };
}

export function arrange<D extends GraphDocument>(doc: D, algorithm: LayoutAlgorithm): D {
  const { nodes, edges } = toLegacyGraph(doc);
  const placed = autoLayout(nodes, edges, algorithm);
  return moveItems(doc, new Map(placed.map((node) => [node.id, node.position])));
}

/** A new tape is blank and its head stays; a lost tape takes its part of every label with it. */
export function setTapes(doc: TmDocument, tapes: number): TmDocument {
  if (tapes === doc.tapes) return doc;
  const fit = <T>(items: T[], filler: T): T[] =>
    Array.from({ length: tapes }, (_, i) => (i < items.length ? items[i] : filler));
  const resized = doc.transitions.map((t) => ({
    ...t,
    labels: distinct(
      t.labels.map((l) => ({
        read: fit(l.read, BLANK),
        write: fit(l.write, BLANK),
        move: fit(l.move, 'S'),
      })),
    ),
  }));
  return withTransitions({ ...doc, tapes }, resized);
}

export function setTests<D extends GraphDocument | RegexDocument>(doc: D, tests: DocTest[]): D {
  return { ...doc, tests };
}
