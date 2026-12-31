import type { GrammarData, ParseOutcome } from '../../types/grammar';
import { runCYK, type CYKResult } from './CYKParser';
import { ruleText, symbolsText } from './fromDocument';
import { endMarker, readWord } from './Grammar';
import { convertToCNF } from './GrammarTransformations';
import { buildLL1Table, simulateLL1, type LL1Step } from './LL1Parser';
import { buildSLR1Table, simulateSLR1, type LRAction, type ParseTreeNode } from './LRParser';
import { tooManyRules } from './simplifySteps';

export type Method = 'll1' | 'slr1' | 'cyk';

export interface ParseTable {
  corner: string;
  columns: string[];
  /** conflicts: columns whose cell has more than one entry. */
  rows: { name: string; cells: string[]; conflicts: number[] }[];
}

export interface ParseStep {
  /** Empty for CYK, which has neither. */
  stack: string;
  unread: string;
  /** What follows, as a sentence. */
  action: string;
  /** A function, because a tree for each step of a long parse would fill the memory. */
  tree: () => ParseTreeNode[];
  /** The node of the tree that is worked on. */
  current: string | null;
  tableCell: [row: string, column: string] | null;
  /** How many rows of the table are filled; CYK fills one in each step. */
  rows: number;
}

export interface Parse {
  outcome: ParseOutcome;
  reason: string;
  table: ParseTable;
  steps: ParseStep[];
  /** What the table was made from. */
  details: { title: string; lines: string[] }[];
}

/** Item sets of larger grammars take seconds. */
const MAX_SLR_RULES = 300;
/** Combinations CYK looks at in well under a second. */
const MAX_CYK_WORK = 40_000_000;
const NO_TABLE: ParseTable = { corner: '', columns: [], rows: [] };

const stopped = (reason: string): Parse => ({
  outcome: 'limit',
  reason,
  table: NO_TABLE,
  steps: [],
  details: [],
});

/** For a context-free grammar. Its table is made once, for every input. */
export function parserFor(grammar: GrammarData, method: Method): (input: string) => Parse {
  return { ll1: parseLL1, slr1: parseSLR1, cyk: parseCYK }[method](grammar);
}

export const parseWith = (grammar: GrammarData, method: Method, input: string): Parse =>
  parserFor(grammar, method)(input);

const BOTH_EMPTY = 'The stack and the input are used up.';

function parseLL1(grammar: GrammarData): (input: string) => Parse {
  const { table, firstSets, followSets } = buildLL1Table(grammar);
  const end = endMarker(grammar);
  const columns = [...grammar.terminals, end];
  return (input) => {
    const { outcome, error, steps } = simulateLL1(table, grammar, input);
    const last = steps.length - 1;
    const treeAt = (index: number): Derivation => derive(grammar, steps.slice(0, index));
    return {
      outcome,
      reason: error ?? BOTH_EMPTY,
      table: {
        corner: '',
        columns,
        rows: [...table].map(([name, row]) => {
          const cells = columns.map((c) => row.get(c) ?? []);
          return {
            name,
            cells: cells.map((rules) => rules.map((p) => symbolsText(p.rhs)).join(' / ')),
            conflicts: cells.flatMap((rules, i) => (rules.length > 1 ? [i] : [])),
          };
        }),
      },
      steps: steps.map(({ stack, unread, rule }, i): ParseStep => {
        const [top] = stack;
        const isCell = grammar.variables.has(top);
        return {
          stack: symbolsText(stack),
          unread: symbolsText(unread),
          action: rule
            ? `${top} sees ${unread[0]}, so it becomes ${symbolsText(rule.rhs)}.`
            : i === last
              ? (error ?? BOTH_EMPTY)
              : `${top} is on top and is read.`,
          tree: () => [treeAt(i).root],
          // Node ids follow the order of the rules, so the top of the stack can be found again.
          get current(): string | null {
            return treeAt(i).next;
          },
          tableCell: isCell ? [top, unread[0]] : null,
          rows: table.size,
        };
      }),
      details: [
        {
          title: 'First and follow sets',
          lines: [...grammar.variables].flatMap((v) => [
            `First(${v}) = {${[...(firstSets.get(v) ?? [])].join(', ')}}`,
            `Follow(${v}) = {${[...(followSets.get(v) ?? [])].join(', ')}}`,
          ]),
        },
      ],
    };
  };
}

