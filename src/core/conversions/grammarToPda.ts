import type { GrammarDocument, PdaDocument } from '../../types/document';
import { grammarOf, notContextFree, ruleText } from '../grammar/fromDocument';
import { fromPda } from '../model/adapters';
import { formatStack } from '../model/labels';
import { cfgToTopDownPDA } from './cfgToPda';
import { list, step, type Conversion, type Mark } from './steps';

/** The automaton that guesses a leftmost derivation on its stack. */
export function grammarToPda(doc: GrammarDocument): Conversion {
  const { grammar, errors } = grammarOf(doc);
  if (!grammar) return { ok: false, reason: errors[0]?.message ?? 'Write a rule first.' };
  const problem = notContextFree(
    grammar,
    'Only context-free grammars become a pushdown automaton.',
  );
  if (problem !== null) return { ok: false, reason: problem };
  const separator = [...grammar.variables, ...grammar.terminals].find((s) => /[,;/|]/.test(s));
  if (separator !== undefined) {
    return {
      ok: false,
      reason: `A pushdown automaton here cannot use the symbol ${separator} because it separates the parts of a label.`,
    };
  }
  const { data } = cfgToTopDownPDA(grammar);
  // The bottom of the stack is Z in every drawing here.
  const other = data.initialStackSymbol === 'Z' ? null : data.initialStackSymbol;
  const onStack = (symbols: string[]): string =>
    formatStack(symbols.map((s) => (s === 'Z' && other !== null ? other : s)));
  const drawn = fromPda(data, `${doc.name} as pushdown automaton`);
  const result: PdaDocument = {
    ...drawn,
    states: drawn.states.map((s, i) => ({ ...s, x: 100 + 300 * i, y: 300 })),
  };
  const { startVariable: start, productions, terminals } = grammar;
  const [first, loop, last] = result.states.map((s) => s.id);
  const some = productions.slice(0, 3).map((p) => {
    const push = p.rhs[0] === 'ε' ? [] : p.rhs;
    return `${ruleText(p)} gives ε, ${onStack([p.lhs])}; ${onStack(push)}`;
  });
  const [letter] = [...terminals, null];
  const marksOf = (from: string, to: string): Map<string, Mark> =>
    new Map<string, Mark>([
      [to, 'next'],
      [from, 'active'],
      ...result.transitions
        .filter((t) => t.from === from && t.to === to)
        .map((t): [string, Mark] => [t.id, 'used']),
    ]);
  const loopLabels = productions.length;
  /** The automaton with only some labels at the loop. */
  const upTo = (labels: number, hasEnd: boolean): PdaDocument => ({
    ...result,
    transitions: result.transitions.flatMap((t) => {
      if (t.to === last) return hasEnd ? [t] : [];
      if (t.from === first) return [t];
      return labels > 0 ? [{ ...t, labels: t.labels.slice(0, labels) }] : [];
    }),
  });
  const steps = [
    step(
      `q0 puts the start symbol ${start === 'Z' ? (other ?? start) : start} on the stack, above the bottom Z. From then on the stack holds what still has to be read.${other === null ? '' : ` Z is the bottom of the stack, so the Z of the grammar is written ${other} there.`}`,
      { result: upTo(0, false), resultMarks: marksOf(first, loop) },
    ),
    step(
      `A variable on top of the stack is replaced by one of its right sides, without reading: ${list(productions.length > 3 ? [...some, 'so on'] : some)}. Where a variable has several rules, the automaton tries all of them.`,
      { result: upTo(loopLabels, false), resultMarks: marksOf(loop, loop) },
    ),
    step(
      letter === null
        ? 'The grammar has no terminals, so nothing is ever read.'
        : `A terminal on top of the stack must be the next symbol of the input. It is read and leaves the stack, for example ${letter}, ${onStack([letter])}; ε.`,
      { result: upTo(Infinity, false), resultMarks: marksOf(loop, loop) },
    ),
    step(
      'When only Z is left, everything has been read as the grammar says, and q2 accepts at the end of the input.',
      { result, resultMarks: marksOf(loop, last) },
    ),
  ];
  return { ok: true, source: doc, steps: steps.map((s) => () => s), result };
}
