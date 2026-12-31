import { addState, connect, createDocument } from '../../core/model/edit';
import type { GraphDocument } from '../../types/document';
import { rng } from './random';

/** 200 states in a grid and 400 transitions between random ones; always the same. */
export function largeDocument(): GraphDocument {
  const next = rng(1);
  let doc: GraphDocument = {
    ...(createDocument('fa', { name: 'Large' }) as GraphDocument),
    id: 'large',
  };
  for (let i = 0; i < 200; i++) {
    doc = addState(doc, { x: (i % 20) * 150, y: Math.floor(i / 20) * 150 }).doc;
  }
  const pick = <T>(items: readonly T[]): T => items[Math.floor(next() * items.length)];
  while (doc.transitions.length < 400) {
    doc = connect(doc, pick(doc.states).id, pick(doc.states).id, [{ read: pick(['a', 'b']) }]).doc;
  }
  return doc;
}
