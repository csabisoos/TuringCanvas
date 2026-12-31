import { describe, expect, it } from 'vitest';
import { randomLabel, rng } from '../../../__tests__/helpers/random';
import type { AnyLabel, GraphKind } from '../../../types/document';
import { formatLabel, formatLabels, labelHint, parseLabels, sameLabel } from '../labels';

const SEPARATORS = 'The characters , ; / and | separate parts and cannot be symbols.';
const TWO_TAPES =
  'This machine has 2 tapes. Write 2 reads; then 2 writes and 2 moves, for example a, □; a, a, R, R.';

const accepted: [GraphKind, string, AnyLabel[], number?][] = [
  ['fa', '0, 1', [{ read: '0' }, { read: '1' }]],
  ['fa', '0\n1,', [{ read: '0' }, { read: '1' }]],
  ['fa', '', [{ read: '' }]],
  ['fa', 'ε, a', [{ read: '' }, { read: 'a' }]],
  ['fa', 'λ', [{ read: '' }]],
  ['fa', 'ε, λ, a, a', [{ read: '' }, { read: 'a' }]],
  ['fa', 'ab', [{ read: 'ab' }]],
  ['moore', 'a, b', [{ read: 'a' }, { read: 'b' }]],
  ['pda', 'a, Z; aZ', [{ read: 'a', pop: ['Z'], push: ['a', 'Z'] }]],
  ['pda', ', ; ', [{ read: '', pop: [], push: [] }]],
  ['pda', 'ε, λ; ε', [{ read: '', pop: [], push: [] }]],
  ['pda', 'a, <T_a><C_1>; x', [{ read: 'a', pop: ['T_a', 'C_1'], push: ['x'] }]],
  ['pda', '<, >; <>', [{ read: '<', pop: ['>'], push: ['<', '>'] }]],
  [
    'pda',
    'a, Z; Z | b, a; \n\n b,a;ε',
    [
      { read: 'a', pop: ['Z'], push: ['Z'] },
      { read: 'b', pop: ['a'], push: [] },
    ],
  ],
  ['tm', '0; 1, R', [{ read: ['0'], write: ['1'], move: ['R'] }]],
  ['tm', '; , <', [{ read: ['□'], write: ['□'], move: ['L'] }]],
  [
    'tm',
    '□; x, >\na; a, s',
    [
      { read: ['□'], write: ['x'], move: ['R'] },
      { read: ['a'], write: ['a'], move: ['S'] },
    ],
  ],
  ['tm', 'a, ; a, a, R, R', [{ read: ['a', '□'], write: ['a', 'a'], move: ['R', 'R'] }], 2],
  [
    'mealy',
    '0/1, 1/ab',
    [
      { read: '0', write: '1' },
      { read: '1', write: 'ab' },
    ],
  ],
  [
    'mealy',
    'a/ε\nb/',
    [
      { read: 'a', write: '' },
      { read: 'b', write: '' },
    ],
  ],
];

const refused: [GraphKind, string, string, number?][] = [
  ['pda', 'a, Z', 'Add the push part after a semicolon, for example a, Z; aZ.'],
  ['pda', 'a; aZ', 'Write what to read and what to pop, for example a, Z; aZ.'],
  ['pda', 'a, Z; a | a, Z', 'Add the push part after a semicolon, for example a, Z; aZ.'],
  ['tm', '0; 1', 'Add the move after a comma: L, R or S, for example 0; 1, R.'],
  ['tm', '0; 1, X', 'The move must be L, R or S.'],
  ['tm', 'a; a, R', TWO_TAPES, 2],
  ['tm', 'a, b; a, R', TWO_TAPES, 2],
  ['tm', 'a, b; a, b, R, X', 'The move must be L, R or S.', 2],
  ['tm', 'ab; 1, R', 'A tape cell holds one symbol, but "ab" has 2.'],
  ['tm', '0; xyz, R', 'A tape cell holds one symbol, but "xyz" has 3.'],
  ['mealy', '0', 'Add the output after a slash, for example 0/1.'],
  ['moore', '', 'Enter the input letter this transition reads.'],
  ['moore', 'ε', 'Enter the input letter this transition reads.'],
  ['mealy', '/1', 'Enter the input letter this transition reads.'],
  ['mealy', '', 'Enter the input letter this transition reads.'],
  ['mealy', 'ab/1', 'A transition reads one letter, but "ab" has 2.'],
  ['moore', 'ab', 'A transition reads one letter, but "ab" has 2.'],
  ['fa', '0 1', 'Separate symbols with commas, for example 0, 1.'],
  ['fa', 'a|b', SEPARATORS],
  ['fa', 'a;b', SEPARATORS],
  ['moore', 'a/b', SEPARATORS],
  ['mealy', 'a/b/c', SEPARATORS],
  ['pda', 'a, /; Z', SEPARATORS],
  ['pda', 'a, Z; a, Z', SEPARATORS],
  ['tm', '/; 1, R', SEPARATORS],
];

