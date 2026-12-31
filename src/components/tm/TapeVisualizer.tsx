import type React from 'react';
import { useShownStep } from '../../store/sessionStore';
import { BranchSelect } from '../simulation/BranchSelect';

/** Scrolls the tape, and nothing else, so that the head is in the middle. */
function centre(cell: HTMLElement | null): void {
  const tape = cell?.closest<HTMLElement>('[role=group]');
  if (!cell || !tape) return;
  const [inner, outer] = [cell.getBoundingClientRect(), tape.getBoundingClientRect()];
  tape.scrollLeft += inner.left + inner.width / 2 - (outer.left + outer.width / 2);
}

export const TapeVisualizer: React.FC = (): React.ReactElement => {
  const shown = useShownStep();

  return (
    <div className="flex flex-col bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
      {/* Header Info */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
          <span className="text-purple-400">🎞️</span> Turing Tape Ribbon
        </div>
        <BranchSelect />
      </div>
      <div className="text-[11px] font-mono text-sky-300">
        {shown
          ? `State: ${shown.nameOf(shown.configuration.stateId)}`
          : 'The tape appears when the machine runs.'}
      </div>

      {/* Tape Strip */}
      {(shown?.configuration.tapes ?? []).map(({ cells, head }, tape) => (
        <div
          key={tape}
          role="group"
          aria-label={`Tape ${(tape + 1).toString()}: ${cells.map((c) => c.symbol).join('')}, head at ${head.toString()}`}
          className="overflow-x-auto py-2"
        >
          <div className="flex items-center justify-center gap-1 min-w-max mx-auto px-2">
            {cells.map((cell) => {
              const isHead = cell.index === head;
              return (
                <div
                  key={cell.index}
                  ref={isHead ? centre : undefined}
                  className="flex flex-col items-center"
                >
                  {/* Cell Block */}
                  <div
                    className={`w-9 h-10 rounded border font-mono font-bold text-sm flex items-center justify-center transition-all duration-150 select-none ${
                      isHead
                        ? 'bg-purple-600 text-white border-purple-400 ring-2 ring-purple-400/60 shadow-lg shadow-purple-950/50 scale-105'
                        : 'bg-slate-950 text-slate-300 border-slate-700/80 hover:border-slate-600'
                    }`}
                  >
                    {cell.symbol === '□' ? (
                      <span className="text-slate-600 font-normal">□</span>
                    ) : (
                      cell.symbol
                    )}
                  </div>

                  {/* Head Pointer / Index label */}
                  <div className="h-4 flex items-center justify-center mt-1">
                    {isHead ? (
                      <span className="text-purple-400 text-xs font-bold animate-bounce">▲</span>
                    ) : (
                      <span className="text-[10px] font-mono text-slate-600">
                        {cell.index.toString()}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
};
