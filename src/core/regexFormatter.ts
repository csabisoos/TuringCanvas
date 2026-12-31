/**
 * regexFormatter — Formatting & Simplification Utilities for Regular Expressions
 *
 * Handles standard automata theory simplifications:
 * - R ∪ ∅ = R
 * - R · ε = R
 * - R · ∅ = ∅
 * - (R*)* = R*
 * - ε* = ε
 * - ∅* = ε
 */

/** Characters with a meaning in expressions; as letters they are written with a backslash. */
const OPERATORS = new Set(['+', '|', '*', '.', '(', ')', '\\', 'ε', 'λ', '∅', ' ']);

export function escapeLiteral(symbol: string): string {
  return Array.from(symbol, (char) => (OPERATORS.has(char) ? `\\${char}` : char)).join('');
}

/** Splits an expression into characters, with an escaped character as one item. */
function tokens(expr: string): string[] {
  return expr.match(/\\?./gsu) ?? [];
}

/** The parts between unions that are outside parentheses. */
function unionTerms(expr: string): string[] {
  const terms = [''];
  let depth = 0;
  for (const token of tokens(expr)) {
    if (token === '(') depth++;
    else if (token === ')') depth--;
    if ((token === '+' || token === '|') && depth === 0) terms.push('');
    else terms[terms.length - 1] += token;
  }
  return terms;
}

/**
 * Checks whether an expression contains top-level union operations (outside parentheses).
 */
export function hasTopLevelUnion(expr: string): boolean {
  return unionTerms(expr).length > 1;
}

/**
 * Checks if the entire expression is wrapped in matching outer parentheses.
 */
export function isFullyWrappedInParentheses(expr: string): boolean {
  const all = tokens(expr);
  if (all[0] !== '(') return false;
  let depth = 0;
  return all.every((token, i) => {
    if (token === '(') depth++;
    else if (token === ')') depth--;
    return depth === 0 ? i === all.length - 1 : i < all.length - 1;
  });
}

/**
 * Simplifies a union of two regular expressions (r1 | r2).
 */
export function unionRegex(r1: string, r2: string): string {
  if (r1 === '∅' || r1 === '') return r2;
  if (r2 === '∅' || r2 === '') return r1;
  if (r1 === r2) return r1;

  // A set, so that the same alternative is not written twice.
  return [...new Set([...unionTerms(r1), ...unionTerms(r2)])].join('|');
}

/**
 * Simplifies a concatenation of two regular expressions (r1 · r2).
 */
export function concatRegex(r1: string, r2: string): string {
  if (r1 === '∅' || r2 === '∅') return '∅';
  if (r1 === 'ε' || r1 === '') return r2;
  if (r2 === 'ε' || r2 === '') return r1;

  let left = r1;
  if (hasTopLevelUnion(left) && !isFullyWrappedInParentheses(left)) {
    left = `(${left})`;
  }

  let right = r2;
  if (hasTopLevelUnion(right) && !isFullyWrappedInParentheses(right)) {
    right = `(${right})`;
  }

  return `${left}${right}`;
}

/**
 * Simplifies a Kleene Star operation (r*).
 */
export function starRegex(r: string): string {
  if (r === '∅' || r === 'ε' || r === '') return 'ε';

  const starred = r.endsWith('*') && !r.endsWith('\\*');
  const operand = starred ? r.slice(0, -1) : r;
  const isUnit = tokens(operand).length === 1 || isFullyWrappedInParentheses(operand);
  if (!isUnit) return `(${r})*`;
  return starred ? r : `${r}*`;
}

/**
 * General cleanup of trivial redundancies.
 */
export function simplifyRegex(expr: string): string {
  let res = expr;
  // Replace ε followed by literal or vice-versa when safe
  res = res.replace(/^ε([a-zA-Z0-9])/g, '$1');
  res = res.replace(/([a-zA-Z0-9])ε$/g, '$1');
  return res;
}
