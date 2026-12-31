import type { DocState, FaDocument, GrammarDocument } from '../../types/document';
import type { GrammarData, ProductionRule } from '../../types/grammar';
import { freshName } from '../grammar/Grammar';
import { grammarOf, notContextFree, ruleText, writeDocument } from '../grammar/fromDocument';
import { arrange, freeStateName } from '../model/edit';
import {
  capitalLetters,
  finiteAutomaton,
  requireRunnable,
  transitionsOf,
  unusableLetter,
} from './prepare';
import { list, step, type Conversion, type ConversionStep, type Mark } from './steps';

const isEmpty = ({ rhs }: ProductionRule): boolean => rhs[0] === 'ε';

/** On which side the variables stand, or why the grammar is not regular. */
function sideOf({ productions, variables }: GrammarData): 'left' | 'right' | { reason: string } {
  let hasLeft = false;
  let hasRight = false;
  for (const rule of productions) {
    const at = rule.rhs.flatMap((symbol, i) => (variables.has(symbol) ? [i] : []));
    if (at.length === 0 || rule.rhs.length === 1) continue;
    const isFirst = at[0] === 0;
    if (at.length > 1 || (!isFirst && at[0] !== rule.rhs.length - 1)) {
      return {
        reason: `The rule ${ruleText(rule)} is not regular: a variable must be the first or the last symbol, and there can be only one.`,
      };
    }
    if (isFirst) hasLeft = true;
    else hasRight = true;
  }
  if (hasLeft && hasRight) {
    return {
      reason: 'This grammar mixes left- and right-linear rules, so it is not regular.',
    };
  }
  return hasLeft ? 'left' : 'right';
}

/** One state for each variable and one more, one rule in each step. */
export function regularGrammarToFa(doc: GrammarDocument): Conversion {
  const { grammar, errors } = grammarOf(doc);
  if (!grammar) return { ok: false, reason: errors[0]?.message ?? 'Write a rule first.' };
  const problem =
    notContextFree(grammar, 'Only a regular grammar becomes a finite automaton.') ??
    unusableLetter(grammar.terminals);
  if (problem !== null) return { ok: false, reason: problem };
  const side = sideOf(grammar);
  if (typeof side !== 'string') return { ok: false, reason: side.reason };
  const isRight = side === 'right';
  const { startVariable: start, productions, variables } = grammar;

  const names = new Set([start, ...variables]);
  const end = freshName('f', names);
  const states = [...names, end].map((name): DocState => ({
    id: name,
    name,
    x: 0,
    y: 0,
    initial: name === (isRight ? start : end),
    accepting: name === (isRight ? end : start),
  }));
  names.add(end);
  const moves: { from: string; to: string; read: string }[] = [];
  /** For each rule: how much of the automaton is there afterwards. */
  const parts = productions.map((rule) => {
    const symbols = isEmpty(rule) ? [] : rule.rhs;
    const variable = symbols.find((s) => variables.has(s));
    const letters = symbols.filter((s) => s !== variable);
    const [from, to] = isRight ? [rule.lhs, variable ?? end] : [variable ?? end, rule.lhs];
    const first = moves.length;
    let last = from;
    for (const letter of letters.slice(0, -1)) {
      const name = freeStateName(names);
      names.add(name);
      states.push({ id: name, name, x: 0, y: 0, initial: false, accepting: false });
      moves.push({ from: last, to: name, read: letter });
      last = name;
    }
    moves.push({ from: last, to, read: letters.length > 0 ? letters[letters.length - 1] : '' });
    return { rule, from, to, letters, first, moves: moves.length, states: states.length };
  });
  const result = arrange(
    finiteAutomaton(`${doc.name} as automaton`, states, moves),
    'hierarchical',
  );
  const partial = (stateCount: number, moveCount: number): FaDocument => ({
    ...result,
    states: result.states.slice(0, stateCount),
    transitions: transitionsOf(moves.slice(0, moveCount)),
  });

  const intro = isRight
    ? `Each variable becomes a state. ${start} is the start symbol, so its state is initial. The new state ${end} accepts.`
    : `Each variable becomes a state. The variables stand on the left, so the automaton is built backwards: the new state ${end} is initial, and ${start}, the start symbol, accepts.`;
  const steps: (() => ConversionStep)[] = [
    (): ConversionStep => step(intro, { result: partial(variables.size + 1, 0) }),
    ...parts.map(({ rule, from, to, letters, first, ...sizes }, i) => (): ConversionStep => {
      const more = letters.length - 1;
      const through =
        more > 0 ? `, through ${more.toString()} new ${more === 1 ? 'state' : 'states'}` : '';
      const way = letters.length === 0 ? 'ε' : `reading ${letters.join('')}`;
      const isLast = i === parts.length - 1;
      return step(
        `${ruleText(rule)}: from ${from}, ${way} leads to ${to}${through}.${isLast ? ' That is all.' : ''}`,
        {
          result: isLast ? result : partial(sizes.states, sizes.moves),
          resultMarks: new Map<string, Mark>([
            [to, 'next'],
            [from, 'active'],
            ...moves
              .slice(first, sizes.moves)
              .map((m): [string, Mark] => [JSON.stringify([m.from, m.to]), 'used']),
          ]),
        },
      );
    }),
  ];
  return { ok: true, source: doc, steps, result };
}

