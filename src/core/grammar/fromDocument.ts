import type { GrammarDocument } from '../../types/document';
import type { GrammarData, ProductionRule } from '../../types/grammar';
import { createDocument } from '../model/edit';
import { ARROW, Grammar, grammarFromRules, symbolsOf } from './Grammar';
import { removeUselessProductions } from './GrammarTransformations';
import { buildLL1Table } from './LL1Parser';

export interface RuleError {
  ruleId: string;
  message: string;
}

/** The start symbol is the first left side. A document with errors has no grammar. */
export function grammarOf(doc: GrammarDocument): {
  grammar: GrammarData | null;
  errors: RuleError[];
} {
  const rows = doc.rules.filter((r) => r.left.trim() !== '' || r.right.trim() !== '');
  const errors = rows.flatMap(({ id, left, right }): RuleError[] => {
    const message =
      left.trim() === ''
        ? 'Write the variable that this rule replaces.'
        : ARROW.test(left) || ARROW.test(right)
          ? 'Only one arrow for each rule. Put the other rule on a line of its own.'
          : left.includes('|')
            ? 'Only the right side can have alternatives with |.'
            : null;
    return message === null ? [] : [{ ruleId: id, message }];
  });
  if (errors.length > 0 || rows.length === 0) return { grammar: null, errors };
  const rules = rows.map(({ left, right }) => ({
    lhs: left.trim(),
    alternatives: right.split('|').map((part) => part.trim()),
  }));
  return { grammar: grammarFromRules(rules).getData(), errors };
}

export const ruleText = ({ lhs, rhs }: Pick<ProductionRule, 'lhs' | 'rhs'>): string =>
  `${lhs} → ${symbolsText(rhs)}`;

/** Symbols with spaces between them only if one has several characters. */
export function symbolsText(symbols: string[]): string {
  return symbols.join(symbols.some((s) => Array.from(s).length > 1) ? ' ' : '');
}

/** `writeDocument` with short names. */
export const documentFromGrammar = (grammar: GrammarData, name: string): GrammarDocument =>
  writeDocument(shortNames(grammar), name);

/** One row for each variable, the start first. */
export function writeDocument(grammar: GrammarData, name: string): GrammarDocument {
  const { startVariable, productions } = grammar;
  const rights = new Map<string, string[][]>([[startVariable, []]]);
  for (const { lhs, rhs } of productions) rights.set(lhs, [...(rights.get(lhs) ?? []), rhs]);
  // A grammar needs a rule. This one has no words either.
  if (rights.get(startVariable)?.length === 0) rights.set(startVariable, [[startVariable]]);
  const base = createDocument('grammar', { name }) as GrammarDocument;
  const write = (separator: string, alone: ReadonlySet<string>): GrammarDocument => ({
    ...base,
    rules: [...rights].map(([left, right], i) => ({
      id: `r${i.toString()}`,
      left,
      right: right
        .map((symbols) =>
          // A space says that this is one symbol, and ε next to it changes nothing.
          symbols.length === 1 && alone.has(symbols[0])
            ? `${symbols[0]} ε`
            : symbols.join(separator),
        )
        .join(' | '),
    })),
  });
  // Without spaces it is easier to read, if it still means the same.
  const key = (rules: Pick<ProductionRule, 'lhs' | 'rhs'>[]): string =>
    JSON.stringify([...new Set(rules.map(({ lhs, rhs }) => JSON.stringify([lhs, rhs])))]);
  const isRight = (doc: GrammarDocument): boolean =>
    key(grammarOf(doc).grammar?.productions ?? []) === key(wanted);
  const wanted = [...rights].flatMap(([lhs, right]) => right.map((rhs) => ({ lhs, rhs })));
  const long = wanted.flatMap(({ rhs }) => (rhs.length === 1 && rhs[0].length > 1 ? rhs : []));
  const ways = [write('', new Set()), write(' ', new Set())];
  return ways.find(isRight) ?? write(' ', new Set(long));
}

/** Names such as [q0,Z,q1] or C_1 become A, B, … */
export function shortNames(grammar: GrammarData): GrammarData {
  const { variables, terminals, startVariable, productions } = grammar;
  const isShort = (name: string): boolean => name === startVariable || /^[A-Z]['\d]?$/.test(name);
  const long = [
    ...new Set([...productions.flatMap((p) => [p.lhs, ...p.rhs]), ...variables]),
  ].filter((name) => variables.has(name) && !isShort(name));
  if (long.length === 0) return grammar;
  const taken = new Set([...variables, ...terminals]);
  let next = 0;
  const free = (): string => {
    for (;;) {
      const round = Math.floor(next / 26);
      const name = String.fromCharCode(65 + (next % 26)) + (round > 0 ? round.toString() : '');
      next++;
      if (!taken.has(name)) return name;
    }
  };
  const names = new Map(long.map((name) => [name, free()]));
  const short = (symbol: string): string => names.get(symbol) ?? symbol;
  return {
    variables: new Set([...variables].map(short)),
    terminals,
    startVariable,
    productions: productions.map((p) => ({ ...p, lhs: short(p.lhs), rhs: p.rhs.map(short) })),
  };
}

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six'];

/** The rule that is not context-free, after what that is needed for; or null. */
export function notContextFree(
  grammar: GrammarData,
  need = 'Only context-free grammars can be parsed here.',
): string | null {
  const rule = grammar.productions.find((p) => !grammar.variables.has(p.lhs));
  if (!rule) return null;
  const count = symbolsOf(rule.lhs, grammar.variables).length;
  return `${need} The rule ${ruleText(rule)} has ${NUMBERS[count] ?? count.toString()} symbols on the left.`;
}

const TYPES = {
  3: 'Regular (type 3)',
  2: 'Context-free (type 2)',
  1: 'Context-sensitive (type 1)',
  0: 'Unrestricted (type 0)',
};

/** What the margin says about a grammar. */
export function facts(grammar: GrammarData): { ok: boolean; text: string }[] {
  const type = { ok: true, text: TYPES[new Grammar(grammar).classifyChomsky()] };
  if (notContextFree(grammar) !== null) return [type];
  return [type, ll1Fact(grammar), uselessFact(grammar)];
}

function ll1Fact(grammar: GrammarData): { ok: boolean; text: string } {
  for (const [variable, row] of buildLL1Table(grammar).table) {
    for (const [terminal, rules] of row) {
      if (rules.length > 1) {
        const count = rules.length.toString();
        return {
          ok: false,
          text: `LL(1): conflict, ${variable} has ${count} rules for ${terminal}`,
        };
      }
    }
  }
  return { ok: true, text: 'LL(1): no conflicts' };
}

function uselessFact(grammar: GrammarData): { ok: boolean; text: string } {
  const useful = removeUselessProductions(grammar);
  if (useful.productions.length === 0) {
    return {
      ok: false,
      text: `${grammar.startVariable} derives no word, so the language is empty`,
    };
  }
  const useless = [
    ...[...grammar.variables].filter((v) => !useful.variables.has(v)),
    ...[...grammar.terminals].filter((t) => !useful.terminals.has(t)),
  ].sort();
  return useless.length === 0
    ? { ok: true, text: 'No useless symbols' }
    : { ok: false, text: `Useless symbols: ${useless.join(', ')}` };
}
