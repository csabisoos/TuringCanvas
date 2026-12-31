import { useId, useMemo, type ReactElement } from 'react';
import { documentFromGrammar, ruleText } from '../../core/grammar/fromDocument';
import { simplifySteps, type SimplifyStep } from '../../core/grammar/simplifySteps';
import type { GrammarData } from '../../types/grammar';
import { Button } from '../components/Button';
import { openAsNewFile } from '../files';

const MAX_RULES = 200;

/** The way to Chomsky normal form, all four steps below each other. */
export function SimplifyTab({
  grammar,
  name,
}: {
  grammar: GrammarData;
  name: string;
}): ReactElement {
  const steps = useMemo(() => simplifySteps(grammar), [grammar]);
  if (typeof steps === 'string') return <p className="max-w-[65ch]">{steps}</p>;
  return (
    <ol className="max-w-[760px]">
      {steps.map((step, i) => (
        <li key={step.title} className="border-b border-line pb-6 not-first:pt-6 last:border-0">
          <Step step={step} number={i + 1} name={name} />
        </li>
      ))}
    </ol>
  );
}

function Step({
  step: { title, explanation, before, after, removed, added },
  number,
  name,
}: {
  step: SimplifyStep;
  number: number;
  name: string;
}): ReactElement {
  const id = useId();
  const gone = new Set(removed);
  const fresh = new Set(added);
  const rules = [...before.productions.map(ruleText), ...after.productions.map(ruleText)];
  const shown = [...new Set(rules)];
  return (
    <section aria-labelledby={id}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span aria-hidden="true" className="font-math text-2xl text-soft">
          {number}
        </span>
        <h2 id={id} className="mr-auto font-math text-2xl font-semibold">
          {title}
        </h2>
        <Button
          variant="outline"
          onClick={() => {
            openAsNewFile(documentFromGrammar(after, `${name}, ${title}`));
          }}
        >
          Open as new file<span className="sr-only">: {title}</span>
        </Button>
      </div>
      <p className="mt-2 max-w-[65ch] wrap-anywhere">{explanation}</p>
      <ul className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-x-6">
        {shown.slice(0, MAX_RULES).map((rule) => (
          <li key={rule} className="flex items-baseline gap-2.5 py-1 font-math text-xl">
            {gone.has(rule) ? (
              <>
                <del className="min-w-0 text-soft wrap-anywhere">{rule}</del>
                <span className="font-ui text-sm text-no">removed</span>
              </>
            ) : (
              <>
                <span className="min-w-0 wrap-anywhere">{rule}</span>
                {fresh.has(rule) && <span className="font-ui text-sm text-ok">new</span>}
              </>
            )}
          </li>
        ))}
      </ul>
      {shown.length > MAX_RULES && (
        <p className="mt-1 text-sm text-soft">
          Showing the first {MAX_RULES} of {shown.length.toLocaleString('en-US')} rules. Open the
          new file to see all.
        </p>
      )}
    </section>
  );
}
