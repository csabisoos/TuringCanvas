import type { MealyDocument, MealyLabel, MooreDocument, MooreLabel } from '../../types/document';
import type { Family, Node } from './engine';
import { initialStateId, moves, startsAt, stateNames } from './shared';

interface TransducerNode extends Node {
  output: string;
}

export function transducerFamily(
  doc: MealyDocument | MooreDocument,
  input: string[],
): Family<TransducerNode> {
  const name = stateNames(doc);
  const outputs = new Map(doc.states.map((s) => [s.id, s.output ?? '']));
  /** What a Moore machine writes on entering a state. */
  const entering = (stateId: string): string =>
    doc.kind === 'moore' ? (outputs.get(stateId) ?? '') : '';
  const from = moves<MealyLabel | MooreLabel, { read: string[]; write: string }>(
    doc.transitions,
    (label) => ({ read: Array.from(label.read), write: 'write' in label ? label.write : '' }),
  );
  const node = (stateId: string, position: number, output: string): TransducerNode => ({
    stateId,
    position,
    output,
    key: `${stateId}|${position.toString()}`,
  });
  return {
    start: (): TransducerNode => {
      const stateId = initialStateId(doc);
      return node(stateId, 0, entering(stateId));
    },
    successors: ({ stateId, position, output }) =>
      from(stateId)
        .filter(({ read }) => startsAt(input, position, read))
        .map(({ transitionId, to, read, write }) => ({
          transitionId,
          node: node(to, position + read.length, output + write + entering(to)),
        })),
    accepted: ({ position }) => position === input.length,
    view: ({ output }) => ({ output }),
    result: ({ output }) => ({ output }),
    acceptReason: ({ output }) => `The input is read. The output is ${output || 'ε'}.`,
    rejectReason: (_all, [{ stateId, position, output }]) =>
      `${name(stateId)} has no transition for ${input[position]}. ` +
      `The output so far is ${output || 'ε'}.`,
  };
}
