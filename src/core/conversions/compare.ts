import type { DFAData } from '../../types/automata';
import type { FaDocument, RegexDocument } from '../../types/document';
import { checkEquivalence } from '../automataEquivalence';
import { DFAMinimizer } from '../DFAMinimizer';
import {
  completePowerset,
  initPowersetStep,
  powersetToVisualGraph,
  SUBSET_LIMIT_MESSAGE,
} from '../powersetStepEngine';
import { parseRegex, RegexSyntaxError } from '../regex/RegexParser';
import { ThompsonCompiler } from '../regex/ThompsonCompiler';
import { indexedGraph, requireRunnable, splitLongReads } from './prepare';

export type Comparison =
  { same: true } | { same: false; word: string; acceptedByFirst: boolean } | { error: string };

/** Whether both accept the same words; if not, a shortest word that shows it. */
export function compareLanguages(
  a: FaDocument | RegexDocument,
  b: FaDocument | RegexDocument,
): Comparison {
  const [first, second] = [toDfa(a), toDfa(b)];
  if (typeof first === 'string') return { error: `${a.name}: ${first}` };
  if (typeof second === 'string') return { error: `${b.name}: ${second}` };
  const { counterexample } = checkEquivalence(first, second);
  if (counterexample === null) return { same: true };
  let state = [...first.states.values()].find((s) => s.isInitial)?.id;
  for (const letter of Array.from(counterexample)) {
    state = first.transitions.find(
      (t) => t.fromStateId === state && t.symbol === letter,
    )?.toStateId;
  }
  const acceptedByFirst = state !== undefined && (first.states.get(state)?.isAccepting ?? false);
  return { same: false, word: counterexample, acceptedByFirst };
}

/** A text says why it is not possible. */
function toDfa(doc: FaDocument | RegexDocument): DFAData | string {
  let graph;
  if (doc.kind === 'regex') {
    try {
      graph = ThompsonCompiler.compile(parseRegex(doc.expression));
    } catch (error) {
      if (error instanceof RegexSyntaxError) return error.message;
      throw error;
    }
  } else {
    const problem = requireRunnable(doc);
    if (problem !== null) return problem;
    graph = indexedGraph(splitLongReads(doc));
  }
  const done = completePowerset(
    initPowersetStep(graph.nodes, graph.edges),
    graph.nodes,
    graph.edges,
  );
  if (done.limitReached) return SUBSET_LIMIT_MESSAGE;
  const dfa = powersetToVisualGraph(done);
  const { dfaData, error } = DFAMinimizer.buildDFADataFromCanvas(dfa.nodes, dfa.edges);
  return dfaData ?? error ?? '';
}
