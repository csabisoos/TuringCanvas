import { describe, expect, it } from 'vitest';
import { accepts, randomNfa, rng, wordsUpTo } from '../../../__tests__/helpers/random';
import type { GraphDocument } from '../../../types/document';
import { fromLegacyGraph } from '../../model/adapters';
import { createSimulation, pathTo, runBatch, runToEnd } from '../engine';
import { machine } from '../../../__tests__/helpers/machine';

const endsInA = machine('fa', '>q0 *q1', ['q0 q0 a, b', 'q0 q1 a']);
const run = (doc: GraphDocument, input: string): string => {
  const { outcome, reason } = runToEnd(createSimulation(doc, input));
  return `${outcome}: ${reason}`;
};

describe('finite automata', () => {
  it('explain every outcome', () => {
    expect(run(endsInA, 'ba')).toBe('accepted: The input is read and q1 is an accepting state.');
    expect(run(endsInA, 'ab')).toBe(
      'rejected: The input is read, but q0 is not an accepting state.',
    );
    const line = machine('fa', '>q0 q1 q2 *q3', ['q0 q1 a', 'q0 q2 a', 'q1 q3 b']);
    expect(run(line, 'a')).toBe(
      'rejected: The input is read, but none of q1, q2 is an accepting state.',
    );
    expect(run(line, 'aa')).toBe('rejected: Every branch is stuck before the input is read.');
    expect(run(line, 'b')).toBe('rejected: No transition from q0 reads b.');
    expect(run(machine('fa', '>q0 *q1', ['q0 q1 ab']), 'aab')).toBe(
      'rejected: No transition from q0 fits the rest of the input, aab.',
    );
    expect(run(line, '')).toBe('rejected: The input is read, but q0 is not an accepting state.');
    expect(run(machine('fa', '>*q0', []), '')).toBe(
      'accepted: The input is read and q0 is an accepting state.',
    );
  });

  it('remember a branch that read everything before the others got stuck', () => {
    // The first branch reads "ab" at once and stops in q1; the second one needs longer.
    const doc = machine('fa', '>q0 q1 q2', ['q0 q1 ab', 'q0 q2 a', 'q2 q2 ε']);
    expect(run(doc, 'ab')).toBe('rejected: The input is read, but q1 is not an accepting state.');
  });

  it('put an outcome on the step that causes it', () => {
    const sim = createSimulation(endsInA, 'ba');
    expect(sim.steps()).toMatchObject([{ index: 0, outcome: null, reason: null }]);
    expect(sim.next()).toMatchObject({ index: 1, outcome: null });
    expect(sim.next()).toMatchObject({ index: 2, outcome: 'accepted' });
    expect(sim.next()).toBeNull();
    expect(sim.steps()).toHaveLength(3);
    // Stuck: the last step that still had a configuration carries the outcome.
    const stuck = createSimulation(machine('fa', '>q0 *q1', ['q0 q1 a']), 'ab');
    expect(stuck.next()).toMatchObject({ index: 1, outcome: 'rejected' });
    expect(stuck.next()).toBeNull();
  });

  it('keep parallel branches', () => {
    const sim = createSimulation(endsInA, 'aa');
    const ids = Object.fromEntries(endsInA.states.map((s) => [s.id, s.name]));
    expect(sim.next()?.configurations.map((c) => ids[c.stateId])).toEqual(['q0', 'q1']);
  });

  it('follow ε, end ε-loops and read symbols of several letters', () => {
    const doc = machine('fa', '>q0 q1 *q2', ['q0 q1 ε', 'q1 q0 ε', 'q1 q2 ab', 'q2 q2 b']);
    expect(runBatch(doc, ['ab', 'abb', '', 'a', 'aab']).map((r) => r.outcome)).toEqual([
      'accepted',
      'accepted',
      'rejected',
      'rejected',
      'rejected',
    ]);
  });

  it('reject letters they never read, also outside the basic plane', () => {
    expect(run(endsInA, 'a😀')).toBe('rejected: Every branch is stuck before the input is read.');
    const smile = machine('fa', '>q0 *q1', ['q0 q1 😀']);
    expect(run(smile, '😀')).toMatch(/^accepted/);
    expect(run(smile, '😀😀')).toBe('rejected: No transition from q1 reads 😀.');
  });

  it('need an initial state', () => {
    expect(() => createSimulation(machine('fa', 'q0', []), '')).toThrow('initial');
  });

  it('agree with an independent simulation on 200 random automata', () => {
    const words = wordsUpTo(['a', 'b'], 6);
    for (let seed = 1; seed <= 200; seed++) {
      const graph = randomNfa(rng(seed));
      const { doc } = fromLegacyGraph('fa', graph);
      const results = runBatch(doc, words);
      for (const [i, word] of words.entries()) {
        const expected = accepts(graph, word) ? 'accepted' : 'rejected';
        if (results[i].outcome !== expected) {
          throw new Error(`seed ${seed.toString()}, "${word}": ${results[i].outcome}`);
        }
      }
    }
  });

  it('give paths that follow the transitions', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const { doc } = fromLegacyGraph('fa', randomNfa(rng(seed)));
      for (const word of ['ab', 'aabb', 'babab']) {
        const { path, steps } = runToEnd(createSimulation(doc, word));
        expect(path[0]).toMatchObject({ parentId: null, transitionId: null, position: 0 });
        expect(path).toHaveLength(steps + 1);
        for (let i = 1; i < path.length; i++) {
          const move = doc.transitions.find((t) => t.id === path[i].transitionId);
          expect(move).toMatchObject({ from: path[i - 1].stateId, to: path[i].stateId });
          const read = word.slice(path[i - 1].position, path[i].position);
          expect(move?.labels.some((l) => l.read === read)).toBe(true);
        }
      }
    }
  });

  it('give the same steps one by one and at once', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const { doc } = fromLegacyGraph('fa', randomNfa(rng(seed)));
      const [slow, fast] = [createSimulation(doc, 'abba'), createSimulation(doc, 'abba')];
      while (slow.next());
      const { path } = runToEnd(fast);
      expect(fast.steps()).toEqual(slow.steps());
      expect(pathTo(slow, path[path.length - 1].id)).toEqual(path);
    }
  });
});

