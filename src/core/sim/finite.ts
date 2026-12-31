import type { FaDocument } from '../../types/document';
import type { Family, Node } from './engine';
import { initialStateId, moves, startsAt, stateNames } from './shared';

export function finiteFamily(doc: FaDocument, input: string[]): Family {
  const name = stateNames(doc);
  const accepting = new Set(doc.states.filter((s) => s.accepting).map((s) => s.id));
  const from = moves(doc.transitions, (label) => ({ read: Array.from(label.read) }));
  const node = (stateId: string, position: number): Node => ({
    stateId,
    position,
    key: `${stateId}|${position.toString()}`,
  });
  return {
    start: () => node(initialStateId(doc), 0),
    successors: ({ stateId, position }) =>
      from(stateId)
        .filter(({ read }) => startsAt(input, position, read))
        .map(({ transitionId, to, read }) => ({
          transitionId,
          node: node(to, position + read.length),
        })),
    accepted: ({ stateId, position }) => position === input.length && accepting.has(stateId),
    view: () => ({}),
    result: () => ({}),
    acceptReason: ({ stateId }) => `The input is read and ${name(stateId)} is an accepting state.`,
    rejectReason: (all, last, isSingle): string => {
      const finished = all.filter((n) => n.position === input.length).map((n) => name(n.stateId));
      if (finished.length === 1) {
        return `The input is read, but ${finished[0]} is not an accepting state.`;
      }
      if (finished.length > 1) {
        return `The input is read, but none of ${finished.join(', ')} is an accepting state.`;
      }
      if (!isSingle) return 'Every branch is stuck before the input is read.';
      const [{ stateId, position }] = last;
      return from(stateId).some(({ read }) => read[0] === input[position])
        ? `No transition from ${name(stateId)} fits the rest of the input, ${input.slice(position).join('')}.`
        : `No transition from ${name(stateId)} reads ${input[position]}.`;
    },
  };
}
