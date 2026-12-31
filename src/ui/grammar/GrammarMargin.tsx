import { useDeferredValue, useMemo, type ReactElement, type ReactNode } from 'react';
import { facts } from '../../core/grammar/fromDocument';
import type { GrammarData } from '../../types/grammar';
import { Icon } from '../components/Icon';

const set = (symbols: Iterable<string>): string => {
  const all = [...symbols];
  return all.length === 0 ? '∅' : `{${all.join(', ')}}`;
};

/** The grammar as a definition, and what is known about it. */
export function GrammarMargin({
  grammar,
  hasErrors,
}: {
  grammar: GrammarData | null;
  hasErrors: boolean;
}): ReactElement {
  // Typing goes first; the tables behind these facts can wait.
  const settled = useDeferredValue(grammar);
  const known = useMemo(() => (settled ? facts(settled) : []), [settled]);
  return (
    <>
      <h2 className="font-math text-2xl font-semibold">Grammar</h2>
      {grammar ? (
        <>
          <dl className="mt-4 grid grid-cols-[38px_1fr] font-math text-xl leading-[1.75]">
            <Row name="G">
              = (<i>V</i>, <i>T</i>, <i>P</i>, <i>{grammar.startVariable}</i>)
            </Row>
            <Row name="V">= {set(grammar.variables)}</Row>
            <Row name="T">= {set(grammar.terminals)}</Row>
          </dl>
          <ul className="mt-5 flex flex-col gap-1.5">
            {known.map(({ ok, text }) => (
              <li key={text} className="flex gap-2">
                <Icon
                  name={ok ? 'check' : 'alert'}
                  className={`mt-0.5 ${ok ? 'text-ok' : 'text-warn'}`}
                />
                <span className="min-w-0 wrap-anywhere">{text}</span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="mt-4 text-soft">
          {hasErrors
            ? 'The definition appears here when every rule is complete.'
            : 'Write a rule, for example S → aSb. The first variable is the start symbol.'}
        </p>
      )}
    </>
  );
}

function Row({ name, children }: { name: string; children: ReactNode }): ReactElement {
  return (
    <>
      <dt>
        <i>{name}</i>
      </dt>
      <dd className="max-h-40 overflow-y-auto wrap-anywhere">{children}</dd>
    </>
  );
}