describe('limits', () => {
  const doc = machine('fa', '>q0 *q1', ['q0 q0 a', 'q0 q1 b']);

  it('stop without a verdict and can be raised, more than once', () => {
    const sim = createSimulation(doc, 'aaaaab', { maxSteps: 2 });
    expect(sim.next()).toMatchObject({ outcome: null });
    expect(sim.next()).toMatchObject({
      index: 2,
      outcome: 'limit',
      reason: 'The machine is still running after 2 steps. It may never stop.',
    });
    expect(sim.next()).toBeNull();
    sim.extend(2);
    expect(sim.outcome()).toBeNull();
    expect(sim.steps()[2]).toMatchObject({ outcome: null, reason: null });
    expect(runToEnd(sim)).toMatchObject({ outcome: 'limit', steps: 4 });
    sim.extend(1);
    sim.extend(1);
    expect(runToEnd(sim)).toMatchObject({ outcome: 'limit', steps: 5 });
    sim.extend(10);
    expect(runToEnd(sim)).toMatchObject({ outcome: 'accepted', steps: 6 });
    sim.extend(10);
    expect(sim.outcome()).toBe('accepted');
  });

  it('count configurations too', () => {
    const sim = createSimulation(endsInA, 'aaaaaaaa', { maxConfigurations: 5 });
    expect(runToEnd(sim)).toMatchObject({
      outcome: 'limit',
      reason: 'The machine is still running after exploring 5 configurations. It may never stop.',
    });
    sim.extend(100);
    expect(runToEnd(sim).outcome).toBe('accepted');
  });

  it('do not hide a rejection on the last allowed step', () => {
    const sim = createSimulation(doc, 'aac', { maxSteps: 2 });
    expect(runToEnd(sim).outcome).toBe('rejected');
  });
});

describe('long words', () => {
  it('never stop a machine that always ends', () => {
    const word = 'a'.repeat(50_000);
    expect(runBatch(machine('fa', '>*q0', ['q0 q0 a']), [word])[0].outcome).toBe('accepted');
  });

  it('are not kept in memory with their configurations', () => {
    const [result] = runBatch(endsInA, ['ba']);
    expect(result).toEqual({
      outcome: 'accepted',
      reason: 'The input is read and q1 is an accepting state.',
      steps: 2,
    });
    const { path } = runToEnd(createSimulation(machine('pda', '>*q0', ['q0 q0 a, Z; AZ']), 'a'));
    // No getter: a getter would keep the whole simulation.
    expect(Object.getOwnPropertyDescriptor(path[1], 'stack')).toMatchObject({ value: ['A', 'Z'] });
  });
});

describe('the empty word', () => {
  it('can be written as ε', () => {
    const sim = createSimulation(machine('fa', '>*q0', []), 'ε');
    expect(sim.input).toBe('');
    expect(runToEnd(sim).outcome).toBe('accepted');
  });
});

describe('movesAfter', () => {
  it('names the transitions of the next step, computed or not', () => {
    const doc = machine('fa', '>q0 *q1', ['q0 q0 a', 'q0 q1 a']);
    const both = doc.transitions.map((t) => t.id);
    const simulation = createSimulation(doc, 'a');
    expect(simulation.movesAfter(0).sort()).toEqual([...both].sort());
    simulation.next();
    expect(simulation.movesAfter(0).sort()).toEqual([...both].sort());
    expect(simulation.movesAfter(1)).toEqual([]);
  });
});
