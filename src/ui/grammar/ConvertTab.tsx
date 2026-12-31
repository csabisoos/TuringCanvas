import type { ReactElement } from 'react';
import { useSessionStore, type ConversionName } from '../../store/sessionStore';
import { Button } from '../components/Button';

const WAYS: { name: ConversionName; title: string; text: string }[] = [
  {
    name: 'toFa',
    title: 'Finite automaton',
    text: 'For regular grammars. Each variable becomes a state, and each rule a path between two of them.',
  },
  {
    name: 'toPda',
    title: 'Pushdown automaton',
    text: 'For context-free grammars. The automaton keeps on its stack what still has to be read.',
  },
];

export function ConvertTab(): ReactElement {
  return (
    <ul className="max-w-[640px]">
      {WAYS.map(({ name, title, text }) => (
        <li key={name} className="border-b border-line pb-6 not-first:pt-6 last:border-0">
          <h2 className="font-math text-2xl font-semibold">{title}</h2>
          <p className="mt-1.5 mb-3">{text}</p>
          <Button
            variant="outline"
            icon="step"
            onClick={() => {
              useSessionStore.setState({ dialog: name });
            }}
          >
            Convert to a {title.toLowerCase()}
          </Button>
        </li>
      ))}
    </ul>
  );
}
