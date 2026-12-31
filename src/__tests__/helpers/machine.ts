import type { GraphDocument, GraphKind, MooreDocument } from '../../types/document';
import {
  addState,
  connect,
  createDocument,
  renameState,
  setAccepting,
  setInitial,
  setOutput,
} from '../../core/model/edit';
import { parseLabels } from '../../core/model/labels';

/**
 * A machine in short form. States: '>q0 *q1 q2/1' (initial, accepting, Moore output).
 * Transitions: 'q0 q1 label text'.
 */
export function machine(
  kind: GraphKind,
  states: string,
  transitions: string[],
  tapes = 1,
): GraphDocument {
  let doc = createDocument(kind, { tapes }) as GraphDocument;
  const ids = new Map<string, string>();
  let initial: string | null = null;
  for (const text of states.split(' ')) {
    const [name, output] = text.replace(/^[>*]+/, '').split('/');
    const added = addState(doc, { x: 0, y: 0 });
    doc = renameState(added.doc, added.id, name);
    ids.set(name, added.id);
    if (/^\*?>/.test(text)) initial = added.id;
    doc = setAccepting(doc, added.id, /^>?\*/.test(text));
    if (text.includes('/')) doc = setOutput(doc as MooreDocument, added.id, output);
  }
  doc = setInitial(doc, initial);
  for (const text of transitions) {
    const [from, to, ...label] = text.split(' ');
    const result = parseLabels(kind, label.join(' '), tapes);
    if (!result.ok) throw new Error(`${text}: ${result.error}`);
    doc = connect(doc, ids.get(from) ?? '', ids.get(to) ?? '', result.labels).doc;
  }
  return doc;
}