interface Derivation {
  root: ParseTreeNode;
  /** The node on top of the stack; null for the end marker. */
  next: string | null;
}

/** The tree after some steps of a leftmost derivation. */
function derive(grammar: GrammarData, steps: LL1Step[]): Derivation {
  let count = 0;
  const node = (label: string): ParseTreeNode => ({
    id: `n${(count++).toString()}`,
    label,
    children: [],
  });
  const root = node(grammar.startVariable);
  const stack = [root];
  for (const { rule } of steps) {
    const top = stack.pop();
    if (!rule || !top) continue;
    top.children = rule.rhs.map(node);
    if (rule.rhs[0] !== 'ε') stack.push(...[...top.children].reverse());
  }
  return { root, next: stack.length > 0 ? stack[stack.length - 1].id : null };
}

function parseSLR1(grammar: GrammarData): (input: string) => Parse {
  const count = grammar.productions.length;
  if (count > MAX_SLR_RULES) {
    return () =>
      stopped(
        `SLR(1) works here with up to ${MAX_SLR_RULES.toString()} rules, and this grammar has ${count.toLocaleString('en-US')}.`,
      );
  }
  const slr = buildSLR1Table(grammar);
  const terminals = [...grammar.terminals, endMarker(grammar)];
  const variables = [...grammar.variables];
  const entry = ({ type, targetStateId, ruleIndex }: LRAction): string =>
    type === 'accept'
      ? 'accept'
      : type === 'shift'
        ? `s${(targetStateId ?? 0).toString()}`
        : `r${(ruleIndex ?? 0).toString()}`;
  return (input) => {
    const { outcome, error, steps } = simulateSLR1(slr, grammar, input);
    return {
      outcome,
      reason: error ?? 'The whole input became the start symbol.',
      table: {
        corner: 'State',
        columns: [...terminals, ...variables],
        rows: slr.states.map(({ id }) => {
          const actions = terminals.map((t) => slr.actionTable.get(id)?.get(t) ?? []);
          return {
            name: id.toString(),
            cells: [
              ...actions.map((all) => all.map(entry).join(' / ')),
              ...variables.map((v) => slr.gotoTable.get(id)?.get(v)?.toString() ?? ''),
            ],
            conflicts: actions.flatMap((all, i) => (all.length > 1 ? [i] : [])),
          };
        }),
      },
      steps: steps.map((s): ParseStep => {
        const state = s.stateStack[s.stateStack.length - 1].toString();
        const [token] = s.unread;
        const next = (s.nextState ?? 0).toString();
        const rule = s.action?.type === 'reduce' ? slr.rules[s.action.ruleIndex ?? 0] : null;
        return {
          stack: s.stateStack
            .flatMap((id, i) => (i === 0 ? [id.toString()] : [s.symbolStack[i - 1], id.toString()]))
            .join(' '),
          unread: symbolsText(s.unread),
          action:
            s.action === null
              ? (error ?? '')
              : rule
                ? `State ${state} sees ${token}: ${symbolsText(rule.rhs)} becomes ${rule.lhs}, and state ${next} is next.`
                : s.action.type === 'shift'
                  ? `State ${state} sees ${token}: it is read, and state ${next} is next.`
                  : `State ${state} sees ${token}: the input is accepted.`,
          tree: () => s.nodes,
          current: s.nodes.length > 0 ? s.nodes[s.nodes.length - 1].id : null,
          tableCell: [state, token],
          rows: slr.states.length,
        };
      }),
      details: [
        {
          title: 'Rules',
          lines: slr.rules.slice(1).map((rule, i) => `r${(i + 1).toString()}: ${ruleText(rule)}`),
        },
        {
          title: 'Item sets',
          lines: slr.states.map(({ id, items }) => {
            const all = items.map(({ lhs, rhs, dot }) => {
              const separator = rhs.some((x) => Array.from(x).length > 1) ? ' ' : '';
              const dotted = [rhs.slice(0, dot).join(separator), rhs.slice(dot).join(separator)];
              return `${lhs} → ${dotted.join('•')}`;
            });
            return `${id.toString()}: ${all.join(', ')}`;
          }),
        },
      ],
    };
  };
}

