import type { FaDocument, RegexDocument } from '../../types/document';
import { automatonToGNFA, type GNFA } from '../GNFA';
import { createDocument } from '../model/edit';
import { starRegex } from '../regexFormatter';
import { indexedGraph, requireRunnable } from './prepare';
import { step, type Conversion, type ConversionStep } from './steps';

const MAX_LENGTH = 20_000;
/** Longer expressions are cut in the list of a step; the result is always whole. */
const SHOWN = 400;

/** State elimination, one removed state in each step. */
export function automatonToRegex(doc: FaDocument): Conversion {
  const problem = requireRunnable(doc);
  if (problem !== null) return { ok: false, reason: problem };
  const { nodes, edges } = indexedGraph(doc);
  const gnfa = automatonToGNFA(nodes, edges);
  const taken = new Set(doc.states.map((s) => s.name));
  const free = (name: string): string => (taken.has(name) ? free(`new ${name}`) : name);
  const names = new Map([
    ...doc.states.map((s, i): [string, string] => [i.toString(), s.name]),
    [gnfa.startState, free('start')],
    [gnfa.acceptState, free('end')],
  ]);
  const name = (id: string): string => names.get(id) ?? '';

  const base = createDocument('regex', {
    name: `${doc.name} as expression`,
  }) as RegexDocument;
  const steps: ConversionStep[] = [
    step(
      `Two new states are added: ${name(gnfa.startState)} leads to the initial state, and every accepting state leads to ${name(gnfa.acceptState)}. The others are removed one by one, first those with the fewest ways through them.`,
      { text: expressions(gnfa, name) },
    ),
  ];
  for (let next = gnfa.nextToEliminate(); next !== null; next = gnfa.nextToEliminate()) {
    const loop = gnfa.getTransitions().find((t) => t.from === next && t.to === next);
    const others = gnfa.getTransitions().filter((t) => (t.from === next) !== (t.to === next));
    const isPassed = others.some((t) => t.to === next) && others.some((t) => t.from === next);
    gnfa.eliminateState(next);
    if (gnfa.getTransitions().some((t) => t.expression.length > MAX_LENGTH)) {
      return {
        ok: false,
        reason:
          'The expression would be longer than 20,000 characters. Minimising the automaton first can make it shorter.',
      };
    }
    const isLast = gnfa.nextToEliminate() === null;
    const result = { ...base, expression: gnfa.getFinalRegex() };
    const around = loop
      ? `, around ${name(next)} as often as you like (${cut(starRegex(loop.expression))}),`
      : '';
    const ending =
      result.expression === '∅'
        ? ' Nothing leads from the start to the end, so no word is accepted: ∅.'
        : ' Only the way from the start to the end is left. That is the result.';
    steps.push(
      step(
        `${name(next)} is removed. ${isPassed ? `Every way through it becomes one expression: into ${name(next)}${around || ' and'} out again.` : 'No way leads through it, so nothing else changes.'}${isLast ? ending : ''}`,
        {
          text: expressions(gnfa, name),
          sourceMarks: new Map([[doc.states[Number(next)].id, 'active']]),
          result: isLast ? result : null,
        },
      ),
    );
  }
  const { result } = steps[steps.length - 1];
  if (!result) return { ok: false, reason: 'Draw a state first.' };
  return { ok: true, source: doc, steps: steps.map((s) => () => s), result };
}

const cut = (text: string): string => (text.length > SHOWN ? `${text.slice(0, SHOWN)}…` : text);

function expressions(gnfa: GNFA, name: (id: string) => string): string {
  return gnfa
    .getTransitions()
    .map(({ from, to, expression }) => `${name(from)} to ${name(to)}: ${cut(expression)}`)
    .join('\n');
}
