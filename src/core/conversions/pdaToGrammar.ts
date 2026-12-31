import type { PdaDocument } from '../../types/document';
import type { GrammarData } from '../../types/grammar';
import { shortNames, writeDocument } from '../grammar/fromDocument';
import { removeUselessProductions } from '../grammar/GrammarTransformations';
import { toPda } from '../model/adapters';
import { normalise, triplesGrammar } from './pdaToCfg';
import { capitalLetters, requireRunnable } from './prepare';
import { list, step, type Conversion } from './steps';

const MAX_RULES = 5000;
const SHOWN = 200;

const plural = (n: number, noun: string): string =>
  `${n.toLocaleString('en-US')} ${noun}${n === 1 ? '' : 's'}`;

function rulesText({ productions }: GrammarData): string {
  const lines = productions.slice(0, SHOWN).map(({ lhs, rhs }) => `${lhs} → ${rhs.join(' ')}`);
  const more = productions.length - SHOWN;
  return [...lines, ...(more > 0 ? [`… and ${plural(more, 'more rule')}`] : [])].join('\n');
}

/** The triples construction. */
export function pdaToGrammar(doc: PdaDocument): Conversion {
  const problem = requireRunnable(doc);
  if (problem !== null) return { ok: false, reason: problem };
  const capitals = capitalLetters(doc);
  if (capitals !== null) return { ok: false, reason: capitals };
  const pda = toPda(doc);
  const normal = normalise(pda);
  const all = triplesGrammar(pda, normal, MAX_RULES);
  if (all === null) {
    return {
      ok: false,
      reason:
        'This automaton would give more than 5,000 rules. Reduce its states or stack symbols.',
    };
  }
  const useful = removeUselessProductions(all);
  const start = useful.startVariable;
  const isEmpty = useful.productions.length === 0;
  const short = shortNames(useful);
  const result = writeDocument(short, `${doc.name} as grammar`);
  const before = [...useful.variables];
  const renamed = [...short.variables].flatMap((name, i) =>
    name === before[i] ? [] : [`${name} for ${before[i]}`],
  );
  const names =
    renamed.length === 0
      ? ''
      : ` The variables get short names: ${list(renamed.length > 4 ? [...renamed.slice(0, 3), 'so on'] : renamed)}.`;
  const [from, end] = [normal.start, normal.end].map((id) => normal.names.get(id) ?? '');
  const steps = [
    step(
      `First every move is made to pop exactly one symbol and push at most two. The new state ${from} puts ${normal.bottom} under the stack, and the new state ${end} empties it. This gives ${plural(normal.moves.length, 'move')}.`,
      {
        text: normal.moves
          .slice(0, SHOWN)
          .map(
            (m) =>
              `${normal.names.get(m.from) ?? ''} to ${normal.names.get(m.to) ?? ''}: ${m.input || 'ε'}, ${m.pop}; ${m.push.join(' ') || 'ε'}`,
          )
          .join('\n'),
      },
    ),
    step(
      `The variable [p,A,q] stands for the words that lead from p to q while A disappears from the stack. Each move gives rules for it: ${plural(all.productions.length, 'rule')}.`,
      { text: rulesText(all) },
    ),
    step(
      isEmpty
        ? `The automaton accepts no word. ${start} → ${start} is a grammar that has no words either.`
        : `Rules that no word needs are left out. ${plural(useful.productions.length, 'rule')} remain${useful.productions.length === 1 ? 's' : ''}.${names}`,
      { result },
    ),
  ];
  return { ok: true, source: doc, steps: steps.map((s) => () => s), result };
}
