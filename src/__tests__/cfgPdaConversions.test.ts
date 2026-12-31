import { describe, it, expect } from 'vitest';
import { cfgToTopDownPDA } from '../core/conversions/cfgToPda';
import { pdaToCFG } from '../core/conversions/pdaToCfg';
import type { GrammarData } from '../types/grammar';
import { fromPda, toPda } from '../core/model/adapters';
import { createSimulation, runToEnd } from '../core/sim/engine';
import type { PdaDocument } from '../types/document';
import { machine } from './helpers/machine';
import { runCYK } from '../core/grammar/CYKParser';
import { Grammar, parseGrammar } from '../core/grammar/Grammar';
import { convertToCNF } from '../core/grammar/GrammarTransformations';
import type { AcceptanceCriteria, PDAData } from '../types/pda';
import { wordsUpTo } from './helpers/random';

describe('CFG to PDA Top-Down (LL Parser) Conversion', () => {
  it('converts S -> a S b | ε into an equivalent Top-Down PDA', () => {
    const grammar: GrammarData = {
      variables: new Set(['S']),
      terminals: new Set(['a', 'b']),
      startVariable: 'S',
      productions: [
        { id: 'p1', lhs: 'S', rhs: ['a', 'S', 'b'] },
        { id: 'p2', lhs: 'S', rhs: ['ε'] },
      ],
    };

    const pda = cfgToTopDownPDA(grammar);

    expect(pda.data.states.size).toBe(3); // q0 (start), q1 (loop), q2 (accept)
    expect(pda.data.inputAlphabet.has('a')).toBe(true);
    expect(pda.data.inputAlphabet.has('b')).toBe(true);
    expect(pda.data.stackAlphabet.has('S')).toBe(true);

    // Verify simulation of converted PDA
    expect(accepts(pda.data, '')).toBe(true);
    expect(accepts(pda.data, 'ab')).toBe(true);
    expect(accepts(pda.data, 'aabb')).toBe(true);
    expect(accepts(pda.data, 'aab')).toBe(false);
  });
});

/** A PDA from labels "input, pop; push". The first state is initial, `accepting` lists the others. */
function pdaOf(
  moves: [from: string, to: string, label: string][],
  accepting: string[],
  criteria: AcceptanceCriteria = 'finalState',
): PDAData {
  const names = [...new Set(moves.flatMap(([from, to]) => [from, to]))];
  const short = new Map(names.map((name, i) => [name, `s${i.toString()}`]));
  const at = (name: string): string => short.get(name) ?? '';
  const doc = machine(
    'pda',
    names
      .map((name, i) => `${i === 0 ? '>' : ''}${accepting.includes(name) ? '*' : ''}${at(name)}`)
      .join(' '),
    moves.map(([from, to, label]) => `${at(from)} ${at(to)} ${label}`),
  ) as PdaDocument;
  return toPda({
    ...doc,
    acceptance: criteria,
    states: doc.states.map((s, i) => ({ ...s, name: names[i] })),
  });
}

const accepts = (pda: PDAData, word: string): boolean =>
  runToEnd(createSimulation(fromPda(pda, 'converted'), word)).outcome === 'accepted';

/** Words over {a, b} up to length 6 that the grammar derives, by CYK on its normal form. */
function words(grammar: GrammarData): string[] {
  const cnf = convertToCNF(grammar);
  return WORDS.filter((word) => runCYK(cnf, word).accepted);
}
const WORDS = wordsUpTo(['a', 'b'], 6);
const matching = (test: (as: number, bs: number) => boolean): string[] =>
  WORDS.filter((word) => {
    const match = /^(a*)(b*)$/.exec(word);
    return match !== null && test(match[1].length, match[2].length);
  });

describe('PDA to CFG Conversion', () => {
  it('converts a simple PDA into a CFG using the triples construction', () => {
    const pda = pdaOf(
      [
        ['q0', 'q0', 'a, Z; AZ'],
        ['q0', 'q0', 'a, A; AA'],
        ['q0', 'q1', 'b, A; ε'],
        ['q1', 'q1', 'b, A; ε'],
        ['q1', 'q2', 'ε, Z; Z'],
      ],
      ['q2'],
    );
    expect(words(pdaToCFG(pda))).toEqual(matching((a, b) => a === b && a > 0));
  });

  it('gives back the language of a grammar that went through a PDA', () => {
    const { grammar } = parseGrammar('S -> a S b | a b');
    expect(words(pdaToCFG(cfgToTopDownPDA(grammar.getData()).data))).toEqual(
      matching((a, b) => a === b && a > 0),
    );
  });

  it('handles a push of four symbols', () => {
    const pda = pdaOf(
      [
        ['q0', 'q1', 'a, Z; BBBBZ'],
        ['q1', 'q1', 'b, B; ε'],
        ['q1', 'q2', 'ε, Z; Z'],
      ],
      ['q2'],
    );
    expect(words(pdaToCFG(pda))).toEqual(['abbbb']);
  });

  describe('keeps the language for each way to accept', () => {
    // Pushes A without looking at the stack. A single b first empties the stack in q1.
    const moves: [string, string, string][] = [
      ['q0', 'q0', 'a, ε; A'],
      ['q0', 'q1', 'b, A; ε'],
      ['q1', 'q1', 'b, A; ε'],
      ['q0', 'q1', 'b, Z; λ'],
      ['q1', 'q2', 'λ, Z; λ'],
    ];
    const expected: Record<AcceptanceCriteria, string[]> = {
      finalState: matching((a, b) => (b >= 1 && b <= a) || (a === 0 && b === 1)),
      emptyStack: matching((a, b) => (a === b && a > 0) || (a === 0 && b === 1)),
      both: ['b'],
    };
    for (const criteria of ['finalState', 'emptyStack', 'both'] as const) {
      it(criteria, () => {
        const pda = pdaOf(moves, ['q1'], criteria);
        expect(words(pdaToCFG(pda))).toEqual(expected[criteria]);
      });
    }
  });

  it('names the variables after the states, not their ids', () => {
    const { variables } = pdaToCFG(pdaOf([['q 0', 'q1', 'a, Z; ε']], ['q1']));
    const names = [...variables].join(' ');
    expect(names).toContain('[q_0,Z,q1]');
    expect(names).not.toContain('s0');
    expect(
      parseGrammar(new Grammar(pdaToCFG(pdaOf([['q 0', 'q1', 'a, Z; ε']], ['q1']))).toString())
        .errors,
    ).toEqual([]);
  });

  it('gives a grammar without words when nothing is accepted', () => {
    expect(words(pdaToCFG(pdaOf([['q0', 'q1', 'a, Z; Z']], [])))).toEqual([]);
  });
});

describe('λ and ε', () => {
  it('both mean empty in every field of a pushdown label', () => {
    const { transitions, stackAlphabet, inputAlphabet } = pdaOf([['q0', 'q1', 'λ, λ; λ']], []);
    expect(transitions[0]).toMatchObject({ inputSymbol: '', popSymbol: '', pushSymbols: [] });
    expect([...stackAlphabet, ...inputAlphabet]).not.toContain('λ');
  });
});

it('CFG to PDA keeps a grammar variable called Z apart from the bottom of the stack', () => {
  const pda = cfgToTopDownPDA(parseGrammar('S -> a Z\nZ -> b').grammar.getData());
  expect(accepts(pda.data, 'ab')).toBe(true);
  expect(accepts(pda.data, 'a')).toBe(false);
});
