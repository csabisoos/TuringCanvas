import { formatLabel } from '../../core/model/labels';
import type { DocState, DocTransition, GraphDocument, GraphKind } from '../../types/document';

export const nameOfState = (doc: GraphDocument, id: string): string =>
  doc.states.find((s) => s.id === id)?.name ?? '';

/** What a screen reader says: "q0, initial, accepting". */
export function describeState(state: DocState, kind: GraphKind, isActive = false): string {
  const parts = [state.name];
  if (state.initial) parts.push('initial');
  if (state.accepting) parts.push('accepting');
  if (kind === 'moore') {
    parts.push(state.output === undefined ? 'no output yet' : `output ${state.output || 'ε'}`);
  }
  if (isActive) parts.push('active');
  return parts.join(', ');
}

/** "Transition q0 to q1 on 0, 1" */
export function describeTransition(doc: GraphDocument, transition: DocTransition): string {
  const { from, to, labels } = transition;
  const text = labels.map((label) => formatLabel(doc.kind, label));
  const separator = doc.kind === 'pda' || doc.kind === 'tm' ? ' | ' : ', ';
  return `Transition ${nameOfState(doc, from)} to ${nameOfState(doc, to)} on ${text.join(separator)}`;
}
