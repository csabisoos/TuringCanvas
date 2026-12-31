import { describe, expect, it } from 'vitest';
import { parseTestList } from '../testList';

describe('parseTestList', () => {
  it('reads one input per line, with an optional expectation', () => {
    expect(parseTestList('110\taccept\n101  reject\n1001')).toEqual([
      { input: '110', expected: 'accept' },
      { input: '101', expected: 'reject' },
      { input: '1001', expected: null },
    ]);
  });
  it('takes an empty line in the middle and ε as the empty word', () => {
    expect(parseTestList('a\r\n\r\nb\nε\taccept\n\n\n')).toEqual([
      { input: 'a', expected: null },
      { input: '', expected: null },
      { input: 'b', expected: null },
      { input: '', expected: 'accept' },
    ]);
  });
  it('keeps an input that is itself the word accept', () => {
    expect(parseTestList('accept')).toEqual([{ input: 'accept', expected: null }]);
  });
  it('reads the empty word before an expectation', () => {
    expect(parseTestList('\treject')).toEqual([{ input: '', expected: 'reject' }]);
  });
  it('is empty for nothing', () => {
    expect(parseTestList(' \n\n')).toEqual([]);
  });
});
