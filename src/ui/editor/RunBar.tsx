import { useState, type ReactElement } from 'react';
import { firstError } from '../../core/model/diagnose';
import { select, showResult, startRun, useSessionStore } from '../../store/sessionStore';
import type { GraphDocument } from '../../types/document';
import { Button } from '../components/Button';
import { Icon } from '../components/Icon';
import { MarginButton } from './Margin';

/** The input and the ways to run it. */
export function RunBar({ doc }: { doc: GraphDocument }): ReactElement {
  const input = useSessionStore((s) => s.input);
  const [hasTried, setHasTried] = useState(false);
  const isEmpty = doc.states.length === 0;
  // It goes away as soon as the drawing is right.
  const problem = hasTried && !isEmpty ? firstError(doc) : null;
  const start = (): boolean => {
    setHasTried(true);
    return startRun(input) === null;
  };
  return (
    <div className="mx-6 flex-none border-t-[1.5px] border-ink pt-3.5 pb-4 max-[1099px]:mx-4 max-[699px]:mx-3 max-[699px]:pt-2.5 max-[699px]:pb-3">
      {problem && (
        <p
          role="alert"
          className="mb-3 flex flex-wrap items-center gap-2.5 rounded bg-no-wash px-4 py-2 text-ink"
        >
          <Icon name="alert" className="text-no" />
          <span className="flex-1 basis-40">This machine cannot run yet. {problem.message}</span>
          {problem.ids.length > 0 && (
            <Button
              variant="outline"
              onClick={() => {
                select(problem.ids);
              }}
            >
              Show it
            </Button>
          )}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2.5 max-[699px]:gap-2">
        <label className="flex min-w-0 flex-[0_1_360px] items-center gap-2.5 max-[699px]:flex-1">
          <span className="max-[699px]:sr-only">Input</span>
          <input
            value={input}
            placeholder="ε"
            spellCheck={false}
            autoComplete="off"
            autoCapitalize="off"
            onChange={({ target }) => {
              useSessionStore.setState({ input: target.value });
            }}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' || isEmpty) return;
              // Else the same key would press the button that gets the focus next.
              event.preventDefault();
              start();
            }}
            className="h-10 w-full min-w-0 rounded border border-edge bg-paper px-3 font-math text-[21px] text-ink placeholder:text-soft pointer-coarse:h-11"
          />
        </label>
        <MarginButton>Definition</MarginButton>
        <div className="flex flex-wrap gap-2.5 max-[699px]:w-full max-[699px]:gap-2">
          <Button variant="primary" icon="step" disabled={isEmpty} onClick={start}>
            Step through
          </Button>
          <Button
            variant="outline"
            icon="play"
            disabled={isEmpty}
            onClick={() => {
              if (start()) showResult();
            }}
          >
            Run
          </Button>
          <Button
            variant="outline"
            icon="list"
            disabled={isEmpty}
            className="max-[699px]:[&>svg]:hidden"
            onClick={() => {
              useSessionStore.setState({ dialog: 'tests' });
            }}
          >
            Test many
          </Button>
        </div>
      </div>
    </div>
  );
}
