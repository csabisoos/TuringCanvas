import { describe, expect, it } from 'vitest';
import { machine } from '../../../__tests__/helpers/machine';
import { EXAMPLES } from '../../../examples';
import type { GraphDocument, PdaDocument, TmDocument } from '../../../types/document';
import { definitionRows, transitionList, transitionTable } from '../definition';

const rows = (doc: GraphDocument): string[] =>
  definitionRows(doc).map(({ symbol, value }) => `${symbol} = ${value}`);
const table = (doc: GraphDocument): unknown => {
  const result = transitionTable(doc);
  return result && [result.columns, ...result.rows.map((r) => r.cells.map((c) => c.text))];
};
const graphs = EXAMPLES.map((e) => e.create()).filter(
  (doc): doc is GraphDocument => 'transitions' in doc,
);

describe('the formal definition', () => {
  it('of a finite automaton', () => {
    const doc = machine('fa', '*>q0 q1 q2', ['q0 q1 1, 0', 'q1 q2 0', 'q1 q0 0', 'q2 q2 ε']);
    expect(rows(doc)).toEqual([
      'M = (Q, Σ, δ, q0, F)',
      'Q = {q0, q1, q2}',
      'Σ = {0, 1}',
      'F = {q0}',
    ]);
    expect(table(doc)).toEqual([
      ['0', '1', 'ε'],
      ['q1', 'q1', ''],
      ['{q0, q2}', '', ''],
      ['', '', 'q2'],
    ]);
    const [from, back] = [doc.transitions[1].id, doc.transitions[2].id];
    expect(new Set(transitionTable(doc)?.rows[1].cells[0].transitionIds)).toEqual(
      new Set([from, back]),
    );
  });

  it('with several letters on one transition', () => {
    const doc = machine('fa', '>q0 q1', ['q0 q1 ab']);
    expect(rows(doc)).toContain('Σ = {a, b}');
    expect(table(doc)).toEqual([['ab'], ['q1'], ['']]);
  });

  it('without an initial or accepting state', () => {
    expect(rows(machine('fa', 'q0', []))).toEqual([
      'M = (Q, Σ, δ, ?, F)',
      'Q = {q0}',
      'Σ = ∅',
      'F = ∅',
    ]);
  });

  it('of a pushdown automaton', () => {
    const doc = machine('pda', '>q0 *q1', ['q0 q0 a, Z; aZ | a, Z; ε', 'q0 q1 ε, ; ']);
    expect(rows(doc)).toEqual([
      'M = (Q, Σ, Γ, δ, q0, Z, F)',
      'Q = {q0, q1}',
      'Σ = {a}',
      'Γ = {Z, a}',
      'F = {q1}',
    ]);
    expect(table(doc)).toBeNull();
    expect(transitionList(doc as PdaDocument).map((m) => m.text)).toEqual([
      'δ(q0, a, Z) = (q0, aZ)',
      'δ(q0, a, Z) = (q0, ε)',
      'δ(q0, ε, ε) = (q1, ε)',
    ]);
  });

  it('of Turing machines with one and two tapes', () => {
    const one = machine('tm', '>q0 *q1', ['q0 q1 0; 1, R']);
    expect(rows(one)).toEqual([
      'M = (Q, Σ, Γ, δ, q0, □, F)',
      'Q = {q0, q1}',
      'Σ = {0}',
      'Γ = {□, 0, 1}',
      'F = {q1}',
    ]);
    expect(transitionList(one as TmDocument)[0].text).toBe('δ(q0, 0) = (q1, 1, R)');
    const two = machine('tm', '>q0', ['q0 q0 0, □; 0, 1, R, S'], 2);
    expect(transitionList(two as TmDocument)[0].text).toBe('δ(q0, 0, □) = (q0, 0, 1, R, S)');
  });

  it('of machines with output', () => {
    const mealy = machine('mealy', '>q0 q1', ['q0 q1 0/1', 'q1 q1 0/ε']);
    expect(rows(mealy)).toEqual(['M = (Q, Σ, Γ, δ, λ, q0)', 'Q = {q0, q1}', 'Σ = {0}', 'Γ = {1}']);
    expect(table(mealy)).toEqual([['0'], ['q1 / 1'], ['q1 / ε']]);
    const moore = machine('moore', '>q0/1 q1/ q2', ['q0 q1 0']);
    expect(rows(moore)).toContain('Γ = {1}');
    expect(table(moore)).toEqual([
      ['0', 'λ'],
      ['q1', '1'],
      ['', 'ε'],
      ['', '?'],
    ]);
  });

  it.each(graphs.map((doc) => [doc.name, doc] as const))('names every move of %s', (_n, doc) => {
    const ids =
      doc.kind === 'pda' || doc.kind === 'tm'
        ? transitionList(doc).map((m) => m.transitionId)
        : (transitionTable(doc)?.rows ?? []).flatMap((r) =>
            r.cells.flatMap((c) => c.transitionIds),
          );
    expect(new Set(ids)).toEqual(new Set(doc.transitions.map((t) => t.id)));
    expect(rows(doc)[1]).toBe(`Q = {${doc.states.map((s) => s.name).join(', ')}}`);
  });
});
