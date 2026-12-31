import type { AnyLabel, DocState, GraphDocument, GraphKind } from '../../types/document';
import type { AutomataEdge, AutomataNode, CanvasAnnotation } from '../../types/ui';
import { addNote, connect, createDocument, freeStateName } from './edit';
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
    notes: (graph.annotations ?? []).map((a) => ({
      id: a.id,
      x: a.position.x,
      y: a.position.y,
      text: a.text,
    })),
  };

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
