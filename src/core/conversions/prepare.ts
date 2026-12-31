import type {
  DocState,
  DocTransition,
  FaDocument,
  FaLabel,
  GraphDocument,
  PdaDocument,
} from '../../types/document';
import type { AutomataEdge, AutomataNode } from '../../types/ui';
import { UPPER_CASE_NAME } from '../grammar/Grammar';
import { toLegacyGraph } from '../model/adapters';
import { diagnose, firstError } from '../model/diagnose';
import { createDocument, freeStateName } from '../model/edit';

/** What keeps the machine from being converted, or null. */
export function requireRunnable(doc: GraphDocument): string | null {
  return firstError(doc)?.message ?? null;
}

export function requireDfa(doc: FaDocument): string | null {
  const problem = requireRunnable(doc);
  if (problem !== null) return problem;
  const choice = diagnose(doc).find((d) => d.code === 'nondeterministic');
  return choice
    ? `${choice.message.replace('Nondeterministic:', 'Convert it to a DFA first.')}.`
    : null;
}

/** Why the letters of an automaton cannot be terminals of a grammar, or null. */
export function capitalLetters(doc: FaDocument | PdaDocument): string | null {
  const reads = doc.transitions.flatMap((t) => t.labels.map((l) => l.read));
  const capital = reads.find((read) => UPPER_CASE_NAME.test(read));
  return capital === undefined
    ? null
    : `The automaton reads ${capital}, but capital letters are variables in a grammar. Use small letters in the automaton.`;
}

/** Why these cannot be letters of a drawing, or null. */
export function unusableLetter(letters: Iterable<string>): string | null {
  for (const letter of letters) {
    if (/[,;/|\sελ]/.test(letter)) {
      return `The letter ${letter.trim() || '“space”'} has another meaning in the labels of a drawing, so the editor cannot show this automaton.`;
    }
  }
  return null;
}

interface Move {
  from: string;
  to: string;
  read: string;
}

/** A finite automaton with one transition for each pair of states. */
export function finiteAutomaton(name: string, states: DocState[], moves: Move[]): FaDocument {
  const base = createDocument('fa', { name }) as FaDocument;
  return { ...base, states, transitions: transitionsOf(moves) };
}

export function transitionsOf(moves: Move[]): DocTransition<FaLabel>[] {
  const all = new Map<string, DocTransition<FaLabel>>();
  for (const { from, to, read } of moves) {
    const id = JSON.stringify([from, to]);
    const transition = all.get(id) ?? { id, from, to, labels: [] };
    if (!transition.labels.some((l) => l.read === read)) transition.labels.push({ read });
    all.set(id, transition);
  }
  return [...all.values()];
}

/** 'ab' becomes two transitions through a new state. */
export function splitLongReads(doc: FaDocument): FaDocument {
  const isLong = (read: string): boolean => Array.from(read).length > 1;
  if (!doc.transitions.some((t) => t.labels.some((l) => isLong(l.read)))) return doc;
  const states = [...doc.states];
  const names = new Set(states.map((s) => s.name));
  const ids = new Set(states.map((s) => s.id));
  const moves: Move[] = [];
  for (const { from, to, labels } of doc.transitions) {
    const ends = [from, to].map((id) => doc.states.find((s) => s.id === id));
    const [a, b] = [ends[0] ?? { x: 0, y: 0 }, ends[1] ?? { x: 0, y: 0 }];
    for (const [row, { read }] of labels.entries()) {
      const letters = Array.from(read);
      let last = from;
      for (const [i, letter] of letters.slice(0, -1).entries()) {
        const name = freeStateName(names);
        names.add(name);
        let id = name;
        while (ids.has(id)) id += '_';
        ids.add(id);
        const part = (i + 1) / letters.length;
        states.push({
          id,
          name,
          x: Math.round(a.x + (b.x - a.x) * part),
          y: Math.round(a.y + (b.y - a.y) * part) + 110 * (row + 1),
          initial: false,
          accepting: false,
        });
        moves.push({ from: last, to: id, read: letter });
        last = id;
      }
      moves.push({ from: last, to, read: letters.length > 0 ? letters[letters.length - 1] : '' });
    }
  }
  return { ...doc, states, transitions: transitionsOf(moves) };
}

/** Said before the first step when the document had to be split. */
export function splitNote(before: FaDocument, after: FaDocument): string {
  return before === after
    ? ''
    : 'Labels with several letters were split with new states, so that every transition reads one letter. ';
}

/** For the older algorithms: the ids are the positions in `doc.states`, which are safe to join. */
export function indexedGraph(doc: FaDocument): { nodes: AutomataNode[]; edges: AutomataEdge[] } {
  const index = new Map(doc.states.map((s, i) => [s.id, i.toString()]));
  const { nodes, edges } = toLegacyGraph(doc);
  return {
    nodes: nodes.map((n) => ({ ...n, id: index.get(n.id) ?? '' })),
    edges: edges.map((e) => ({
      ...e,
      source: index.get(e.source) ?? '',
      target: index.get(e.target) ?? '',
    })),
  };
}
