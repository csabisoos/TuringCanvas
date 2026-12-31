import type { FaDocument } from '../../types/document';
import { freshName } from '../grammar/Grammar';
import { finiteAutomaton, requireDfa, splitLongReads, splitNote } from './prepare';
import { step, type Conversion, type ConversionStep, type Mark } from './steps';

/** Gives every missing transition a trap state to go to. */
export function completeDfa(doc: FaDocument): Conversion {
  const source = splitLongReads(doc);
  const problem = requireDfa(source);
  if (problem !== null) return { ok: false, reason: problem };
  const moves = source.transitions.flatMap((t) =>
    t.labels.map(({ read }) => ({ from: t.from, to: t.to, read })),
  );
  const alphabet = [...new Set(moves.map((m) => m.read))].sort();
  const known = new Set(moves.map((m) => JSON.stringify([m.from, m.read])));
  const missing = source.states.flatMap(({ id, name }) =>
    alphabet
      .filter((read) => !known.has(JSON.stringify([id, read])))
      .map((read) => ({ from: id, name, read })),
  );
  if (missing.length === 0) return { ok: false, reason: 'No transition is missing.' };

  const name = freshName('trap', new Set(source.states.map((s) => s.name)));
  const id = freshName('trap', new Set(source.states.map((s) => s.id)));
  const xs = source.states.map((s) => s.x);
  const trap = {
    id,
    name,
    x: Math.round((Math.min(...xs) + Math.max(...xs)) / 2),
    y: Math.max(...source.states.map((s) => s.y)) + 170,
    initial: false,
    accepting: false,
  };
  const result = finiteAutomaton(
    `${doc.name}, complete`,
    [...source.states, trap],
    [
      ...moves,
      ...missing.map(({ from, read }) => ({ from, to: id, read })),
      ...alphabet.map((read) => ({ from: id, to: id, read })),
    ],
  );
  const used = result.transitions.filter((t) => t.to === id);
  const [{ name: first, read }] = missing;
  const more = missing.length - 1;
  const others =
    more === 0
      ? ''
      : `, and ${more.toString()} more transition${more === 1 ? ' is' : 's are'} missing`;
  return {
    ok: true,
    source,
    steps: [
      (): ConversionStep =>
        step(
          `${splitNote(doc, source)}${first} has no move on ${read}${others}. They all lead to the new state ${name}. It does not accept, and every letter leads back to it, so the language stays the same.`,
          {
            result,
            sourceMarks: new Map(missing.map((m) => [m.from, 'active'])),
            resultMarks: new Map<string, Mark>([
              [id, 'next'],
              ...used.map((t): [string, Mark] => [t.id, 'used']),
            ]),
          },
        ),
    ],
    result,
  };
}
