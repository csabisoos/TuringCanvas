import { describe, expect, it } from 'vitest';
import { derives, randomGrammar, rng, wordsUpTo } from '../../../__tests__/helpers/random';
import type { GrammarData } from '../../../types/grammar';
import { parseGrammar } from '../Grammar';
import type { ParseTreeNode } from '../LRParser';
import { parseWith, type Method } from '../parseSteps';

const read = (text: string): GrammarData => parseGrammar(text).grammar.getData();
const LL = read('E -> TD\nD -> +TD | ε\nT -> FU\nU -> *FU | ε\nF -> (E) | i');
const SLR = read('E -> E + T | T\nT -> T * F | F\nF -> ( E ) | i');
const METHODS: Method[] = ['ll1', 'slr1', 'cyk'];

const leaves = (nodes: ParseTreeNode[]): string =>
  nodes
    .map((n) => (n.children.length === 0 ? (n.label === 'ε' ? '' : n.label) : leaves(n.children)))
    .join('');

describe('LL(1)', () => {
  it('shows each configuration with the move that follows', () => {
    const { outcome, steps, table } = parseWith(LL, 'll1', 'i+i*i');
    expect(outcome).toBe('accepted');
    expect(steps.slice(0, 6).map((s) => `${s.stack} ${s.unread}`)).toEqual([
      'E$ i+i*i$',
      'TD$ i+i*i$',
      'FUD$ i+i*i$',
      'iUD$ i+i*i$',
      'UD$ +i*i$',
      'D$ +i*i$',
    ]);
    expect(steps[5]).toMatchObject({
      action: 'D sees +, so it becomes +TD.',
      tableCell: ['D', '+'],
    });
    expect(steps[3]).toMatchObject({ action: 'i is on top and is read.', tableCell: null });
    expect(leaves(steps[5].tree())).toBe('iD');
    expect(steps[5].current).toBe(steps[5].tree()[0].children[1].id);
    expect(leaves(steps[steps.length - 1].tree())).toBe('i+i*i');
    expect(table.columns).toEqual(['+', '*', '(', ')', 'i', '$']);
    expect(table.rows[1]).toEqual({
      name: 'D',
      cells: ['+TD', '', '', 'ε', '', 'ε'],
      conflicts: [],
    });
  });

  it('says what it expected', () => {
    expect(parseWith(LL, 'll1', 'i+')).toMatchObject({
      outcome: 'rejected',
      reason: 'The input ends, but ( or i was expected.',
    });
    expect(parseWith(LL, 'll1', '(i').reason).toBe('The input ends, but ) was expected.');
    expect(parseWith(LL, 'll1', 'ii').reason).toBe(
      'i comes next, but +, *, ) or the end was expected.',
    );
    expect(parseWith(LL, 'll1', 'x').reason).toBe('x comes next, but ( or i was expected.');
  });

  it('reports conflicts and endless expansion as what they are', () => {
    const conflict = parseWith(SLR, 'll1', 'i');
    expect(conflict).toMatchObject({
      outcome: 'conflict',
      reason: 'The table has 2 entries for E and i, so LL(1) cannot decide.',
    });
    expect(conflict.table.rows[0].conflicts).toEqual([2, 4]);
    const endless = parseWith(read('S -> S a'), 'll1', 'a');
    expect(['limit', 'rejected']).toContain(endless.outcome);
    expect(parseWith(read('S -> A S | b\nA -> ε | a'), 'll1', 'b').outcome).toBe('conflict');
  });
});

describe('SLR(1)', () => {
  it('shifts, reduces and builds the tree from below', () => {
    const { outcome, steps, table, details } = parseWith(SLR, 'slr1', 'i+i*i');
    expect(outcome).toBe('accepted');
    expect(steps[0]).toMatchObject({ stack: '0', unread: 'i+i*i$' });
    expect(steps[0].action).toMatch(/^State 0 sees i: it is read, and state \d+ is next\.$/);
    expect(steps[1].action).toMatch(/^State \d+ sees \+: i becomes F, and state \d+ is next\.$/);
    expect(leaves(steps[steps.length - 1].tree())).toBe('i+i*i');
    expect(steps[steps.length - 1].tree()).toHaveLength(1);
    expect(table.rows[0].cells).toContain(`s${/state (\d+)/.exec(steps[0].action)?.[1] ?? ''}`);
    expect(details.map((d) => d.title)).toEqual(['Rules', 'Item sets']);
    expect(details[1].lines[0]).toContain("E' → •E");
  });

  it('says what it expected', () => {
    expect(parseWith(SLR, 'slr1', 'i+')).toMatchObject({
      outcome: 'rejected',
      reason: 'The input ends, but ( or i was expected.',
    });
    expect(parseWith(read('S -> A | B\nA -> a\nB -> a'), 'slr1', 'a').outcome).toBe('conflict');
  });
});

