import { useEffect, useRef, type ReactElement } from 'react';
import {
  nextStep,
  playOn,
  previousStep,
  setPlaying,
  showResult,
  showStep,
  useSessionStore,
  useShownStep,
} from '../../store/sessionStore';
import { useSettings } from '../../store/settingsStore';
import type { GraphDocument } from '../../types/document';
import { Button } from '../components/Button';
import { MarginButton } from '../editor/Margin';
import { isForThePage } from '../shell/shortcuts';
import { ConfigurationView } from './ConfigurationView';
import { configurationText } from './configurationText';
import { Tape } from './Tape';

/** Tape and steps of a run. `isBig`: for the presentation view. */
export function RunControls({
  doc,
  isBig = false,
}: {
  doc: GraphDocument;
  isBig?: boolean;
}): ReactElement | null {
  const shown = useShownStep();
  const isPlaying = useSessionStore((s) => s.playing);
  const buttons = useRef<HTMLDivElement>(null);
  const isOver = shown?.step.outcome !== null;
  usePlayback();
  useRunKeys(isOver);

  // The button that was just used may be off now, and with it the keyboard would be lost.
  useEffect(() => {
    const { activeElement } = document;
    if (activeElement?.matches('body, :disabled') !== false) {
      buttons.current?.querySelector<HTMLElement>(isOver ? '[data-back]' : '[data-next]')?.focus();
    }
  }, [isOver]);

  if (!shown) return null;
  const { step, configuration, input } = shown;
  const { tapes, output, position } = configuration;
  const unread = input.slice(position);
  return (
    <div
      className={`flex-none border-t-[1.5px] border-ink ${isBig ? 'mx-12 pt-6 pb-9 max-[1099px]:mx-4' : 'mx-6 pt-3.5 pb-4 max-[1099px]:mx-4 max-[699px]:mx-3'}`}
    >
      <div className="flex flex-wrap items-center justify-end gap-x-6 gap-y-3">
        <div className="flex max-h-[34vh] min-w-0 flex-[1_1_300px] flex-col gap-2 overflow-y-auto">
          {tapes ? (
            tapes.map(({ cells, head }, i) => {
              const symbols = cells.map((c) => c.symbol);
              const name = `Tape ${(i + 1).toString()}`;
              return (
                <Tape
                  key={i}
                  kind="tape"
                  title={tapes.length > 1 ? name : undefined}
                  label={`${name}: ${symbols.join('')}, head at ${head.toString()}`}
                  cells={symbols}
                  head={cells.findIndex((c) => c.index === head)}
                  isBig={isBig}
                />
              );
            })
          ) : (
            <Tape
              kind="input"
              label={
                input.length === 0
                  ? 'Input ε'
                  : `Input ${input.join('')}, ${position.toString()} ${position === 1 ? 'symbol' : 'symbols'} read, ${unread.length > 0 ? `next symbol ${unread[0]}` : 'nothing left'}`
              }
              title={output === undefined ? undefined : 'Input'}
              cells={input}
              head={position}
              isBig={isBig}
            />
          )}
          {output !== undefined && (
            <Tape
              kind="output"
              label={`Output ${output || 'ε'}`}
              title="Output"
              cells={Array.from(output)}
              head={-1}
              isBig={isBig}
            />
          )}
        </div>
        {isBig && (
          <span className="font-math text-[30px]">
            <ConfigurationView doc={doc} configuration={configuration} input={input.join('')} />
          </span>
        )}
        <div
          ref={buttons}
          role="toolbar"
          aria-label="Steps"
          className="flex flex-wrap items-center gap-2.5 max-[699px]:w-full max-[699px]:gap-1.5"
        >
          {!isBig && <MarginButton>Computation</MarginButton>}
          <Button
            icon="first"
            disabled={step.index === 0}
            onClick={() => {
              showStep(0);
            }}
          >
            <span className="max-[699px]:sr-only">Start</span>
          </Button>
          <Button
            data-back
            variant="outline"
            icon="back"
            disabled={step.index === 0}
            onClick={previousStep}
          >
            <span className="max-[699px]:sr-only">Back</span>
          </Button>
          <Button data-next variant="primary" icon="step" disabled={isOver} onClick={nextStep}>
            Next step
          </Button>
          <Button
            variant="outline"
            icon={isPlaying ? 'pause' : 'play'}
            disabled={isOver}
            onClick={() => {
              setPlaying(!isPlaying);
            }}
          >
            {isPlaying ? 'Pause' : 'Play'}
          </Button>
          <Button disabled={isOver} onClick={showResult}>
            Skip to result
          </Button>
        </div>
      </div>
      <p aria-live="polite" className="sr-only">
        {`Step ${step.index.toString()}: ${configurationText(doc, configuration, input.join('')).replace(/\n/g, ' and ')}`}
      </p>
    </div>
  );
}

function usePlayback(): void {
  const isPlaying = useSessionStore((s) => s.playing);
  const shown = useSessionStore((s) => s.run?.shown);
  const playbackMs = useSettings((s) => s.playbackMs);
  useEffect(() => {
    if (!isPlaying) return;
    const timer = setTimeout(playOn, playbackMs);
    const onHide = (): void => {
      if (document.hidden) setPlaying(false);
    };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [isPlaying, shown, playbackMs]);
}

/** Left and Right step, Space plays and pauses. */
function useRunKeys(isOver: boolean): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (!isForThePage(event)) return;
      if (event.key === 'ArrowLeft') previousStep();
      else if (event.key === 'ArrowRight') {
        if (!isOver) nextStep();
      } else if (event.key === ' ') {
        // On a button the key presses the button.
        if (event.target instanceof Element && event.target.closest('button, summary')) return;
        if (!isOver) setPlaying(!useSessionStore.getState().playing);
      } else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOver]);
}
