import type { ReactElement } from 'react';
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
import type { GraphDocument } from '../../types/document';
import { MarginButton } from '../editor/Margin';
import { ConfigurationView } from './ConfigurationView';
import { configurationText } from './configurationText';
import { StepButtons } from './StepButtons';
import { usePlayback } from './usePlayback';
import { Tape } from './Tape';

const goToStart = (): void => {
  showStep(0);
};
const pause = (): void => {
  setPlaying(false);
};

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
  const index = useSessionStore((s) => s.run?.shown);
  const isOver = shown?.step.outcome !== null;
  usePlayback(isPlaying, index, playOn, pause);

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
        <StepButtons
          isFirst={step.index === 0}
          isOver={isOver}
          isPlaying={isPlaying}
          onStart={goToStart}
          onBack={previousStep}
          onNext={nextStep}
          onPlay={setPlaying}
          onSkip={showResult}
        >
          {!isBig && <MarginButton>Computation</MarginButton>}
        </StepButtons>
      </div>
      <p aria-live="polite" className="sr-only">
        {`Step ${step.index.toString()}: ${configurationText(doc, configuration, input.join('')).replace(/\n/g, ' and ')}`}
      </p>
    </div>
  );
}
