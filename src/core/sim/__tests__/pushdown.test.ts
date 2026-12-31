import { describe, expect, it } from 'vitest';
import { derives, randomGrammar, rng, wordsUpTo } from '../../../__tests__/helpers/random';
import type { PdaDocument } from '../../../types/document';
import { cfgToTopDownPDA } from '../../conversions/cfgToPda';
import { parseGrammar } from '../../grammar/Grammar';
import { fromPda, toPda } from '../../model/adapters';
import { createSimulation, runBatch, runToEnd } from '../engine';
import { jflap } from './jflap';
import { machine } from '../../../__tests__/helpers/machine';

const outcomes = (doc: PdaDocument, words: string[]): string[] =>
  runBatch(doc, words).map((r) => r.outcome);
const pda = (
  states: string,
  transitions: string[],
  acceptance: PdaDocument['acceptance'] = 'finalState',
): PdaDocument => ({ ...(machine('pda', states, transitions) as PdaDocument), acceptance });

const anbn = pda('>q0 q1 *q2', [
  'q0 q0 a, Z; aZ|a, a; aa',
  'q0 q1 b, a; ε',
  'q1 q1 b, a; ε',
  'q1 q2 ε, Z; Z',
]);

describe('pushdown automata', () => {
  it('are rejected when they are stuck in an accepting state', () => {
    const doc = pda('>q0 *q1', ['q0 q1 a, Z; Z']);
    expect(runToEnd(createSimulation(doc, 'aab'))).toMatchObject({
      outcome: 'rejected',
      reason: 'No branch can continue. 2 letters are still unread.',
    });
    expect(runToEnd(createSimulation(doc, 'ab')).reason).toBe(
      'No branch can continue. 1 letter is still unread.',
    );
    expect(runToEnd(createSimulation(doc, 'a')).reason).toBe(
      'The input is read, q1 is an accepting state.',
    );
    expect(runToEnd(createSimulation(doc, '')).reason).toBe(
      'The input is read, but no branch ends in an accepting state.',
    );
  });

  it('read long inputs quickly', () => {
    const start = performance.now();
    expect(outcomes(anbn, ['a'.repeat(100) + 'b'.repeat(100)])).toEqual(['accepted']);
    expect(performance.now() - start).toBeLessThan(1000);
    const loop = pda('>*q0', ['q0 q0 a, ε; a']);
    expect(outcomes(loop, ['a'.repeat(101), 'a'.repeat(1000)])).toEqual(['accepted', 'accepted']);
  });

  it('follow a long chain of ε-moves to its end', () => {
    const names = Array.from({ length: 131 }, (_, i) => `q${i.toString()}`);
    const states = names.map((n, i) => (i === 0 ? `>${n}` : i === 130 ? `*${n}` : n)).join(' ');
    const doc = pda(
      states,
      names.slice(1).map((n, i) => `${names[i]} ${n} ε, ε; ε`),
    );
    expect(outcomes(doc, ['', 'a'])).toEqual(['accepted', 'rejected']);
  });

  it('show the stack with its top first', () => {
    const sim = createSimulation(anbn, 'aab');
    const stacks = [sim.steps()[0], sim.next(), sim.next(), sim.next()];
    expect(stacks.map((step) => step?.configurations[0].stack)).toEqual([
      ['Z'],
      ['a', 'Z'],
      ['a', 'a', 'Z'],
      ['a', 'Z'],
    ]);
  });

  it('pop and push symbols of several letters and several symbols at once', () => {
    const doc = pda('>q0 q1 *q2', ['q0 q1 a, Z; <T_a>bZ', 'q1 q2 ab, <T_a>b; ε']);
    const sim = createSimulation(doc, 'aab');
    expect(sim.next()?.configurations[0].stack).toEqual(['T_a', 'b', 'Z']);
    expect(sim.next()).toMatchObject({ outcome: 'accepted' });
    expect(sim.steps()[2].configurations[0].stack).toEqual(['Z']);
  });

  it.each(['q0 q0 ε, ε; a', 'q0 q0 ε, ε; a|ε, ε; b'])(
    'stop without a verdict if ε-moves push for ever: %s',
    (loop) => {
      const start = performance.now();
      const result = runToEnd(createSimulation(pda('>q0', [loop]), 'a'));
      expect(result.outcome).toBe('limit');
      expect(result.reason).toMatch(/^The machine is still running after .* It may never stop\.$/);
      expect(performance.now() - start).toBeLessThan(2000);
    },
  );

  it('accept in the way the document says', () => {
    // q1 accepts with a rest on the stack, q2 empties it, q3 does both.
    const moves = ['q0 q1 a, Z; Z', 'q0 q2 b, Z; ε', 'q0 q3 c, Z; ε'];
    const words = ['a', 'b', 'c'];
    expect(outcomes(pda('>q0 *q1 q2 *q3', moves), words)).toEqual([
      'accepted',
      'rejected',
      'accepted',
    ]);
    const empty = pda('>q0 *q1 q2 *q3', moves, 'emptyStack');
    expect(runBatch(empty, words).map((r) => r.reason)).toEqual([
      'The input is read, but no branch ends with an empty stack.',
      'The input is read and the stack is empty.',
      'The input is read and the stack is empty.',
    ]);
    const both = pda('>q0 *q1 q2 *q3', moves, 'both');
    expect(runBatch(both, words).map((r) => r.reason)).toEqual([
      'The input is read, but no branch ends in an accepting state with an empty stack.',
      'The input is read, but no branch ends in an accepting state with an empty stack.',
      'The input is read, q3 is an accepting state and the stack is empty.',
    ]);
  });

  it('decide the words of the OpenDSA files', () => {
    const palindromes = jflap('WwrPDA') as PdaDocument;
    // Its q2 has no loop, so unlike its name says it only accepts aa and bb.
    const decided = outcomes(palindromes, ['aa', 'bb', 'abba', '', 'ab', 'aba']);
    expect(decided.map((o) => o === 'accepted')).toEqual([true, true, false, false, false, false]);
    const doc = jflap('EmptyStack') as PdaDocument;
    expect(outcomes({ ...doc, acceptance: 'emptyStack' }, ['abcc', 'aabccc', 'abc'])).toEqual([
      'accepted',
      'accepted',
      'rejected',
    ]);
    expect(outcomes({ ...doc, acceptance: 'finalState' }, ['abcc'])).toEqual(['rejected']);
  });

  it.each([1, 21, 41, 61])('agree with grammars turned into automata, from seed %i', (first) => {
    const words = wordsUpTo(['a', 'b'], 4);
    let decided = 0;
    for (let seed = first; seed < first + 20; seed++) {
      const text = randomGrammar(rng(seed));
      const doc = fromPda(cfgToTopDownPDA(parseGrammar(text).grammar.getData()).data, 'grammar');
      const results = words.map((word) =>
        runToEnd(createSimulation(doc, word, { maxSteps: 60, maxConfigurations: 1500 })),
      );
      if (results.every((r) => r.outcome !== 'limit')) decided++;
      for (const [i, word] of words.entries()) {
        const { outcome } = results[i];
        if (outcome !== 'limit' && (outcome === 'accepted') !== derives(text, word)) {
          throw new Error(`seed ${seed.toString()}, "${word}": ${outcome}\n${text}`);
        }
      }
    }
    expect(decided).toBeGreaterThanOrEqual(10);
  });
});

