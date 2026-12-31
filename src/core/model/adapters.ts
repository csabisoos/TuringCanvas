import type { State } from '../../types/automata';
import type {
  AnyLabel,
  DocState,
  GraphDocument,
  GraphKind,
  PdaDocument,
} from '../../types/document';
import type { PDAData, PDATransition } from '../../types/pda';
import type { AutomataEdge, AutomataNode, CanvasAnnotation } from '../../types/ui';
import { addNote, arrange, connect, createDocument, freeStateName, newDocumentId } from './edit';
import { formatLabel, parseLabels } from './labels';

/** The shape the existing algorithms in src/core work on. ε is the letter 'ε' there. */
export interface LegacyGraph {
  nodes: AutomataNode[];
  edges: AutomataEdge[];
  annotations: CanvasAnnotation[];
}

export function toLegacyGraph(doc: GraphDocument): LegacyGraph {
  return {
    nodes: doc.states.map((s) => ({
      id: s.id,
      label: s.name,
      position: { x: s.x, y: s.y },
      isInitial: s.initial,
      isAccepting: s.accepting,
      ...(s.output === undefined ? {} : { mooreOutput: s.output || 'ε' }),
    })),
    edges: doc.transitions.map((t) => ({
      id: t.id,
      source: t.from,
      target: t.to,
      symbols: t.labels.map((label) => formatLabel(doc.kind, label)),
    })),
    annotations: doc.notes.map((n) => ({ id: n.id, position: { x: n.x, y: n.y }, text: n.text })),
  };
}

/**
 * Makes a document from the old shape: parallel transitions become one, transitions without
 * their states go, and labels that cannot be read are kept as notes next to the transition.
 */
export function fromLegacyGraph(
  kind: GraphKind,
  graph: { nodes: AutomataNode[]; edges: AutomataEdge[]; annotations?: CanvasAnnotation[] },
  options: { name?: string; tapes?: number } = {},
): { doc: GraphDocument; unreadable: number } {
  const names = new Set<string>();
  const states = new Map<string, DocState>();
  for (const node of graph.nodes) {
    if (states.has(node.id)) continue;
    const wanted = node.label.trim();
    const name = wanted === '' || names.has(wanted) ? freeStateName(names) : wanted;
    names.add(name);
    const output = node.mooreOutput?.trim();
    states.set(node.id, {
      id: node.id,
      name,
      x: node.position.x,
      y: node.position.y,
      initial: node.isInitial && ![...states.values()].some((s) => s.initial),
      accepting: node.isAccepting,
      ...(kind === 'moore' && output !== undefined
        ? { output: output === 'ε' || output === 'λ' ? '' : output }
        : {}),
    });
  }
  let doc: GraphDocument = {
    ...(createDocument(kind, options) as GraphDocument),
    states: [...states.values()],
  };
  const taken = new Set([...states.keys(), ...graph.edges.map((edge) => edge.id)]);
  for (const { id, position, text } of graph.annotations ?? []) {
    const note = { id: taken.has(id) ? newDocumentId() : id, ...position, text };
    taken.add(note.id);
    doc = { ...doc, notes: [...doc.notes, note] };
  }

  let unreadable = 0;
  for (const edge of graph.edges) {
    const from = states.get(edge.source);
    const to = states.get(edge.target);
    if (!from || !to) continue;
    const labels: AnyLabel[] = [];
    for (const symbol of edge.symbols) {
      const result = parseLabels(kind, symbol, options.tapes);
      if (result.ok) {
        labels.push(...result.labels);
      } else {
        doc = noteUnreadable(doc, from, to, symbol, unreadable);
        unreadable++;
      }
    }
    doc = connect(doc, from.id, to.id, labels, edge.id).doc;
  }
  return { doc, unreadable };
}

/** Keeps a label that cannot be read as a note next to its transition; `index` avoids overlaps. */
export function noteUnreadable(
  doc: GraphDocument,
  from: DocState,
  to: DocState,
  text: string,
  index: number,
): GraphDocument {
  const at = { x: (from.x + to.x) / 2 + 20, y: (from.y + to.y) / 2 + 30 + 40 * index };
  return addNote(doc, at, `${from.name} → ${to.name}: "${text}"`).doc;
}

const FIRST_STACK_SYMBOL = 'Z';

/** Arranges the states; the old form has no positions. */
export function fromPda(pda: PDAData, name: string): PdaDocument {
  // Documents always start with Z on the stack, so that name and the old one change places.
  const rename = (symbol: string): string =>
    symbol === pda.initialStackSymbol
      ? FIRST_STACK_SYMBOL
      : symbol === FIRST_STACK_SYMBOL
        ? pda.initialStackSymbol
        : symbol;
  let doc: PdaDocument = {
    ...(createDocument('pda', { name }) as PdaDocument),
    acceptance: pda.acceptanceCriteria,
    states: [...pda.states.values()].map((s) => ({
      id: s.id,
      name: s.name,
      x: 0,
      y: 0,
      initial: s.isInitial,
      accepting: s.isAccepting,
    })),
  };
  for (const t of pda.transitions) {
    const pop = t.popSymbol === '' ? [] : [rename(t.popSymbol)];
    const label = { read: t.inputSymbol, pop, push: t.pushSymbols.map(rename) };
    doc = connect(doc, t.fromStateId, t.toStateId, [label]).doc;
  }
  return arrange(doc, 'circular');
}

/** The old form pops one symbol at a time, so a longer pop becomes a chain of new states. */
export function toPda(doc: PdaDocument): PDAData {
  const names = new Set(doc.states.map((s) => s.name));
  const states = new Map<string, State>(
    doc.states.map((s) => [
      s.id,
      { id: s.id, name: s.name, isInitial: s.initial, isAccepting: s.accepting },
    ]),
  );
  const transitions: PDATransition[] = [];
  let hasChains = false;
  for (const { from, to, labels } of doc.transitions) {
    for (const { read, pop, push } of labels) {
      let fromStateId = from;
      for (const popSymbol of pop.slice(0, -1)) {
        hasChains = true;
        const name = freeStateName(names);
        names.add(name);
        const id = `chain ${states.size.toString()}`;
        states.set(id, { id, name, isInitial: false, isAccepting: false });
        transitions.push({
          fromStateId,
          toStateId: id,
          inputSymbol: '',
          popSymbol,
          pushSymbols: [],
        });
        fromStateId = id;
      }
      transitions.push({
        fromStateId,
        toStateId: to,
        inputSymbol: read,
        popSymbol: pop.length > 0 ? pop[pop.length - 1] : '',
        pushSymbols: push,
      });
    }
  }
  const isStrict = hasChains && doc.acceptance === 'emptyStack';
  if (isStrict) {
    // In the middle of a chain the stack can be empty for a moment. That must not accept.
    for (const { id } of doc.states) {
      const state = states.get(id);
      if (state) states.set(id, { ...state, isAccepting: true });
    }
  }
  return {
    states,
    inputAlphabet: new Set(transitions.map((t) => t.inputSymbol).filter((s) => s !== '')),
    stackAlphabet: new Set([
      FIRST_STACK_SYMBOL,
      ...transitions.flatMap((t) => [t.popSymbol, ...t.pushSymbols]).filter((s) => s !== ''),
    ]),
    transitions,
    initialStackSymbol: FIRST_STACK_SYMBOL,
    acceptanceCriteria: isStrict ? 'both' : doc.acceptance,
  };
}
