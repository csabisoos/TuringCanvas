import { describe, it, expect } from 'vitest';
import { Grammar, parseGrammar } from '../core/grammar/Grammar';
import { buildLL1Table, simulateLL1 } from '../core/grammar/LL1Parser';
import {
  buildLR0ItemSets,
  buildSLR1Table,
  simulateSLR1,
  type SLR1SimulationResult,
} from '../core/grammar/LRParser';
import { derives, randomGrammar, rng, wordsUpTo } from './helpers/random';

describe('SLR(1) / LR(0) Parsing Suite', () => {
  it('computes LR(0) canonical collection and item sets DFA', () => {
    // S -> a S b | c
    const text = `
      S -> a S b | c
    `;
    const g = Grammar.fromString(text, 'S');
    const { states, transitions } = buildLR0ItemSets(g.getData());

    expect(states.length).toBeGreaterThan(1);
    expect(transitions.length).toBeGreaterThan(0);
    // Initial state 0 should contain S' -> . S
    expect(states[0]?.items.some((it) => it.lhs === "S'" && it.dot === 0)).toBe(true);
  });

  it('builds SLR(1) ACTION and GOTO tables without conflicts for simple grammar', () => {
    const text = `
      S -> a S b | c
    `;
    const g = Grammar.fromString(text, 'S');
    const slr = buildSLR1Table(g.getData());

    expect(slr.hasConflicts).toBe(false);
    expect(slr.states.length).toBeGreaterThan(0);
  });

  it('simulates shift-reduce parsing and accepts valid string', () => {
    const text = `
      S -> a S b | c
    `;
    const g = Grammar.fromString(text, 'S');
    const slr = buildSLR1Table(g.getData());
    const sim = simulateSLR1(slr, g.getData(), 'acb');

    expect(sim.accepted).toBe(true);
    expect(sim.steps.length).toBeGreaterThan(0);
    expect(sim.parseTreeRoot).toBeDefined();
    expect(sim.parseTreeRoot?.label).toBe('S');
  });

  it('rejects invalid syntax with shift-reduce error', () => {
    const text = `
      S -> a S b | c
    `;
    const g = Grammar.fromString(text, 'S');
    const slr = buildSLR1Table(g.getData());
    const sim = simulateSLR1(slr, g.getData(), 'abb');

    expect(sim.accepted).toBe(false);
  });
});

describe('SLR(1) outcomes', () => {
  const run = (text: string, input: string): SLR1SimulationResult => {
    const data = Grammar.fromString(text).getData();
    return simulateSLR1(buildSLR1Table(data), data, input);
  };

  it('ends with a conflict instead of guessing', () => {
    const result = run('S -> S S | a', 'aaa');
    expect(result).toMatchObject({ outcome: 'conflict', accepted: false });
    expect(result.error).toMatch(
      /^The table has 2 entries for state \d+ and a, so SLR\(1\) cannot decide\.$/,
    );
  });

  it('reads long words', () => {
    expect(run('S -> S a | b', `b${'a'.repeat(299)}`).outcome).toBe('accepted');
  });

  it('finds the longest terminals in input without spaces', () => {
    expect(run('E -> E + T | T\nT -> id | ( E )', '(id+id)+id').outcome).toBe('accepted');
  });
});

describe('LL(1), SLR(1) and the definition agree', () => {
  it('on 300 random grammars, wherever the table has no conflict', () => {
    const words = wordsUpTo(['a', 'b'], 4);
    const wrong: string[] = [];
    let ll = 0;
    let slr = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const text = randomGrammar(rng(seed));
      const data = parseGrammar(text).grammar.getData();
      const ll1Table = buildLL1Table(data);
      const slrTable = buildSLR1Table(data);
      if (!ll1Table.hasConflicts) ll++;
      if (!slrTable.hasConflicts) slr++;
      for (const word of words) {
        const expected = derives(text, word) ? 'accepted' : 'rejected';
        if (!ll1Table.hasConflicts && simulateLL1(ll1Table.table, data, word).outcome !== expected)
          wrong.push(`LL ${String(seed)} "${word}"`);
        if (!slrTable.hasConflicts && simulateSLR1(slrTable, data, word).outcome !== expected)
          wrong.push(`SLR ${String(seed)} "${word}"`);
      }
    }
    expect(wrong).toEqual([]);
    expect(ll).toBeGreaterThanOrEqual(20);
    expect(slr).toBeGreaterThanOrEqual(20);
  });
});

it('$ can be a letter of the grammar', () => {
  const g = parseGrammar('S -> E $\nE -> a').grammar.getData();
  for (const [word, outcome] of [
    ['a', 'rejected'],
    ['a$', 'accepted'],
    ['a$$', 'rejected'],
  ]) {
    expect(simulateSLR1(buildSLR1Table(g), g, word).outcome).toBe(outcome);
    expect(simulateLL1(buildLL1Table(g).table, g, word).outcome).toBe(outcome);
  }
});