/** A right-linear grammar, the rules of one state in each step. */
export function faToRegularGrammar(doc: FaDocument): Conversion {
  const problem = requireRunnable(doc) ?? capitalLetters(doc);
  if (problem !== null) return { ok: false, reason: problem };
  const start = 'S';
  const variables = new Map<string, string>();
  const taken = new Set([start]);
  let next = 0;
  // The initial state first, because the first rule names the start symbol.
  const states = [...doc.states].sort((a, b) => Number(b.initial) - Number(a.initial));
  for (const { id, initial } of states) {
    let name = start;
    while (!initial && taken.has(name)) {
      const round = Math.floor(next / 26);
      name = String.fromCharCode(65 + (next++ % 26)) + (round > 0 ? round.toString() : '');
    }
    taken.add(name);
    variables.set(id, name);
  }
  const variable = (id: string): string => variables.get(id) ?? '';
  const nameOf = new Map(doc.states.map((s) => [s.id, s.name]));

  const productions: ProductionRule[] = [];
  const add = (lhs: string, rhs: string[]): void => {
    productions.push({ id: `p${productions.length.toString()}`, lhs, rhs });
  };
  const texts = states.map(({ id, name, accepting }) => {
    const leaving = doc.transitions.filter((t) => t.from === id);
    const ways = leaving.flatMap((t) =>
      t.labels.map(({ read }) => {
        add(variable(id), [...Array.from(read), variable(t.to)]);
        return `${read === '' ? 'ε' : read} leads to ${nameOf.get(t.to) ?? ''}`;
      }),
    );
    if (accepting) add(variable(id), ['ε']);
    const from =
      ways.length === 0 ? `No transition leaves ${name}.` : `From ${name}, ${list(ways)}.`;
    const ending = accepting
      ? ` ${name} accepts, so ${variable(id)} can ${ways.length > 0 ? 'also ' : ''}end with ε.`
      : ways.length === 0
        ? ` It does not accept either, so ${variable(id)} has no rule.`
        : '';
    return { id, text: from + ending, count: productions.length };
  });
  const write = (count: number): GrammarDocument =>
    writeDocument(
      {
        variables: new Set(variables.values()),
        terminals: new Set(productions.flatMap((p) => p.rhs).filter((s) => !taken.has(s))),
        startVariable: start,
        productions: productions.slice(0, count),
      },
      `${doc.name} as grammar`,
    );
  const result = write(productions.length);
  const shown = states.slice(0, 8).map((s) => `${s.name} becomes ${variable(s.id)}`);
  const pairs = list(states.length > 8 ? [...shown, 'so on'] : shown);
  const steps: (() => ConversionStep)[] = [
    (): ConversionStep =>
      step(
        `Each state becomes a variable: ${pairs}. The initial state gives the start symbol ${start}.`,
      ),
    ...texts.map(
      ({ id, text, count }, i) =>
        (): ConversionStep =>
          step(text, {
            result:
              i === texts.length - 1
                ? result
                : count > 0
                  ? { ...write(count), id: result.id }
                  : null,
            sourceMarks: new Map<string, Mark>([
              [id, 'active'],
              ...doc.transitions
                .filter((t) => t.from === id)
                .map((t): [string, Mark] => [t.id, 'used']),
            ]),
          }),
    ),
  ];
  return { ok: true, source: doc, steps, result };
}
