import { describe, it, expect } from 'vitest';
import { Grammar, freshName, parseGrammar } from '../core/grammar/Grammar';

describe('Grammar Core Model & Parser', () => {
  it('should parse a simple context-free grammar string', () => {
    const text = `
      S -> a S b | ε
    `;
    const g = Grammar.fromString(text, 'S');
    const data = g.getData();

    expect(data.variables.has('S')).toBe(true);
    expect(data.terminals.has('a')).toBe(true);
    expect(data.terminals.has('b')).toBe(true);
    expect(data.startVariable).toBe('S');
    expect(data.productions).toHaveLength(2);

    const p1 = data.productions[0];
    expect(p1.lhs).toBe('S');
    expect(p1.rhs).toEqual(['a', 'S', 'b']);

    const p2 = data.productions[1];
    expect(p2.lhs).toBe('S');
    expect(p2.rhs).toEqual(['ε']);
  });

  it('classifies Chomsky Type 3 (Regular right-linear grammar)', () => {
    const text = `
      S -> a A | b S | ε
      A -> a S | b
    `;
    const g = Grammar.fromString(text, 'S');
    expect(g.classifyChomsky()).toBe(3);
  });

  it('classifies Chomsky Type 2 (Context-Free grammar)', () => {
    const text = `
      S -> a S b | c
    `;
    const g = Grammar.fromString(text, 'S');
    expect(g.classifyChomsky()).toBe(2);
  });

  it('formats grammar back to string cleanly', () => {
    const text = `S -> a S b | ε`;
    const g = Grammar.fromString(text, 'S');
    const formatted = g.toString();
    expect(formatted).toContain('S -> a S b | ε');
  });
});

describe('parseGrammar', () => {
  const rules = (text: string): string[] =>
    parseGrammar(text)
      .grammar.getData()
      .productions.map((p) => `${p.lhs}: ${p.rhs.join(' ')}`);
  const terminals = (text: string): string[] =>
    [...parseGrammar(text).grammar.getData().terminals].sort();
  const type = (text: string): number => parseGrammar(text).grammar.classifyChomsky();

  it('reads each alternative on its own, whatever stands around |', () => {
    expect(rules('S -> aSb | ab')).toEqual(['S: a S b', 'S: a b']);
    expect(terminals('S -> aSb | ab')).toEqual(['a', 'b']);
    expect(rules('S->a S b|ab')).toEqual(['S: a S b', 'S: a b']);
  });

  it('keeps words such as id whole in a grammar written with spaces', () => {
    expect(rules('S -> id + T\nT -> ( S ) | id')).toEqual(['S: id + T', 'T: ( S )', 'T: id']);
  });

  it('reads names with an index and bracketed names as one symbol', () => {
    expect(rules('S -> aC_1T_a_1[p,A,q]b\nC_1 -> c')).toEqual([
      'S: a C_1 T_a_1 [p,A,q] b',
      'C_1: c',
    ]);
    expect(terminals('S -> aC_1T_a_1[p,A,q]b')).toEqual(['a', 'b']);
    expect(rules('S -> [S] | a')).toEqual(['S: [ S ]', 'S: a']);
    expect(rules("E -> TE'\nE' -> +TE' | ε\nT -> a")).toEqual([
      "E: T E'",
      "E': + T E'",
      "E': ε",
      'T: a',
    ]);
  });

  it('knows every way to write the empty word', () => {
    expect(rules('S -> a |')).toEqual(['S: a', 'S: ε']);
    for (const empty of ['ε', 'λ', 'lambda', 'Epsilon', '']) {
      expect(rules(`S -> ${empty}`)).toEqual(['S: ε']);
    }
    expect(rules('S -> a ε b')).toEqual(['S: a b']);
    expect(terminals('S -> λ | a')).toEqual(['a']);
  });

  it('accepts all arrows, Windows line ends and spaces at the end', () => {
    expect(rules('S -> aA  \r\nA ::= b \r\n\r\nA → c\t\r\n')).toEqual(['S: a A', 'A: b', 'A: c']);
  });

  it('reports lines that are not rules', () => {
    expect(parseGrammar('hello').errors).toEqual([
      { line: 1, message: 'Line 1 has no arrow. Write a rule like S -> aS | b.' },
    ]);
    const { grammar, errors } = parseGrammar('S -> a\n\nwrong\n-> b');
    expect(errors.map((e) => e.line)).toEqual([3, 4]);
    expect(grammar.getData().productions).toHaveLength(1);
    expect(() => Grammar.fromString('S -> a\nhello')).toThrow('Line 2 has no arrow');
  });

  it('starts with the first rule unless told otherwise', () => {
    expect(parseGrammar('A -> a\nS -> b').grammar.getData().startVariable).toBe('A');
    expect(parseGrammar('A -> a\nS -> b', 'S').grammar.getData().startVariable).toBe('S');
    expect(parseGrammar('A -> a', 'S').grammar.getData().startVariable).toBe('A');
  });

  it('classifies by the whole left side', () => {
    expect(type('aA -> b')).toBe(0);
    expect(type('aA -> bc')).toBe(1);
    expect(type('AB -> BA')).toBe(1);
    expect(type('S -> aS | b')).toBe(3);
    expect(type('S -> aA | b\nA -> Sb')).toBe(2);
    expect(type('S -> aSb | ab')).toBe(2);
  });

  it('gives back its own text', () => {
    const text = 'S0 -> S | ε\nS -> a S0 b | C_1\nC_1 -> c';
    expect(rules(parseGrammar(text).grammar.toString())).toEqual(rules(text));
  });
});

describe('freshName', () => {
  it('adds the first free number', () => {
    expect(freshName('C', new Set())).toBe('C');
    expect(freshName('C', new Set(['C', 'C_1']))).toBe('C_2');
  });
});

describe('left sides of several letters in a grammar written with spaces', () => {
  const read = (text: string): ReturnType<Grammar['getData']> =>
    parseGrammar(text).grammar.getData();
  const type = (text: string): number => parseGrammar(text).grammar.classifyChomsky();

  it.each([
    ['S -> A b\nAb -> c', 0],
    ['S -> A B | a\nAB -> b', 0],
    ['S -> a S B C | a B C\nCB -> BC\naB -> ab\nbB -> bb', 1],
  ])('%s has type %i', (text, expected) => {
    expect(type(text)).toBe(expected);
  });

  it('are one variable if they are used as one', () => {
    const { variables, terminals } = read(
      'Program -> Stmt ; Program | x\nStmt -> x = Expr\nExpr -> id',
    );
    expect([...variables].sort()).toEqual(['Expr', 'Program', 'Stmt']);
    expect([...terminals].sort()).toEqual([';', '=', 'id', 'x']);
  });
});
