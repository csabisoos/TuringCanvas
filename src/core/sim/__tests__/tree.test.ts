import { describe, expect, it } from 'vitest';
import type { GraphDocument } from '../../../types/document';
import { machine } from '../../../__tests__/helpers/machine';
import { createSimulation, runToEnd } from '../engine';
import { computationTree, type TreeNode } from '../tree';

const shape = ({ configuration, children }: TreeNode): unknown =>
  children.length === 0 ? configuration.position : [configuration.position, ...children.map(shape)];

describe('computation tree', () => {
  it('is a chain for a deterministic machine', () => {
    const sim = createSimulation(machine('fa', '>q0 *q1', ['q0 q1 a']), 'a');
    runToEnd(sim);
    const { root, total } = computationTree(sim.steps());
    expect(total).toBe(2);
    expect(shape(root)).toEqual([0, 1]);
  });

  it('branches where the machine has a choice', () => {
    const doc = machine('fa', '>q0 q1 *q2', ['q0 q0 a', 'q0 q1 a', 'q1 q2 b']);
    const sim = createSimulation(doc, 'ab');
    runToEnd(sim);
    const { root } = computationTree(sim.steps());
    expect(shape(root)).toEqual([0, 1, [1, 2]]);
    expect(root.children[1].children[0].configuration.id).toBe(sim.acceptedId());
  });

  it('stops at a limit and says how many there are', () => {
    const sim = createSimulation(machine('tm', '>q0', ['q0 q0 □; 1, R']), '');
    runToEnd(sim);
    const { root, total } = computationTree(sim.steps(), 3);
    expect(total).toBe(1001);
    expect(shape(root)).toEqual([0, [0, 0]]);
  });
});

describe('the fate of a branch', () => {
  const fates = (doc: GraphDocument, input: string): string[] => {
    const sim = createSimulation(doc, input);
    runToEnd(sim);
    const names = new Map(doc.states.map((s) => [s.id, s.name]));
    return sim
      .steps()
      .flatMap((s) => s.configurations)
      .map((c) => `${names.get(c.stateId) ?? ''} ${sim.fate(c.id)}`);
  };

  it('tells a merged branch from a stuck one', () => {
    const doc = machine('fa', '>q0 q1 q2 *q3 q4', [
      'q0 q1 a',
      'q0 q2 a',
      'q0 q4 a',
      'q1 q3 b',
      'q2 q3 b',
    ]);
    expect(fates(doc, 'ab')).toEqual([
      'q0 continues',
      'q1 continues',
      'q2 merged',
      'q4 stuck',
      'q3 accepts',
    ]);
  });

  it('shows every branch that accepts, and does not judge those that could go on', () => {
    const doc = machine('fa', '>q0 *q1 *q2 q3', ['q0 q1 a', 'q0 q2 a', 'q0 q3 a', 'q3 q3 ε']);
    expect(fates(doc, 'a').slice(1)).toEqual(['q1 accepts', 'q2 accepts', 'q3 continues']);
  });

  it('is merged where a Turing machine repeats itself', () => {
    expect(fates(machine('tm', '>q0', ['q0 q0 □; □, S']), '')).toEqual(['q0 merged']);
  });
});