function parseCYK(grammar: GrammarData): (input: string) => Parse {
  const problem = tooManyRules(grammar);
  if (problem !== null) return () => stopped(problem);
  const cnf = convertToCNF(grammar);
  return (input) => {
    const size = readWord(input, grammar.terminals).length;
    if ((size ** 3 / 6) * cnf.productions.length > MAX_CYK_WORK) {
      return stopped(
        'This input is too long for CYK, whose work grows with the cube of its length.',
      );
    }
    // The terminals of the grammar itself: useless ones are still letters of the input.
    const result = runCYK({ ...cnf, terminals: grammar.terminals }, input);
    const { accepted, tokens, table } = result;
    const start = cnf.startVariable;
    const tree = accepted ? firstTree(cnf, result) : null;
    const reason =
      size === 0
        ? `${start} ${accepted ? 'has' : 'does not have'} the rule ${start} → ε.`
        : `${start} is ${accepted ? '' : 'not '}in the cell for the whole input.`;
    const ending = [
      reason,
      tree && 'This tree uses the grammar in Chomsky normal form.',
      tree?.isAmbiguous && 'There is more than one tree. This is the first.',
    ]
      .filter(Boolean)
      .join(' ');
    const count = Math.max(1, size);
    return {
      outcome: accepted ? 'accepted' : 'rejected',
      reason,
      table: {
        corner: 'Length',
        columns: tokens,
        rows: table.map((row, i) => ({
          name: (i + 1).toString(),
          cells: tokens.map((_, k) =>
            k >= row.length
              ? ''
              : row[k].variables.size > 0
                ? [...row[k].variables].join(', ')
                : '∅',
          ),
          conflicts: [],
        })),
      },
      steps: Array.from({ length: count }, (_, i): ParseStep => {
        const isLast = i === count - 1;
        const what =
          size === 0
            ? 'The input is empty.'
            : i === 0
              ? 'Each cell gets the variables that have a rule for its symbol.'
              : `Each cell stands for ${(i + 1).toString()} symbols, from its column on. It gets the variables with a rule for two shorter parts that make them up.`;
        return {
          stack: '',
          unread: '',
          action: isLast ? `${what} ${ending}` : what,
          tree: () => (isLast && tree ? [tree.root] : []),
          current: null,
          tableCell: null,
          rows: i + 1,
        };
      }),
      details: [{ title: 'Grammar in Chomsky normal form', lines: cnf.productions.map(ruleText) }],
    };
  };
}

/** Follows the first way in every cell; another way in one of them is another tree. */
function firstTree(
  cnf: GrammarData,
  { tokens, table }: CYKResult,
): { root: ParseTreeNode; isAmbiguous: boolean } {
  let count = 0;
  let isAmbiguous = false;
  const node = (label: string, children: ParseTreeNode[]): ParseTreeNode => ({
    id: `n${(count++).toString()}`,
    label,
    children,
  });
  const build = (variable: string, at: number, length: number): ParseTreeNode => {
    if (length < 2) return node(variable, [node(length === 0 ? 'ε' : tokens[at], [])]);
    const ways = table[length - 1][at].backPointers.filter((b) => b.variable === variable);
    if (ways.length > 1) isAmbiguous = true;
    const [{ split, leftVar, rightVar }] = ways;
    return node(variable, [build(leftVar, at, split), build(rightVar, at + split, length - split)]);
  };
  const root = build(cnf.startVariable, 0, tokens.length);
  return { root, isAmbiguous };
}