describe('CYK', () => {
  it('fills the table one length at a time', () => {
    const { outcome, steps, table } = parseWith(read('S -> aSb | ab'), 'cyk', 'aabb');
    expect(outcome).toBe('accepted');
    expect(steps).toHaveLength(4);
    expect(steps[1].action).toContain('2 symbols');
    expect(table.columns).toEqual(['a', 'a', 'b', 'b']);
    expect(table.rows.map((r) => r.cells.length)).toEqual([4, 4, 4, 4]);
    expect(table.rows[3].cells.slice(1)).toEqual(['', '', '']);
    expect(steps.map((s) => s.tree().length)).toEqual([0, 0, 0, 1]);
    expect(leaves(steps[3].tree())).toBe('aabb');
    expect(steps[3].action).toContain('This tree uses the grammar in Chomsky normal form.');
    expect(steps[3].action).not.toContain('more than one tree');
  });

  it('says when there are more trees', () => {
    const { steps } = parseWith(read('E -> E + E | i'), 'cyk', 'i+i+i');
    expect(steps[steps.length - 1].action).toContain(
      'There is more than one tree. This is the first.',
    );
  });

  it('knows the empty word, and refuses what takes too long', () => {
    expect(parseWith(read('S -> aSb | ε'), 'cyk', '')).toMatchObject({ outcome: 'accepted' });
    expect(parseWith(read('S -> ab'), 'cyk', '')).toMatchObject({ outcome: 'rejected' });
    expect(parseWith(read('S -> aSb | ε'), 'cyk', 'a'.repeat(5000)).outcome).toBe('limit');
  });
});

describe('all methods', () => {
  it('agree on random grammars wherever they decide', () => {
    let decided = 0;
    for (let seed = 1; seed <= 400 && decided < 100; seed++) {
      const text = randomGrammar(rng(seed));
      const g = read(text);
      const words = wordsUpTo(['a', 'b'], 3);
      const free = METHODS.filter((m) =>
        words.every((w) => ['accepted', 'rejected'].includes(parseWith(g, m, w).outcome)),
      );
      if (free.length < 3) continue;
      decided++;
      for (const word of words) {
        const expected = derives(text, word) ? 'accepted' : 'rejected';
        for (const method of METHODS) {
          const { outcome, steps, reason } = parseWith(g, method, word);
          expect(outcome, `${seed.toString()} ${method} ${word}`).toBe(expected);
          expect(reason).toMatch(/\.$/);
          if (outcome === 'accepted') expect(leaves(steps[steps.length - 1].tree())).toBe(word);
        }
      }
    }
    expect(decided).toBeGreaterThan(20);
  });

  it('answer at once for an empty language and for large grammars', () => {
    for (const method of METHODS) {
      expect(parseWith(read('S -> aS'), method, 'a').outcome).not.toBe('accepted');
    }
    const lines = Array.from(
      { length: 800 },
      (_, i) => `X_${String(i)} -> a X_${String((i + 1) % 800)} b | c`,
    );
    const start = performance.now();
    for (const method of METHODS)
      parseWith(read(`S -> X_0\n${lines.join('\n')}`), method, 'a a c b b');
    expect(performance.now() - start).toBeLessThan(3000);
  });
});

describe('unusual input', () => {
  it('a typed $ is not the end of the input', () => {
    for (const grammar of [read('S -> a'), read('S -> a | ε')]) {
      for (const method of METHODS) {
        for (const word of ['a$', '$', 'a$a', '$a']) {
          expect(parseWith(grammar, method, word).outcome).toBe('rejected');
        }
      }
    }
    for (const method of ['ll1', 'slr1'] as const) {
      expect(parseWith(read('S -> a'), method, 'a$').reason).toBe(
        '$ comes next, but the end was expected.',
      );
    }
  });

  it('a lone ε is the empty word', () => {
    for (const method of METHODS) {
      for (const word of ['ε', ' λ ']) {
        expect(parseWith(read('S -> aSb | ε'), method, word).outcome).toBe('accepted');
        expect(parseWith(read('S -> aSb | ab'), method, word).outcome).toBe('rejected');
      }
    }
  });

  it('the same rule written twice is no conflict', () => {
    for (const method of METHODS) {
      expect(parseWith(read('S -> a | a'), method, 'a').outcome).toBe('accepted');
    }
  });
});

describe('the worst grammars', () => {
  const quickly = (work: () => unknown): void => {
    const start = performance.now();
    work();
    // They take a tenth of it alone; other tests run at the same time.
    expect(performance.now() - start).toBeLessThan(3000);
  };
  const levels = (n: number): GrammarData =>
    read(
      [
        ...Array.from(
          { length: n },
          (_, i) =>
            `V${i.toString()} -> V${i.toString()} o${i.toString()} V${(i + 1).toString()} | V${(i + 1).toString()}`,
        ),
        `V${n.toString()} -> ( V0 ) | i`,
      ].join('\n'),
    );

  it('many levels of precedence do not freeze SLR(1)', () => {
    quickly(() => parseWith(levels(100), 'slr1', 'i'));
    quickly(() => parseWith(levels(149), 'slr1', 'i'));
  });

  it('many optional variables do not freeze CYK', () => {
    const names = Array.from('ABCDEFGHIJKL');
    const text = [`S -> ${names.join('')}`, ...names.map((v) => `${v} -> x | ε`)].join('\n');
    quickly(() => parseWith(read(text), 'cyk', 'xxx'));
  });

  it('long input does not freeze CYK', () => {
    for (const length of [300, 400, 500, 660]) {
      quickly(() => parseWith(read('S -> SS | a'), 'cyk', 'a'.repeat(length)));
    }
  });
});
