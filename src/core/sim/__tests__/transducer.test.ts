import { describe, expect, it } from 'vitest';
import { rng, wordsUpTo } from '../../../__tests__/helpers/random';
import type { MealyMachine } from '../../transducers/MealyMachine';
import type { State } from '../../../types/automata';
import type { MealyTransition } from '../../../types/transducers';
import { mealyToMoore, mooreToMealy } from '../../conversions/transducerConversions';
import { createSimulation, runToEnd } from '../engine';
import { machine } from '../../../__tests__/helpers/machine';

type MealyData = ReturnType<MealyMachine['getData']>;

const inverter = machine('mealy', '>q0', ['q0 q0 0/1, 1/0']);
const complement = machine('mealy', '>q0 q1', ['q0 q0 0/0', 'q0 q1 1/1', 'q1 q1 0/1, 1/0']);
const mod3 = machine('moore', '>q0/0 q1/1 q2/2', [
  'q0 q0 0',
  'q0 q1 1',
  'q1 q2 0',
  'q1 q0 1',
  'q2 q1 0',
  'q2 q2 1',
]);

describe('Mealy machines', () => {
  it('write one output for each move', () => {
    expect(runToEnd(createSimulation(inverter, '0110'))).toMatchObject({
      outcome: 'accepted',
      output: '1001',
      steps: 4,
      reason: 'The input is read. The output is 1001.',
    });
    expect(runToEnd(createSimulation(complement, '0011')).output).toBe('0010');
    const sim = createSimulation(inverter, '01');
    expect(sim.steps()[0].configurations[0].output).toBe('');
    expect(sim.next()?.configurations[0]).toMatchObject({ output: '1', position: 1 });
  });

  it('keep the output when a transition is missing', () => {
    const sim = createSimulation(inverter, '02');
    expect(runToEnd(sim)).toMatchObject({
      outcome: 'rejected',
      output: '1',
      reason: 'q0 has no transition for 2. The output so far is 1.',
    });
    expect(sim.steps()).toHaveLength(2);
    expect(runToEnd(createSimulation(inverter, '2')).reason).toBe(
      'q0 has no transition for 2. The output so far is ε.',
    );
  });

  it('can write nothing or several letters', () => {
    const doc = machine('mealy', '>q0', ['q0 q0 a/ε, b/xy']);
    expect(runToEnd(createSimulation(doc, 'aa')).reason).toBe(
      'The input is read. The output is ε.',
    );
    expect(runToEnd(createSimulation(doc, 'abab')).output).toBe('xyxy');
  });
});

describe('Moore machines', () => {
  it('start with the output of the initial state', () => {
    expect(runToEnd(createSimulation(mod3, '110'))).toMatchObject({
      outcome: 'accepted',
      output: '0100',
      reason: 'The input is read. The output is 0100.',
    });
    expect(runToEnd(createSimulation(mod3, ''))).toMatchObject({ output: '0', steps: 0 });
  });

  it('keep the output when a transition is missing', () => {
    expect(
      runToEnd(createSimulation(machine('moore', '>q0/x q1/x', ['q0 q1 a']), 'aa')),
    ).toMatchObject({
      outcome: 'rejected',
      reason: 'q1 has no transition for a. The output so far is xx.',
    });
  });
});

describe('conversions between them', () => {
  /** Runs converted data on the new engine. */
  function output(
    kind: 'mealy' | 'moore',
    data: {
      states: Map<string, State & { outputSymbol?: string }>;
      transitions: (Omit<MealyTransition, 'outputSymbol'> & { outputSymbol?: string })[];
      initialStateId: string;
    },
    word: string,
  ): string | undefined {
    const states = [...data.states.values()];
    const index = new Map(states.map((s, i) => [s.id, `s${i.toString()}`]));
    const doc = machine(
      kind,
      states
        .map(
          (s, i) =>
            `${s.id === data.initialStateId ? '>' : ''}s${i.toString()}${
              kind === 'moore' ? `/${s.outputSymbol ?? ''}` : ''
            }`,
        )
        .join(' '),
      data.transitions.map(
        (t) =>
          `${index.get(t.fromStateId) ?? ''} ${index.get(t.toStateId) ?? ''} ${t.inputSymbol}${
            kind === 'mealy' ? `/${t.outputSymbol ?? ''}` : ''
          }`,
      ),
    );
    return runToEnd(createSimulation(doc, word)).output;
  }

  it('keep the output of 100 random machines', () => {
    const words = wordsUpTo(['a', 'b'], 4);
    for (let seed = 1; seed <= 100; seed++) {
      const next = rng(seed);
      const ids = ['p', 'q', 'r'].slice(0, 1 + Math.floor(next() * 3));
      const mealy: MealyData = {
        states: new Map(
          ids.map((id, i) => [id, { id, name: id, isInitial: i === 0, isAccepting: false }]),
        ),
        inputAlphabet: new Set(['a', 'b']),
        outputAlphabet: new Set(['0', '1']),
        transitions: ids.flatMap((fromStateId) =>
          ['a', 'b'].map((inputSymbol) => ({
            fromStateId,
            toStateId: ids[Math.floor(next() * ids.length)],
            inputSymbol,
            outputSymbol: next() < 0.5 ? '0' : '1',
          })),
        ),
        initialStateId: 'p',
      };
      const moore = mealyToMoore(mealy);
      const back = mooreToMealy(moore);
      const first = moore.states.get(moore.initialStateId)?.outputSymbol ?? '';
      for (const word of words) {
        const expected = output('mealy', mealy, word) ?? '';
        expect(output('moore', moore, word)).toBe(first + expected);
        expect(output('mealy', back, word)).toBe(expected);
      }
    }
  });
});
