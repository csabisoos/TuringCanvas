import { createSimulation, runToEnd } from '../../core/sim/engine';
import type { State } from '../../types/automata';
import type { MealyTransition } from '../../types/transducers';
import { machine } from './machine';

/** What converted data writes; null if a transition is missing. */
export function transducerOutput(
  kind: 'mealy' | 'moore',
  data: {
    states: Map<string, State & { outputSymbol?: string }>;
    transitions: (Omit<MealyTransition, 'outputSymbol'> & { outputSymbol?: string })[];
    initialStateId: string;
  },
  word: string,
): string | null {
  const states = [...data.states.values()];
  const index = new Map(states.map((s, i) => [s.id, `s${i.toString()}`]));
  const doc = machine(
    kind,
    states
      .map((s, i) => {
        const output = kind === 'moore' ? `/${s.outputSymbol ?? ''}` : '';
        return `${s.id === data.initialStateId ? '>' : ''}s${i.toString()}${output}`;
      })
      .join(' '),
    data.transitions.map((t) => {
      const output = kind === 'mealy' ? `/${t.outputSymbol ?? ''}` : '';
      return `${index.get(t.fromStateId) ?? ''} ${index.get(t.toStateId) ?? ''} ${t.inputSymbol}${output}`;
    }),
  );
  const { outcome, output } = runToEnd(createSimulation(doc, word));
  return outcome === 'accepted' ? (output ?? '') : null;
}