describe('label text', () => {
  it.each(accepted)('%s: reads %j', (kind, text, labels, tapes) => {
    expect(parseLabels(kind, text, tapes)).toEqual({ ok: true, labels });
  });

  it.each(refused)('%s: refuses %j', (kind, text, error, tapes) => {
    expect(parseLabels(kind, text, tapes)).toEqual({ ok: false, error });
  });

  it.each([
    ['fa', ','],
    ['fa', ' ,, '],
    ['moore', ','],
    ['mealy', ','],
    ['pda', '|'],
    ['tm', '|'],
  ] as const)('does not take separators alone for ε: %s %s', (kind, text) => {
    expect(parseLabels(kind, text)).toEqual({
      ok: false,
      error: 'The characters , ; / and | separate parts and cannot be symbols.',
    });
  });

  it('writes ε and blanks out', () => {
    expect(formatLabel('fa', { read: '' })).toBe('ε');
    expect(formatLabel('pda', { read: 'a', pop: ['Z'], push: ['a', 'Z'] })).toBe('a, Z; aZ');
    expect(formatLabel('pda', { read: '', pop: [], push: ['T_a', 'b'] })).toBe('ε, ε; <T_a>b');
    expect(formatLabel('tm', { read: ['□'], write: ['1'], move: ['L'] })).toBe('□; 1, L');
    expect(formatLabel('mealy', { read: 'a', write: '' })).toBe('a/ε');
    expect(formatLabels('fa', [{ read: '0' }, { read: '1' }])).toBe('0, 1');
  });

  it('reads back stack symbols that look like brackets', () => {
    const labels = [{ read: 'a', pop: ['<', 'a', '>'], push: ['<', '>', '>'] }];
    expect(parseLabels('pda', formatLabels('pda', labels))).toEqual({ ok: true, labels });
  });

  it.each(['fa', 'pda', 'tm', 'mealy', 'moore'] as const)('%s: text and labels agree', (kind) => {
    for (let seed = 1; seed <= 200; seed++) {
      const random = rng(seed);
      const tapes = 1 + (seed % 5);
      const labels = Array.from({ length: 1 + (seed % 3) }, () => randomLabel(random, kind, tapes));
      const distinct = labels.filter((l, i) => !labels.slice(0, i).some((m) => sameLabel(l, m)));
      expect(parseLabels(kind, formatLabels(kind, labels), tapes)).toEqual({
        ok: true,
        labels: distinct,
      });
    }
  });

  it('has a hint for every kind', () => {
    expect(labelHint('fa')).toBe('Separate symbols with commas. Leave empty for ε.');
    expect(labelHint('pda')).toBe(
      'Read, pop; push. Leave a part empty for ε. The first pushed letter is on top.',
    );
    expect(labelHint('tm')).toBe('Read; write, move. Leave a symbol empty for a blank (□).');
    expect(labelHint('mealy')).toBe('Input/output. Separate several with commas.');
    expect(labelHint('moore')).toBe('Separate letters with commas.');
    expect(labelHint('tm', 2)).toBe(
      '2 reads; 2 writes, 2 moves, for example a, □; a, a, R, R. Leave a symbol empty for a blank (□).',
    );
  });
});
