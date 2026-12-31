import { describe, expect, it } from 'vitest';
import type { GraphDocument, TmDocument } from '../../../types/document';
import { createSimulation, runBatch, runToEnd } from '../engine';
import type { TapeView } from '../types';
import { jflap } from './jflap';
import { machine } from '../../../__tests__/helpers/machine';

const run = (doc: GraphDocument, input: string): Omit<ReturnType<typeof runToEnd>, 'path'> => {
  const { outcome, reason, steps, tapes } = runToEnd(createSimulation(doc, input));
  return { outcome, reason, steps, tapes };
};
const accepted = (doc: GraphDocument, words: string[]): boolean[] =>
  runBatch(doc, words).map((r) => r.outcome === 'accepted');
const text = ({ cells }: TapeView): string => cells.map((c) => c.symbol).join('');

const increment = machine('tm', '>q0 q1 *halt', [
  'q0 q0 0; 0, R|1; 1, R',
  'q0 q1 □; □, L',
  'q1 q1 1; 0, L',
  'q1 halt 0; 1, S|□; 1, S',
]);
const anbncn = machine('tm', '>q0 q1 q2 q3 q4 *qAccept', [
  'q0 q1 a; X, R',
  'q0 q4 Y; Y, R',
  'q1 q1 a; a, R|Y; Y, R',
  'q1 q2 b; Y, R',
  'q2 q2 b; b, R|Z; Z, R',
  'q2 q3 c; Z, L',
  'q3 q3 a; a, L|b; b, L|Y; Y, L|Z; Z, L',
  'q3 q0 X; X, R',
  'q4 q4 Y; Y, R|Z; Z, R',
  'q4 qAccept □; □, R',
]);

describe('Turing machines', () => {
  it('add one to a binary number', () => {
    for (const [input, tape] of [
      ['1011', '1100'],
      ['111', '1000'],
      ['101', '110'],
      ['11', '100'],
    ]) {
      expect(run(increment, input)).toMatchObject({ outcome: 'accepted', tapes: [tape] });
    }
    expect(run(increment, '1').reason).toBe('The machine reached halt, an accepting state.');
  });

  it('recognise aⁿbⁿcⁿ', () => {
    expect(accepted(anbncn, ['abc', 'aabbcc', 'ab', 'aabbc', 'aabcc', ''])).toEqual([
      true,
      true,
      false,
      false,
      false,
      false,
    ]);
    expect(run(anbncn, 'b').reason).toBe('q0 has no transition for reading b.');
    expect(run(anbncn, '').reason).toBe('q0 has no transition for reading □.');
  });

  it('accept as soon as they enter an accepting state', () => {
    const doc = machine('tm', '>q0 *q1', ['q0 q1 a; a, R', 'q1 q1 □; □, R|b; b, R']);
    expect(run(doc, 'ab')).toMatchObject({ outcome: 'accepted', steps: 1 });
  });

  it('try every branch', () => {
    const doc = machine('tm', '>q0 q1 q2 *q3', ['q0 q1 a; a, R', 'q0 q2 a; b, R', 'q2 q3 □; □, S']);
    const sim = createSimulation(doc, 'a');
    expect(sim.next()?.configurations).toHaveLength(2);
    expect(runToEnd(sim)).toMatchObject({ outcome: 'accepted', tapes: ['b'] });
    expect(run(doc, 'aa').reason).toBe('No branch reaches an accepting state.');
  });

  it('are rejected when they repeat themselves', () => {
    const reason = 'The machine repeats the same configurations for ever, so it never accepts.';
    for (const [loop, input] of [
      ['q0 q0 a; a, S', 'a'],
      // On an empty tape every place looks the same.
      ['q0 q0 □; □, R', ''],
    ]) {
      const doc = machine('tm', '>q0 *q1', [loop]);
      expect(run(doc, input)).toMatchObject({ outcome: 'rejected', reason });
    }
    const away = machine('tm', '>q0 *q1', ['q0 q0 a; a, R|□; □, R']);
    expect(run(away, 'a').outcome).toBe('limit');
  });

  it('do not call two branches that meet a repetition', () => {
    const doc = machine('tm', '>q0 q1 q2 q3 *q4', [
      'q0 q1 a; a, S',
      'q0 q2 a; a, S',
      'q1 q3 a; a, S',
      'q2 q1 a; a, S',
    ]);
    expect(run(doc, 'a').reason).toBe('No branch reaches an accepting state.');
  });

  it('stop without a verdict when they write for ever, and go on when asked', () => {
    const doc = machine('tm', '>q0 *q1', ['q0 q0 □; 1, R']);
    const start = performance.now();
    const sim = createSimulation(doc, '');
    expect(runToEnd(sim)).toMatchObject({
      outcome: 'limit',
      steps: 1000,
      reason: 'The machine is still running after 1,000 steps. It may never stop.',
      tapes: ['1'.repeat(1000)],
    });
    expect(performance.now() - start).toBeLessThan(2000);
    sim.extend(10_000);
    expect(runToEnd(sim)).toMatchObject({ outcome: 'limit', steps: 11_000 });
  });

  it('show the tape around the head with indexes from the first letter', () => {
    const sim = createSimulation(increment, '11');
    expect(sim.steps()[0].configurations[0].tapes?.map(text)).toEqual(['□□□11□□□']);
    while (sim.next());
    const [tape] = sim.steps()[sim.steps().length - 1].configurations[0].tapes ?? [];
    expect(text(tape)).toBe('□□□100□□□');
    expect(tape.head).toBe(-1);
    expect(tape.cells[0].index).toBe(-4);

    const walk = machine('tm', '>q0', ['q0 q0 a; a, R']);
    const long = createSimulation(walk, 'a'.repeat(100));
    for (let i = 0; i < 50; i++) long.next();
    const [view] = long.steps()[50].configurations[0].tapes ?? [];
    expect(view.head).toBe(50);
    expect(view.cells).toHaveLength(41);
    expect([view.cells[0].index, view.cells[40].index]).toEqual([30, 70]);
  });

  it('show the head when it is far from what is written', () => {
    const doc = machine('tm', '>q0 q1 q2 q3 q4 q5', [
      'q0 q1 a; a, L',
      'q1 q2 □; □, L',
      'q2 q3 □; □, L',
      'q3 q4 □; □, L',
      'q4 q5 □; □, L',
    ]);
    const { path } = runToEnd(createSimulation(doc, 'a'));
    const [tape] = path[5].tapes ?? [];
    expect(tape.head).toBe(-5);
    expect(tape.cells.some((c) => c.index === -5)).toBe(true);
    expect(text(tape)).toBe('□□□□□a□□□');
  });

  it('decide the words of the OpenDSA files', () => {
    // This file writes the blanks around the input as #, also the one before the first letter,
    // which no input can put there. Read with real blanks it does what its name says.
    const literal = jflap('TManbncn') as TmDocument;
    expect(accepted(literal, ['abc', 'abc#', '#abc#'])).toEqual([false, false, false]);
    const cells = (all: string[]): string[] => all.map((s) => (s === '#' ? '□' : s));
    const blanks: TmDocument = {
      ...literal,
      transitions: literal.transitions.map((t) => ({
        ...t,
        labels: t.labels.map((l) => ({ ...l, read: cells(l.read), write: cells(l.write) })),
      })),
    };
    expect(accepted(blanks, ['abc', 'aabbcc', '', 'ab', 'aabbc', 'abcc'])).toEqual([
      true,
      true,
      false,
      false,
      false,
      false,
    ]);
    expect(accepted(jflap('TMabc'), ['', 'c', 'aabbcc', 'ba', 'aca'])).toEqual([
      true,
      true,
      true,
      false,
      false,
    ]);
    expect(run(jflap('TMPlusone'), 'I##')).toMatchObject({ outcome: 'accepted', tapes: ['II#'] });
    expect(run(jflap('TMPlusone'), 'I').outcome).toBe('rejected');
  });
});

