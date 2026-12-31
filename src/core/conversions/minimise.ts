import type { FaDocument } from '../../types/document';
import { DFAMinimizer, TRAP_ID } from '../DFAMinimizer';
import { freshName } from '../grammar/Grammar';
import { arrange } from '../model/edit';
import { finiteAutomaton, indexedGraph, requireDfa, splitLongReads, splitNote } from './prepare';
import { list, setText, step, type Conversion, type ConversionStep, type Mark } from './steps';

/** Joins the states that no word tells apart, one round of splitting in each step. */
export function minimise(doc: FaDocument): Conversion {
  const source = splitLongReads(doc);
  const problem = requireDfa(source);
  if (problem !== null) return { ok: false, reason: splitNote(doc, source) + problem };
  const { nodes, edges } = indexedGraph(source);
  const { dfaData, error } = DFAMinimizer.buildDFADataFromCanvas(nodes, edges);
  if (!dfaData) return { ok: false, reason: error ?? '' };
  const minimal = DFAMinimizer.minimize(dfaData);

  const alphabet = [...dfaData.alphabet].sort();
  const trap = freshName('trap', new Set(source.states.map((s) => s.name)));
  const name = (id: string): string => (id === TRAP_ID ? trap : source.states[Number(id)].name);
  const names = (ids: Iterable<string>): string[] => [...ids].map(name);
  const delta = new Map(
    dfaData.transitions.map((t) => [JSON.stringify([t.fromStateId, t.symbol]), t.toStateId]),
  );
  const target = (id: string, letter: string): string =>
    delta.get(JSON.stringify([id, letter])) ?? TRAP_ID;

  type Groups = Set<string>[];
  const groupIn = (groups: Groups, id: string): string =>
    (groups.findIndex((g) => g.has(id)) + 1).toString();
  const tableOf = (groups: Groups): ConversionStep['table'] => ({
    caption: 'Groups, and the group each letter leads to',
    columns: ['State', 'Group', ...alphabet],
    rows: groups.flatMap((group) =>
      [...group].map((id) => [
        name(id),
        groupIn(groups, id),
        ...alphabet.map((letter) => groupIn(groups, target(id, letter))),
      ]),
    ),
    current: null,
  });

  const { unreachableStates, partitionSteps, trapAdded } = minimal;
  const [first] = partitionSteps;
  const steps: ConversionStep[] = [];
  steps.push(
    step(
      splitNote(doc, source) +
        (unreachableStates.length === 0
          ? 'Every state can be reached from the initial state.'
          : `${list(names(unreachableStates))} cannot be reached from the initial state, so ${unreachableStates.length === 1 ? 'it is' : 'they are'} left out.`) +
        (trapAdded ? ` Missing transitions count as moves to ${trap}, which never accepts.` : ''),
      {
        sourceMarks: new Map(unreachableStates.map((id) => [source.states[Number(id)].id, 'next'])),
      },
    ),
  );
  const acceptingFirst = first.findIndex((g) =>
    [...g].some((id) => id !== TRAP_ID && source.states[Number(id)].accepting),
  );
  steps.push(
    step(
      first.length === 1
        ? `${acceptingFirst === 0 ? 'Every state accepts' : 'No state accepts'}, so all of them are in one group.`
        : `The empty word tells accepting states from the others: ${setText(names(first[acceptingFirst]))} and ${setText(names(first[1 - acceptingFirst]))}.`,
      { table: tableOf(first) },
    ),
  );
  for (const [round, groups] of partitionSteps.slice(1).entries()) {
    const before = partitionSteps[round];
    const marks = new Map<string, Mark>();
    const reasons = before.flatMap((group) => {
      const [a] = group;
      const b = [...group].find((id) => groupIn(groups, id) !== groupIn(groups, a));
      if (b === undefined) return [];
      const letter =
        alphabet.find((l) => groupIn(before, target(a, l)) !== groupIn(before, target(b, l))) ?? '';
      const goes = (id: string): string =>
        `${name(id)} goes to group ${groupIn(before, target(id, letter))}`;
      for (const id of [a, b]) {
        if (id === TRAP_ID) continue;
        const from = source.states[Number(id)].id;
        marks.set(from, 'active');
        const used = source.transitions.find(
          (t) => t.from === from && t.labels.some((l) => l.read === letter),
        );
        if (used) marks.set(used.id, 'used');
      }
      return [`On ${letter}, ${goes(a)} but ${goes(b)}. So ${setText(names(group))} splits.`];
    });
    const more = reasons.length - 3;
    steps.push(
      step(
        reasons.slice(0, 3).join(' ') +
          (more > 0 ? ` In the same way ${more.toString()} more split.` : ''),
        { table: tableOf(before), sourceMarks: marks },
      ),
    );
  }

  const last = partitionSteps[partitionSteps.length - 1];
  const isInitial = (id: string): boolean => id !== TRAP_ID && source.states[Number(id)].initial;
  const kept = last.filter((group) => !group.has(TRAP_ID) || [...group].some(isInitial));
  const taken = new Set<string>();
  const states = [...minimal.minimalDFA.data.states.values()].map((s, i) => {
    const joined = freshName(names([...kept[i]].filter((id) => id !== TRAP_ID)).join(','), taken);
    taken.add(joined);
    return { id: s.id, name: joined, x: 0, y: 0, initial: s.isInitial, accepting: s.isAccepting };
  });
  const moves = minimal.minimalDFA.data.transitions.map((t) => ({
    from: t.fromStateId,
    to: t.toStateId,
    read: t.symbol,
  }));
  const result = arrange(finiteAutomaton(`${doc.name}, minimal`, states, moves), 'hierarchical');
  const dead = last
    .filter((group) => !kept.includes(group))
    .flatMap((group) => names([...group].filter((id) => id !== TRAP_ID)));
  const size = states.length.toString();
  steps.push(
    step(
      `No group splits any more, so each group becomes one state: ${size} instead of ${source.states.length.toString()}.` +
        (dead.length > 0
          ? ` But ${list(dead)} can never lead to an accepting state, so ${dead.length === 1 ? 'it is left out like a missing transition' : 'they are left out like missing transitions'}.`
          : ''),
      { table: tableOf(last), result },
    ),
  );
  return { ok: true, source, steps: steps.map((s) => () => s), result };
}
