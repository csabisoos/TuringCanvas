import { useCallback, useEffect, useMemo, useRef, type ReactElement } from 'react';
import type { Method, Parse, ParseStep } from '../../core/grammar/parseSteps';
import { MarginButton } from '../editor/Margin';
import { ResultBox } from '../run/ResultBar';
import { StepButtons } from '../run/StepButtons';
import { ParseTable } from './ParseTable';
import { ParseTree } from './ParseTree';
import type { ParseSession } from './useParse';

export const METHODS: Record<Method, string> = { ll1: 'LL(1)', slr1: 'SLR(1)', cyk: 'CYK' };
const TITLES = {
  accepted: 'Accepted',
  rejected: 'Rejected',
  conflict: 'Conflict',
  limit: 'No result',
};
/** More rows than these are not drawn at once. */
const MAX_STEPS = 60;
const MAX_LINES = 300;

const configuration = ({ stack, unread }: ParseStep, index: number): string =>
  unread === '' ? `Length ${(index + 1).toString()}` : `(${stack}, ${unread})`;

export function ParseTab({ session }: { session: ParseSession }): ReactElement {
  const { method, setMethod, input, setInput, parse, shown } = session;
  const step = parse?.steps[shown];
  const tree = useMemo(() => step?.tree() ?? [], [step]);
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <label className="flex items-center gap-3">
          Method
          <select
            value={method}
            onChange={({ target }) => {
              setMethod(target.value as Method);
            }}
            className="h-10 rounded border border-edge bg-paper px-3 text-ink pointer-coarse:h-11"
          >
            {Object.entries(METHODS).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 items-center gap-3">
          Input
          <input
            value={input}
            placeholder="ε"
            spellCheck={false}
            autoComplete="off"
            autoCapitalize="off"
            onChange={({ target }) => {
              setInput(target.value);
            }}
            className="h-10 w-50 min-w-0 rounded border border-edge bg-paper px-3 font-math text-xl placeholder:text-soft pointer-coarse:h-11"
          />
        </label>
      </div>
      {parse && step && (
        <>
          <p className="mt-4 wrap-anywhere min-[1100px]:hidden">
            <span className="font-math text-xl">{configuration(step, shown)}</span>
            <span className="block text-soft">{step.action}</span>
          </p>
          <div className="mt-7 grid grid-cols-[repeat(auto-fit,minmax(min(100%,400px),1fr))] gap-x-10 gap-y-8">
            <section className="min-w-0">
              <h2 className="mb-3 font-bold">Parse table</h2>
              <ParseTable table={parse.table} cell={step.tableCell} filled={step.rows} />
            </section>
            <section className="min-w-0">
              <h2 className="mb-3 font-bold">Parse tree</h2>
              {tree.length > 0 ? (
                <ParseTree roots={tree} current={step.current} />
              ) : (
                <p className="text-soft">
                  {method === 'cyk' && shown === parse.steps.length - 1
                    ? 'There is no tree, because the grammar does not derive this input.'
                    : 'The tree appears here as soon as a part of it is known.'}
                </p>
              )}
            </section>
          </div>
          <div className="mt-6 flex flex-col gap-2">
            {parse.details.map(({ title, lines }) => (
              <details key={title}>
                <summary className="min-h-10 w-fit cursor-pointer rounded px-1 py-2 font-bold pointer-coarse:min-h-11">
                  {title}
                </summary>
                <ul className="font-math text-lg leading-relaxed">
                  {lines.slice(0, MAX_LINES).map((line, i) => (
                    <li key={i} className="wrap-anywhere">
                      {line}
                    </li>
                  ))}
                  {lines.length > MAX_LINES && (
                    <li className="font-ui text-sm text-soft">
                      Showing the first {MAX_LINES} of {lines.length.toLocaleString('en-US')} lines
                    </li>
                  )}
                </ul>
              </details>
            ))}
          </div>
        </>
      )}
    </>
  );
}

/** The configurations up to the step on screen, and what follows. */
export function ParseMargin({
  session: { method, shown, show },
  parse: { steps },
}: {
  session: ParseSession;
  parse: Parse;
}): ReactElement {
  const now = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    now.current?.scrollIntoView({ block: 'nearest' });
  }, [shown]);
  const start = Math.max(0, shown - MAX_STEPS);
  const last = (steps.length - 1).toLocaleString('en-US');
  return (
    <>
      <h2 className="font-math text-2xl font-semibold">{METHODS[method]} parse</h2>
      <ol aria-label="Steps" start={start} className="-mx-7 mt-3 font-math text-xl">
        {start > 0 && <li className="px-7 pl-16.5 text-soft">…</li>}
        {steps.slice(start, shown + 1).map((step, i) => {
          const index = start + i;
          const isNow = index === shown;
          return (
            <li key={index} aria-current={isNow ? 'step' : undefined}>
              <button
                type="button"
                ref={isNow ? now : undefined}
                onClick={() => {
                  show(index);
                }}
                className={`flex min-h-9.5 w-full cursor-pointer items-center gap-3 px-7 py-1 text-left -outline-offset-3 pointer-coarse:min-h-11 ${isNow ? 'bg-spot font-semibold text-on-spot' : 'hover:bg-wash'}`}
              >
                <span className="w-5.5 flex-none text-right">
                  {index > 0 && step.unread !== '' && '⊢'}
                </span>
                <span className="line-clamp-3 min-w-0 wrap-anywhere">
                  {configuration(step, index)}
                </span>
                {isNow && (
                  <span className="ml-auto flex-none font-ui text-sm font-normal">
                    step {index.toLocaleString('en-US')} of {last}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ol>
      {steps.length > 0 && (
        <p className="mt-4 text-[15px] text-soft wrap-anywhere">
          {method !== 'cyk' && 'Stack first, then unread input. '}
          {shown < steps.length - 1 && method !== 'cyk' && 'Next: '}
          {steps[shown].action}
        </p>
      )}
    </>
  );
}

export function ParseControls({
  session: { shown, show, isPlaying, setPlaying },
  parse: { outcome, reason, steps },
}: {
  session: ParseSession;
  parse: Parse;
}): ReactElement {
  const last = steps.length - 1;
  const isOver = shown >= last;
  const start = useCallback(() => {
    show(0);
  }, [show]);
  const back = useCallback(() => {
    show(shown - 1);
  }, [show, shown]);
  const next = useCallback(() => {
    show(shown + 1);
  }, [show, shown]);
  const skip = useCallback(() => {
    show(last);
  }, [show, last]);
  const step = steps.length > 0 ? steps[shown] : null;
  return (
    <>
      <ResultBox outcome={isOver ? outcome : null} title={TITLES[outcome]}>
        <span className="min-w-0 flex-[1_1_240px] wrap-anywhere">{reason}</span>
      </ResultBox>
      <div className="mx-6 flex-none border-t-[1.5px] border-ink pt-3.5 pb-4 max-[1099px]:mx-4 max-[699px]:mx-3">
        <StepButtons
          isFirst={shown === 0}
          isOver={isOver}
          isPlaying={isPlaying}
          onStart={start}
          onBack={back}
          onNext={next}
          onPlay={setPlaying}
          onSkip={skip}
        >
          <MarginButton>Steps</MarginButton>
        </StepButtons>
        <p aria-live="polite" className="sr-only">
          {step &&
            `Step ${shown.toString()}: ${configuration(step, shown)}. ${isOver ? '' : step.action}`}
        </p>
      </div>
    </>
  );
}
