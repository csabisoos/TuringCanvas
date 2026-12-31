import { describe, it, expect } from 'vitest';
import { parseRegex, RegexSyntaxError } from '../core/regex/RegexParser';

describe('RegexParser (Task 2.4)', () => {
  it('parses single literal character', () => {
    const ast = parseRegex('a');
    expect(ast).toEqual({ type: 'literal', value: 'a' });
  });

  it('parses epsilon (ε and λ)', () => {
    expect(parseRegex('ε')).toEqual({ type: 'epsilon' });
    expect(parseRegex('λ')).toEqual({ type: 'epsilon' });
  });

  it('parses empty set ∅', () => {
    expect(parseRegex('∅')).toEqual({ type: 'empty_set' });
  });

  it('parses concatenation of literals', () => {
    const ast = parseRegex('ab');
    expect(ast).toEqual({
      type: 'concat',
      left: { type: 'literal', value: 'a' },
      right: { type: 'literal', value: 'b' },
    });
  });

  it('parses union (+ and |)', () => {
    expect(parseRegex('a+b')).toEqual({
      type: 'union',
      left: { type: 'literal', value: 'a' },
      right: { type: 'literal', value: 'b' },
    });
    expect(parseRegex('a|b')).toEqual({
      type: 'union',
      left: { type: 'literal', value: 'a' },
      right: { type: 'literal', value: 'b' },
    });
  });

  it('parses Kleene star (*)', () => {
    const ast = parseRegex('a*');
    expect(ast).toEqual({
      type: 'star',
      child: { type: 'literal', value: 'a' },
    });
  });

  it('handles operator precedence correctly: * > concat > +', () => {
    // a + b c* should be a + (b . (c*))
    const ast = parseRegex('a+bc*');
    expect(ast).toEqual({
      type: 'union',
      left: { type: 'literal', value: 'a' },
      right: {
        type: 'concat',
        left: { type: 'literal', value: 'b' },
        right: {
          type: 'star',
          child: { type: 'literal', value: 'c' },
        },
      },
    });
  });

  it('handles parentheses overriding precedence', () => {
    // (a+b)*
    const ast = parseRegex('(a+b)*');
    expect(ast).toEqual({
      type: 'star',
      child: {
        type: 'union',
        left: { type: 'literal', value: 'a' },
        right: { type: 'literal', value: 'b' },
      },
    });
  });

  it('throws on mismatched parentheses', () => {
    expect(() => parseRegex('(a+b')).toThrow();
    expect(() => parseRegex('a+b)')).toThrow();
  });

  it('throws on empty expression or dangling operators', () => {
    expect(() => parseRegex('')).toThrow();
    expect(() => parseRegex('a+')).toThrow();
    expect(() => parseRegex('*a')).toThrow();
  });

  it('reads an escaped operator as a letter', () => {
    expect(parseRegex('\\*')).toEqual({ type: 'literal', value: '*' });
    expect(parseRegex('\\ ')).toEqual({ type: 'literal', value: ' ' });
    expect(parseRegex('a \\+')).toEqual({
      type: 'concat',
      left: { type: 'literal', value: 'a' },
      right: { type: 'literal', value: '+' },
    });
  });

  it.each([
    ['', 0],
    ['a |', 3],
    ['a (b', 2],
    ['a b )', 4],
    ['* a', 0],
    ['a | | b', 4],
    ['ab\\', 2],
  ])('says where %j is wrong', (expression, position) => {
    let error: unknown;
    try {
      parseRegex(expression);
    } catch (thrown) {
      error = thrown;
    }
    expect(error).toBeInstanceOf(RegexSyntaxError);
    expect((error as RegexSyntaxError).position).toBe(position);
  });

  it('explains a backslash at the end', () => {
    expect(() => parseRegex('a\\')).toThrow(
      'The expression ends with \\. Add the character it should stand for.',
    );
  });
});

it('says so when brackets are nested too deeply', () => {
  const nested = (n: number): string => `${'('.repeat(n)}a${')'.repeat(n)}`;
  expect(() => parseRegex(nested(300))).not.toThrow();
  expect(() => parseRegex(nested(4000))).toThrow('Too many brackets inside each other.');
  expect(() => parseRegex(nested(100_000))).toThrow(RegexSyntaxError);
});
