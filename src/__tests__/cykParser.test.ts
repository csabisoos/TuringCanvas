import { describe, it, expect } from 'vitest';
import { Grammar } from '../core/grammar/Grammar';
import { runCYK } from '../core/grammar/CYKParser';
import { convertToCNF } from '../core/grammar/GrammarTransformations';

describe('CYK Dynamic Programming Parser', () => {
  it('parses valid strings using a CNF grammar for balanced brackets', () => {
    // S -> A B | S S
    // A -> [
    // B -> ]
    const text = `
      S -> A B | S S
      A -> [
      B -> ]
    `;
    const g = Grammar.fromString(text, 'S');
    const cnf = convertToCNF(g.getData());

    const result = runCYK(cnf, '[]');
    expect(result.accepted).toBe(true);
    expect(result.table.length).toBeGreaterThan(0);

    const resultNested = runCYK(cnf, '[][]');
    expect(resultNested.accepted).toBe(true);

    const resultInvalid = runCYK(cnf, '][');
    expect(resultInvalid.accepted).toBe(false);
  });

  it('rejects string with characters not in alphabet or derivation', () => {
    const text = `
      S -> A B
      A -> a
      B -> b
    `;
    const g = Grammar.fromString(text, 'S');
    const result = runCYK(g.getData(), 'ac');
    expect(result.accepted).toBe(false);
  });

  it('handles empty string properly', () => {
    const text = `
      S -> ε
    `;
    const g = Grammar.fromString(text, 'S');
    const result = runCYK(g.getData(), '');
    expect(result.accepted).toBe(true);
  });
});

describe('CYK with terminals of several letters', () => {
  it.each([
    ['E -> E + T | T\nT -> T * F | F\nF -> ( E ) | id', 'id+id*id', true, 5],
    ['E -> E + T | T\nT -> T * F | F\nF -> ( E ) | id', 'id+', false, 2],
    ['S -> A B\nA -> ab\nB -> ba', 'abba', true, null],
    ['S -> a S b | cd', 'acdb', true, 3],
  ])('%s: %s', (text, input, accepted, tokens) => {
    const cnf = convertToCNF(Grammar.fromString(text, 'S').getData());
    const result = runCYK(cnf, input);
    expect(result.accepted).toBe(accepted);
    if (tokens !== null) expect(result.tokens).toHaveLength(tokens);
    expect(result.table).toHaveLength(result.tokens.length);
  });
});
