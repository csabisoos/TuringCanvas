import { describe, expect, it } from 'vitest';
import { diagnose, firstError } from '../../core/model/diagnose';
import { parseGrammar } from '../../core/grammar/Grammar';
import { rulesToText } from '../../core/grammar/text';
import { fromLegacyGraph } from '../../core/model/adapters';
import { parseRegex } from '../../core/regex/RegexParser';
import { ThompsonCompiler } from '../../core/regex/ThompsonCompiler';
import { runBatch } from '../../core/sim/engine';
import type { DocTest, GraphDocument, TcDocument } from '../../types/document';
import { EXAMPLES } from '..';

const machineOf = (doc: TcDocument): GraphDocument | null => {
  if (doc.kind === 'grammar') return null;
  if (doc.kind !== 'regex') return doc;
  const { nodes, edges } = ThompsonCompiler.compile(parseRegex(doc.expression));
  return fromLegacyGraph('fa', { nodes, edges }).doc;
};
const verdict = { accepted: 'accept', rejected: 'reject', limit: null } as const;

describe('examples', () => {
  it('are twelve with names of their own', () => {
    expect(EXAMPLES).toHaveLength(12);
    expect(new Set(EXAMPLES.map((e) => e.id)).size).toBe(12);
    expect(EXAMPLES.map((e) => e.create().name)).toEqual(EXAMPLES.map((e) => e.title));
  });

  it('are a new file every time', () => {
    const [first] = EXAMPLES;
    expect(first.create().id).not.toBe(first.create().id);
  });

  it.each(EXAMPLES.map((e) => [e.title, e] as const))('%s does what it says', (_title, example) => {
    const doc = example.create();
    const machine = machineOf(doc);
    if (!machine) {
      expect(doc.kind === 'grammar' && parseGrammar(rulesToText(doc.rules)).errors).toEqual([]);
      return;
    }
    expect(firstError(machine)).toBeNull();
    expect(diagnose(machine).filter((d) => d.code === 'unreachable')).toEqual([]);
    const tests: DocTest[] = 'tests' in doc ? doc.tests : [];
    expect(tests.length).toBeGreaterThan(0);
    const results = runBatch(
      machine,
      tests.map((t) => t.input),
    );
    const isTransducer = doc.kind === 'mealy' || doc.kind === 'moore';
    expect(results.map((r) => (isTransducer ? null : verdict[r.outcome]))).toEqual(
      tests.map((t) => t.expected),
    );
  });
});