describe('Turing machines with several tapes', () => {
  it('copy the input to the second tape', () => {
    const copy = machine(
      'tm',
      '>q0 *q1',
      ['q0 q0 0, □; 0, 0, R, R|1, □; 1, 1, R, R', 'q0 q1 □, □; □, □, S, S'],
      2,
    );
    const { outcome, path, tapes } = runToEnd(createSimulation(copy, '011'));
    expect(outcome).toBe('accepted');
    expect(tapes).toEqual(['011', '011']);
    expect(path[path.length - 1].tapes?.map(text)).toEqual(['□□□011□□□', '□□□011□□□']);
    expect(run(copy, '2').reason).toBe('q0 has no transition for reading 2, □.');
  });

  it('recognise palindromes', () => {
    const doc = machine(
      'tm',
      '>copy rewind compare *yes',
      [
        'copy copy 0, □; 0, 0, R, R|1, □; 1, 1, R, R',
        'copy rewind □, □; □, □, L, L',
        'rewind rewind 0, 0; 0, 0, L, S|0, 1; 0, 1, L, S|1, 0; 1, 0, L, S|1, 1; 1, 1, L, S',
        'rewind compare □, 0; □, 0, R, S|□, 1; □, 1, R, S',
        'rewind yes □, □; □, □, S, S',
        'compare compare 0, 0; 0, 0, R, L|1, 1; 1, 1, R, L',
        'compare yes □, □; □, □, S, S',
      ],
      2,
    );
    const words = ['1001', '101', '1', '', '10', '1000'];
    expect(accepted(doc, words)).toEqual([true, true, true, true, false, false]);
  });
});

describe('the result of a machine with two tapes', () => {
  it('is what every tape holds', () => {
    const doc = machine('tm', '>q0 *q1', ['q0 q0 a, □; a, a, R, R', 'q0 q1 □, □; □, □, S, S'], 2);
    expect(runToEnd(createSimulation(doc, 'aa'))).toMatchObject({ tapes: ['aa', 'aa'] });
  });
});
