import type { DocState, FaDocument } from '../../types/document';
import { arrange } from '../model/edit';
import { completePowerset, initPowersetStep, SUBSET_LIMIT_MESSAGE } from '../powersetStepEngine';
import {
  finiteAutomaton,
  indexedGraph,
  requireRunnable,
  splitLongReads,
  splitNote,
  transitionsOf,
} from './prepare';
import { list, setText, step, type Conversion, type ConversionStep, type Mark } from './steps';

/** A, B, …, Z, A1, B1, … */
function letterName(index: number): string {
  const round = Math.floor(index / 26);
  return String.fromCharCode(65 + (index % 26)) + (round === 0 ? '' : round.toString());
}

/** The first way to name the sets that uses no name of a state. */
function namesFor(taken: ReadonlySet<string>): (index: number) => string {
  if (!Array.from(taken).some((name) => /^[A-Z]\d*$/.test(name))) return letterName;
  const prefix = ['D', 'S', 'X'].find((p) => !Array.from(taken).some((name) => name.startsWith(p)));
  return (index) => `${prefix ?? 'Set'}${index.toString()}`;
}

/** The subset construction, one move of one set in each step. */
export function nfaToDfa(doc: FaDocument): Conversion {
  const problem = requireRunnable(doc);
  if (problem !== null) return { ok: false, reason: problem };
  const source = splitLongReads(doc);
  const { nodes, edges } = indexedGraph(source);
  const done = completePowerset(initPowersetStep(nodes, edges), nodes, edges);
  if (done.limitReached) return { ok: false, reason: SUBSET_LIMIT_MESSAGE };

  const alphabet = [...done.alphabet].sort();
  /** The states of the source in each set, by the key of the set. */
  const sets = new Map(
    [...done.discoveredSubsets].map(([key, subset]) => [
      key,
      [...subset].map(Number).sort((a, b) => a - b),
    ]),
  );
  // The table is filled row by row, so the moves of a set are sorted like the columns.
  const order = new Map([...sets.keys()].map((key, i) => [key, i]));
  const at = (key: string): number => order.get(key) ?? 0;
  const moves = [...done.transitions].sort(
    (a, b) => at(a.fromKey) - at(b.fromKey) || (a.symbol < b.symbol ? -1 : 1),
  );
  // Named in the order in which the steps find them.
  const found = [done.initialKey];
  const foundAt = new Map([[done.initialKey, 0]]);
  moves.forEach(({ toKey }, i) => {
    if (foundAt.has(toKey)) return;
    foundAt.set(toKey, i + 1);
    found.push(toKey);
  });
  const setName = namesFor(new Set(source.states.map((s) => s.name)));
  const nameOf = new Map(found.map((key, i) => [key, setName(i)]));
  const name = (key: string): string => nameOf.get(key) ?? '';
  const members = (key: string): string[] =>
    (sets.get(key) ?? []).map((i) => source.states[i].name);

  const states = found.map((key, i): DocState => ({
    id: name(key),
    name: name(key),
    x: 0,
    y: 0,
    initial: i === 0,
    accepting: done.acceptingKeys.has(key),
  }));
  const reads = moves.map((m) => ({ from: name(m.fromKey), to: name(m.toKey), read: m.symbol }));
  const result = arrange(finiteAutomaton(`${doc.name} as DFA`, states, reads), 'hierarchical');

  const verdict = (key: string): string => {
    const accepting = (sets.get(key) ?? []).filter((i) => source.states[i].accepting);
    return accepting.length === 0
      ? ''
      : ` It contains ${source.states[accepting[0]].name}, so it accepts.`;
  };
  const ending =
    states.length === 1
      ? ' That is all: the DFA has 1 state.'
      : ` That is all: the DFA has ${states.length.toLocaleString('en-US')} states.`;

  const stepAt = (index: number): ConversionStep => {
    const known = found.filter((key) => (foundAt.get(key) ?? 0) <= index);
    const move = index === 0 ? null : moves[index - 1];
    const isLast = index === moves.length;
    const rows = known.map((key) => {
      const first = at(key) * alphabet.length;
      const mark = `${key === done.initialKey ? '→ ' : ''}${done.acceptingKeys.has(key) ? '* ' : ''}`;
      return [
        `${mark}${name(key)} = ${setText(members(key))}`,
        ...alphabet.map((_, i) => (first + i < index ? name(moves[first + i].toKey) : '?')),
      ];
    });
    const sourceMarks = new Map<string, Mark>();
    const goes: string[] = [];
    if (move) {
      const from = sets.get(move.fromKey) ?? [];
      for (const i of sets.get(move.toKey) ?? []) sourceMarks.set(source.states[i].id, 'next');
      for (const i of from) {
        const { id, name: stateName } = source.states[i];
        sourceMarks.set(id, 'active');
        const used = source.transitions.filter(
          (t) => t.from === id && t.labels.some((l) => l.read === move.symbol),
        );
        for (const t of used) sourceMarks.set(t.id, 'used');
        const targets = used.map((t) => source.states.find((s) => s.id === t.to)?.name ?? '');
        if (targets.length > 0) goes.push(`${stateName} goes to ${list(targets)}`);
      }
    } else {
      for (const i of sets.get(done.initialKey) ?? []) {
        sourceMarks.set(source.states[i].id, 'active');
      }
    }
    return step(move ? explain(index, goes) : splitNote(doc, source) + start(isLast), {
      result: isLast
        ? result
        : {
            ...result,
            states: result.states.slice(0, known.length),
            transitions: transitionsOf(reads.slice(0, index)),
          },
      sourceMarks,
      resultMarks: move
        ? new Map<string, Mark>([
            [name(move.toKey), 'next'],
            [name(move.fromKey), 'active'],
            [JSON.stringify([name(move.fromKey), name(move.toKey)]), 'used'],
          ])
        : new Map([[name(done.initialKey), 'active']]),
      table: {
        caption: 'Sets of NFA states',
        columns: ['δ', ...alphabet],
        rows,
        current: move
          ? { row: at(move.fromKey), column: alphabet.indexOf(move.symbol) + 1 }
          : { row: 0, column: null },
      },
    });
  };

  const start = (isLast: boolean): string => {
    const names = members(done.initialKey);
    const what =
      names.length === 1
        ? ', the initial state.'
        : ': the initial state and what ε reaches from it.';
    return `The DFA starts in ${name(done.initialKey)} = ${setText(names)}${what}${verdict(done.initialKey)}${isLast ? ending : ''}`;
  };

  const explain = (index: number, goes: string[]): string => {
    const { fromKey, symbol, toKey } = moves[index - 1];
    const shown = goes.length > 5 ? [...goes.slice(0, 5), 'so on'] : goes;
    const direct = new Set(
      (sets.get(fromKey) ?? []).flatMap((i) =>
        source.transitions
          .filter((t) => t.from === source.states[i].id && t.labels.some((l) => l.read === symbol))
          .map((t) => t.to),
      ),
    );
    const viaEpsilon = (sets.get(toKey)?.length ?? 0) > direct.size;
    const reading =
      goes.length === 0
        ? 'no state has a move, so the set is empty.'
        : `${list(shown)}.${viaEpsilon ? ` With ε that makes ${setText(members(toKey))}.` : ''}`;
    const isNew = foundAt.get(toKey) === index;
    const target = isNew
      ? ` The new set is ${name(toKey)}.${goes.length === 0 ? ' It never accepts.' : verdict(toKey)}`
      : ` That is ${name(toKey)} again.`;
    return `From ${name(fromKey)} on ${symbol}: ${reading}${target}${index === moves.length ? ending : ''}`;
  };

  return {
    ok: true,
    source,
    steps: Array.from({ length: moves.length + 1 }, (_, i) => () => stepAt(i)),
    result,
  };
}
