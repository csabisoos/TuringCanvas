import type { GrammarData } from '../../types/grammar';
import { list } from '../conversions/steps';
import { ruleText } from './fromDocument';
import {
  generatingVariables,
  nullableVariables,
  removeLambdaProductions,
  removeUnitProductions,
  removeUselessProductions,
  rulesWithoutLambda,
  toShortRules,
} from './GrammarTransformations';

export interface SimplifyStep {
  title: string;
  explanation: string;
  before: GrammarData;
  after: GrammarData;
  /** Rules as they are shown. */
  removed: string[];
  added: string[];
}

const MAX_RULES = 20_000;

/** Why the ε-rules cannot be removed, or null. */
export const tooManyRules = (grammar: GrammarData): string | null =>
  rulesWithoutLambda(grammar) > MAX_RULES
    ? 'Without ε-rules this grammar would have more than 20,000 rules. Shorten the right sides first.'
    : null;

/** The way to Chomsky normal form. A text says why it is not possible. */
export function simplifySteps(grammar: GrammarData): SimplifyStep[] | string {
  const problem = tooManyRules(grammar);
  if (problem !== null) return problem;
  const noEpsilon = removeLambdaProductions(grammar);
  const noUnits = removeUnitProductions(noEpsilon);
  const useful = removeUselessProductions(noUnits);
  const { grammar: short, terminalVariables } = toShortRules(useful);
  return [
    change('Remove ε-rules', explainEpsilon(grammar, noEpsilon), grammar, noEpsilon),
    change('Remove unit rules', explainUnits(noEpsilon), noEpsilon, noUnits),
    change('Remove useless symbols', explainUseless(noUnits, useful), noUnits, useful),
    change('Chomsky normal form', explainShort(useful, short, terminalVariables), useful, short),
  ];
}

function change(
  title: string,
  explanation: string,
  before: GrammarData,
  after: GrammarData,
): SimplifyStep {
  const [old, now] = [before, after].map((g) => new Set(g.productions.map(ruleText)));
  return {
    title,
    explanation,
    before,
    after,
    removed: [...old].filter((rule) => !now.has(rule)),
    added: [...now].filter((rule) => !old.has(rule)),
  };
}

/** At most eight, because a sentence with more cannot be read. */
const some = (items: string[]): string =>
  list(items.length > 8 ? [...items.slice(0, 7), `${(items.length - 7).toString()} more`] : items);

function explainEpsilon(before: GrammarData, after: GrammarData): string {
  if (!before.productions.some((p) => p.rhs[0] === 'ε')) {
    return 'No rule has ε on its right, so nothing changes.';
  }
  const names = [...nullableVariables(before)];
  const start = before.startVariable;
  if (names.join() === start && !before.productions.some((p) => p.rhs.includes(start))) {
    return `Only ${start} can become ε, and no rule uses it, so nothing changes. The word ε is in the language. CNF keeps it as the single rule ${start} → ε.`;
  }
  const them = names.length === 1 ? 'it' : 'them';
  const uses = names.length === 1 ? 'it' : 'one of them';
  const word = names.includes(start)
    ? ` The word ε is in the language. CNF keeps it as the single rule ${after.startVariable} → ε.`
    : '';
  return `${some(names)} can become ε. Every rule that uses ${uses} is also written without ${them}, and the ε-rules go.${word}`;
}

function explainUnits({ productions, variables }: GrammarData): string {
  const units = productions.filter((p) => p.rhs.length === 1 && variables.has(p.rhs[0]));
  if (units.length === 0) return 'There is no unit rule, so nothing changes.';
  return `A unit rule only renames a variable: ${some(units.map(ruleText))}. Each is replaced by the rules of the variable on its right.`;
}

function explainUseless(before: GrammarData, after: GrammarData): string {
  if (after.productions.length === 0) {
    return `${before.startVariable} derives no word, so no rule is left.`;
  }
  const generating = generatingVariables(before);
  const gone = [...before.variables].filter((v) => !after.variables.has(v));
  if (gone.length === 0) return 'Every symbol appears in some word, so nothing changes.';
  const them = gone.length === 1 ? 'it' : 'them';
  const silent = gone.filter((v) => !generating.has(v));
  const lost = gone.filter((v) => generating.has(v));
  const parts = [
    silent.length > 0 && `${some(silent)} ${silent.length === 1 ? 'derives' : 'derive'} no word.`,
    lost.length > 0 &&
      `${silent.length > 0 ? 'Without their rules, ' : ''}${some(lost)} cannot be reached from ${before.startVariable}.`,
    after.productions.length === before.productions.length
      ? `No rule uses ${them}, so nothing changes.`
      : `The rules with ${them} go.`,
  ];
  return parts.filter(Boolean).join(' ');
}

function explainShort(
  before: GrammarData,
  after: GrammarData,
  terminals: ReadonlyMap<string, string>,
): string {
  const letters = [...terminals].map(
    ([terminal, variable]) => `${variable} stands for ${terminal}`,
  );
  const own = new Set(terminals.values());
  const parts = [...after.variables].filter((v) => !before.variables.has(v) && !own.has(v));
  if (letters.length + parts.length === 0) {
    return before.productions.length === 0
      ? 'There is no rule, so nothing changes.'
      : 'Every right side is one terminal or two variables already.';
  }
  return [
    'Now every right side becomes one terminal or two variables.',
    letters.length > 0 && `${some(letters)}.`,
    parts.length > 0 &&
      `Longer right sides are split with the new ${parts.length === 1 ? 'variable' : 'variables'} ${some(parts)}.`,
  ]
    .filter(Boolean)
    .join(' ');
}
