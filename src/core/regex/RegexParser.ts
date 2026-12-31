/**
 * RegexParser — Recursive Descent Parser for Regular Expressions
 *
 * Supported grammar (spaces are ignored):
 * Expression -> Concat ( ('+' | '|') Concat )*
 * Concat     -> Factor ( '.'? Factor )*
 * Factor     -> Primary '*'*
 * Primary    -> '(' Expression ')' | 'ε' | 'λ' | '∅' | Literal | '\' any character
 */
import type { RegexNode } from './RegexAST';

/** position is an index into the text as the user typed it. */
export class RegexSyntaxError extends Error {
  constructor(
    message: string,
    readonly position: number,
  ) {
    super(message);
    this.name = 'RegexSyntaxError';
  }
}

/** Deeper ones would use up the memory for nested calls. */
const MAX_DEPTH = 500;

export function parseRegex(input: string): RegexNode {
  let pos = 0;
  let depth = 0;

  /** The next character that is not a space, or '' at the end. */
  function peek(): string {
    while (/\s/.test(input.charAt(pos))) pos++;
    const code = input.codePointAt(pos);
    return code === undefined ? '' : String.fromCodePoint(code);
  }

  function parsePrimary(): RegexNode {
    const ch = peek();
    const start = pos;
    pos += ch.length;

    switch (ch) {
      case '':
        throw new RegexSyntaxError('The expression ends too early. Something is missing.', start);
      case '(': {
        if (++depth > MAX_DEPTH) {
          throw new RegexSyntaxError('Too many brackets inside each other.', start);
        }
        const inner = parseExpression();
        depth--;
        if (peek() !== ')') {
          throw new RegexSyntaxError(
            `Close the bracket opened at position ${(start + 1).toString()}.`,
            start,
          );
        }
        pos++;
        return inner;
      }
      case ')':
      case '*':
      case '+':
      case '|':
      case '.':
        throw new RegexSyntaxError(`Something is missing before "${ch}".`, start);
      case 'ε':
      case 'λ':
        return { type: 'epsilon' };
      case '∅':
        return { type: 'empty_set' };
      case '\\': {
        // Not peek(): an escaped space is a letter.
        const code = input.codePointAt(pos);
        if (code === undefined) {
          throw new RegexSyntaxError(
            'The expression ends with \\. Add the character it should stand for.',
            start,
          );
        }
        const value = String.fromCodePoint(code);
        pos += value.length;
        return { type: 'literal', value };
      }
      default:
        return { type: 'literal', value: ch };
    }
  }

  function parseFactor(): RegexNode {
    let node = parsePrimary();
    while (peek() === '*') {
      pos++;
      node = { type: 'star', child: node };
    }
    return node;
  }

  function parseConcat(): RegexNode {
    let node = parseFactor();
    while (!['', '+', '|', ')'].includes(peek())) {
      if (peek() === '.') pos++;
      node = { type: 'concat', left: node, right: parseFactor() };
    }
    return node;
  }

  function parseExpression(): RegexNode {
    let node = parseConcat();
    while (peek() === '+' || peek() === '|') {
      pos++;
      node = { type: 'union', left: node, right: parseConcat() };
    }
    return node;
  }

  if (input.trim() === '') throw new RegexSyntaxError('Type a regular expression.', 0);
  const ast = parseExpression();
  if (peek() !== '')
    throw new RegexSyntaxError(
      `The bracket closed at position ${(pos + 1).toString()} was never opened.`,
      pos,
    );
  return ast;
}
