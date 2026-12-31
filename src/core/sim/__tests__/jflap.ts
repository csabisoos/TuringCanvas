import type { GraphDocument } from '../../../types/document';
import { readJff } from '../../io/jff';

const files: Record<string, string> = import.meta.glob(
  '../../../../tests/fixtures/jflap/opendsa/*.jff',
  { query: '?raw', import: 'default', eager: true },
);

/** A machine saved by JFLAP itself. */
export function jflap(name: string): GraphDocument {
  const result = readJff(files[`../../../../tests/fixtures/jflap/opendsa/${name}.jff`], name);
  if (result.status !== 'ok' || result.doc.kind === 'grammar' || result.doc.kind === 'regex') {
    throw new Error(`${name} did not open`);
  }
  return result.doc;
}