describe('fromPda and toPda', () => {
  it('keep every move', () => {
    const back = fromPda(toPda(anbn), 'copy');
    expect(back.states.map((s) => [s.name, s.initial, s.accepting])).toEqual(
      anbn.states.map((s) => [s.name, s.initial, s.accepting]),
    );
    expect(back.transitions.map((t) => t.labels)).toEqual(anbn.transitions.map((t) => t.labels));
    expect(back.acceptance).toBe('finalState');
  });

  it('call the first stack symbol Z, whatever its name was', () => {
    const data = toPda(anbn);
    const other = (s: string): string => (s === 'Z' ? 'X' : s === 'a' ? 'Z' : s);
    const renamed = fromPda(
      {
        ...data,
        initialStackSymbol: 'X',
        stackAlphabet: new Set(['X', 'Z']),
        transitions: data.transitions.map((t) => ({
          ...t,
          popSymbol: other(t.popSymbol),
          pushSymbols: t.pushSymbols.map(other),
        })),
      },
      'renamed',
    );
    expect(outcomes(renamed, ['ab', 'aabb', 'a', 'ba'])).toEqual([
      'accepted',
      'accepted',
      'rejected',
      'rejected',
    ]);
  });

  it.each(['finalState', 'emptyStack', 'both'] as const)(
    'split a pop of several symbols without changing the language: %s',
    (acceptance) => {
      const doc = pda(
        '>q0 q1 *q2',
        ['q0 q0 a, ε; b', 'q0 q1 ε, bb; ε', 'q1 q2 b, bZ; ε', 'q1 q1 ε, ZZ; ε', 'q0 q2 b, Z; Z'],
        acceptance,
      );
      const data = toPda(doc);
      expect(data.transitions.every((t) => Array.from(t.popSymbol).length <= 1)).toBe(true);
      const words = wordsUpTo(['a', 'b'], 5);
      expect(outcomes(fromPda(data, 'split'), words)).toEqual(outcomes(doc, words));
    },
  );
});
