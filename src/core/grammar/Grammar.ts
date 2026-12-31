/**
 * Formal Grammar Core Implementation
 * Pure TypeScript — zero UI, zero DOM.
 */

import type { ChomskyHierarchyType, GrammarData, ProductionRule } from '../../types/grammar';

export interface GrammarError {
  /** Counts from 1. */
  line: number;
  message: string;
}

export const ARROW = /-->|->|→|::=/;
/** Names that are variables even without a rule. */
export const UPPER_CASE_NAME = /^[A-Z](?:[0-9A-Z_]*|_\S_\d+)$/;
/** A name such as [p,A,q], made when a pushdown automaton becomes a grammar. */
const TRIPLE = String.raw`\[[^[\],]+(?:,[^[\],]+){2}\](?:_\d+)?`;
/** One symbol of an alternative without spaces: a triple, C_1, T_a_1, or one character. */
const COMPACT = String.raw`${TRIPLE}|[A-Z]_[^\s_]_\d+|[A-Z]_\d+|\S`;
const IS_TRIPLE = new RegExp(`^${TRIPLE}$`);
/** Left sides that are one symbol: X, E', S0, C_1, T_a_1 … */
const ONE_SYMBOL = /^(?:\S|[A-Z][0-9_']+|[A-Z]_\S+)$/u;
/** … and, in a grammar written with spaces, words such as Expr or term. */
const WORD = /^(?:[A-Z][\w']*|[a-z][a-z0-9_']*)$/;
const EMPTY = new Set(['', 'ε', 'λ', 'lambda', 'epsilon']);

/** Reads symbols: the parts between spaces, or known names and single characters. */
function readSymbols(text: string, names: Iterable<string>): string[] {
  if (/\s/.test(text)) return text.split(/\s+/);
  const known = [...names]
    .filter((name) => name.length > 1)
    .sort((a, b) => b.length - a.length)
    .map(escapeRegExp);
  return text.match(new RegExp([...known, COMPACT].join('|'), 'gu')) ?? [];
}

/** The symbols of a left side. */
export const symbolsOf = (left: string, variables: Iterable<string>): string[] =>
  readSymbols(left, variables);

/** Splits an input word into terminals, longest first; unknown characters stay single. */
export function readWord(word: string, terminals: ReadonlySet<string>): string[] {
  // As in the machines: a lone ε is the empty word.
  if (/^\s*[ελ]\s*$/.test(word) && !terminals.has(word.trim())) return [];
  const known = [...terminals].sort((a, b) => b.length - a.length).map(escapeRegExp);
  return word.match(new RegExp([...known, '\\S'].join('|'), 'gu')) ?? [];
}

/** The sign for the end of the input: $, unless the grammar uses it as a symbol. */
export function endMarker(grammar: GrammarData): string {
  return freshName('$', new Set([...grammar.terminals, ...grammar.variables]));
}

/** Room for every parse of a word of this length, but an end for a run in circles. */
export function parseStepLimit(tokens: number): number {
  return 1000 + 50 * tokens;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** `base`, or the first of base_1, base_2, … that is not used. */
export function freshName(base: string, used: ReadonlySet<string>): string {
  let name = base;
  for (let i = 1; used.has(name); i++) name = `${base}_${i.toString()}`;
  return name;
}

/**
 * Reads one rule per line. Lines that are no rules are reported and left out.
 * Starts with `defaultStart` if it has a rule, otherwise with the first left side.
 */
export function parseGrammar(
  text: string,
  defaultStart?: string,
): { grammar: Grammar; errors: GrammarError[] } {
  const errors: GrammarError[] = [];
  const rules: { lhs: string; alternatives: string[] }[] = [];

  for (const [index, raw] of text.split(/\r?\n/).entries()) {
    const line = raw.trim();
    if (line === '' || line.startsWith('#') || line.startsWith('//')) continue;
    const number = index + 1;
    const arrow = ARROW.exec(line);
    const lhs = arrow ? line.slice(0, arrow.index).trim() : '';
    if (!arrow || lhs === '') {
      const problem = arrow ? 'nothing before the arrow' : 'no arrow';
      errors.push({
        line: number,
        message: `Line ${number.toString()} has ${problem}. Write a rule like S -> aS | b.`,
      });
      continue;
    }
    const right = line.slice(arrow.index + arrow[0].length);
    rules.push({ lhs, alternatives: right.split('|').map((part) => part.trim()) });
  }

  return { grammar: grammarFromRules(rules, defaultStart), errors };
}

/** Decides which symbols the texts consist of; '' is ε. */
export function grammarFromRules(
  rules: { lhs: string; alternatives: string[] }[],
  defaultStart?: string,
): Grammar {
  const alternatives = rules.flatMap((rule) => rule.alternatives);
  const withSpaces = alternatives.filter((alternative) => /\s/.test(alternative));
  const isSpaced = withSpaces.length > 0;
  const leftSides = new Set(rules.map((rule) => rule.lhs));
  const spelledOut = new Set(withSpaces.flatMap((alternative) => alternative.split(/\s+/)));
  const known = new Set([
    ...[...leftSides].filter((lhs) => lhs.length === 1),
    ...spelledOut,
    ...alternatives.filter((alternative) => alternative.length === 1),
  ]);
  // `F -> ( E ) | id`: a word is one symbol if the grammar is written with spaces and knows
  // none of its letters. In `S -> a S b | ab` it knows a, so ab is two letters, and b is known.
  const isWord = (text: string): boolean =>
    isSpaced &&
    /^[a-z]\w+$/.test(text) &&
    (spelledOut.has(text) ||
      leftSides.has(text) ||
      !Array.from(text).some((letter) => known.has(letter)));
  for (let size = -1; size < known.size;) {
    size = known.size;
    for (const text of alternatives) {
      if (/^[a-z]\w+$/.test(text) && !isWord(text)) {
        for (const letter of text) known.add(letter);
      }
    }
  }
  // `AB -> b` next to `S -> A B`: a left side of known letters is not a variable of its own.
  const isOneWord = (lhs: string): boolean =>
    isSpaced &&
    WORD.test(lhs) &&
    (spelledOut.has(lhs) || !Array.from(lhs).every((letter) => known.has(letter)));
  const variables = new Set(
    [...leftSides].filter((lhs) => ONE_SYMBOL.test(lhs) || IS_TRIPLE.test(lhs) || isOneWord(lhs)),
  );

  const readAlternative = (alternative: string): string[] => {
    if (EMPTY.has(alternative.toLowerCase())) return ['ε'];
    const symbols = isWord(alternative) ? [alternative] : readSymbols(alternative, variables);
    const kept = symbols.filter((symbol) => !EMPTY.has(symbol.toLowerCase()));
    return kept.length > 0 ? kept : ['ε'];
  };

  // A rule written twice is one rule.
  const written = new Map<string, { lhs: string; rhs: string[] }>();
  for (const { lhs, alternatives: own } of rules) {
    for (const rhs of own.map(readAlternative))
      written.set(JSON.stringify([lhs, rhs]), { lhs, rhs });
  }
  const productions: ProductionRule[] = [...written.values()].map((rule, i) => ({
    id: `p_${(i + 1).toString()}`,
    ...rule,
  }));

  const terminals = new Set<string>();
  for (const symbol of productions.flatMap((p) => p.rhs)) {
    if (symbol === 'ε' || variables.has(symbol)) continue;
    if (UPPER_CASE_NAME.test(symbol) || IS_TRIPLE.test(symbol)) variables.add(symbol);
    else terminals.add(symbol);
  }

  const hasDefault = productions.some((p) => p.lhs === defaultStart);
  const startVariable =
    defaultStart !== undefined && (hasDefault || productions.length === 0)
      ? defaultStart
      : (productions.find((p) => variables.has(p.lhs))?.lhs ?? 'S');

  return new Grammar({ variables, terminals, startVariable, productions });
}

export class Grammar {
  private data: GrammarData;

  constructor(data: GrammarData) {
    this.data = data;
  }

  public getData(): GrammarData {
    return this.data;
  }

  /** Like `parseGrammar`, but throws the first error. */
  public static fromString(text: string, defaultStartVar = 'S'): Grammar {
    const { grammar, errors } = parseGrammar(text, defaultStartVar);
    if (errors.length > 0) throw new Error(errors[0].message);
    return grammar;
  }

  /**
   * Classifies the grammar according to the Chomsky Hierarchy:
   * 3 = Regular
   * 2 = Context-Free
   * 1 = Context-Sensitive
   * 0 = Unrestricted
   */
  public classifyChomsky(): ChomskyHierarchyType {
    const { variables, terminals, productions, startVariable } = this.data;

    const isContextFree = productions.every((p) => variables.has(p.lhs));

    if (!isContextFree) {
      const names = [...variables];
      // S -> ε is allowed only if S is on no right side.
      const isContextSensitive = productions.every((p) =>
        p.rhs[0] === 'ε'
          ? p.lhs === startVariable && !productions.some((q) => q.rhs.includes(startVariable))
          : readSymbols(p.lhs, names).length <= p.rhs.length,
      );
      return isContextSensitive ? 1 : 0;
    }

    // Check if Regular (Type 3)
    // Right-linear: A -> w B or A -> w where w in Sigma* and B in V
    // Left-linear: A -> B w or A -> w
    let isRightLinear = true;
    let isLeftLinear = true;

    for (const p of productions) {
      if (p.rhs.length === 1 && p.rhs[0] === 'ε') {
        continue;
      }

      // Count variables in RHS
      const varCount = p.rhs.filter((s) => variables.has(s)).length;
      if (varCount > 1) {
        isRightLinear = false;
        isLeftLinear = false;
        break;
      }

      if (varCount === 1) {
        const last = p.rhs[p.rhs.length - 1] ?? '';
        const first = p.rhs[0] ?? '';
        if (!variables.has(last)) isRightLinear = false;
        if (!variables.has(first)) isLeftLinear = false;
      } else {
        // Only terminals
        const allTerminals = p.rhs.every((s) => terminals.has(s));
        if (!allTerminals) {
          isRightLinear = false;
          isLeftLinear = false;
        }
      }
    }

    if (isRightLinear || isLeftLinear) {
      return 3;
    }

    return 2;
  }

  public toString(): string {
    const rulesByLhs = new Map<string, string[][]>();
    for (const p of this.data.productions) {
      const existing = rulesByLhs.get(p.lhs) ?? [];
      existing.push(p.rhs);
      rulesByLhs.set(p.lhs, existing);
    }

    const lines: string[] = [];
    for (const [lhs, alts] of rulesByLhs) {
      const altStr = alts
        .map((rhs) => (rhs.length === 1 && rhs[0] === 'ε' ? 'ε' : rhs.join(' ')))
        .join(' | ');
      lines.push(`${lhs} -> ${altStr}`);
    }
    return lines.join('\n');
  }
}
