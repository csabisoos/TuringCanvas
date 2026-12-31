import { describe, expect, it } from 'vitest';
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
