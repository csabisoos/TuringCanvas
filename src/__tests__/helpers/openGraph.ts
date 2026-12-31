import { fromLegacyGraph } from '../../core/model/adapters';
import { connect } from '../../core/model/edit';
import { parseLabels } from '../../core/model/labels';
import { editGraph, openDocument } from '../../store/documentStore';
import type { GraphKind } from '../../types/document';
import type { AutomataEdge, AutomataNode } from '../../types/ui';

/** Opens a drawing the way a file is opened; ids are kept, so tests can name them. */
export function openGraph(
  kind: GraphKind,
  nodes: AutomataNode[] = [],
  edges: AutomataEdge[] = [],
): void {
  const { doc, unreadable } = fromLegacyGraph(kind, { nodes, edges });
  if (unreadable > 0) throw new Error('The test graph has a label that cannot be read.');
  openDocument(doc, null);
}

export function addNode(node: AutomataNode): void {
  editGraph((doc) => ({
    ...doc,
    states: [...doc.states, ...fromLegacyGraph(doc.kind, { nodes: [node], edges: [] }).doc.states],
  }));
}

export function addEdge({ id, source, target, symbols }: AutomataEdge): void {
  editGraph((doc) => {
    const result = parseLabels(doc.kind, symbols.join(','));
    if (!result.ok) throw new Error(result.error);
    return connect(doc, source, target, result.labels, id).doc;
  });
}
