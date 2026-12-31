import type React from 'react';
import { useShownStep } from '../../store/sessionStore';
import { BranchSelect } from '../simulation/BranchSelect';

/** From the top; the rest is only counted. */
const SHOWN = 100;

export const StackVisualizer: React.FC = (): React.ReactElement => {
  const shown = useShownStep();
  const stack = shown?.configuration.stack ?? ['Z'];

  return (
    <div className="flex flex-col bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-4">
      {/* Title & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
          <span className="text-indigo-400">📚</span> PDA Stack Visualizer
        </div>
        <BranchSelect />
      </div>

      {/* Active Branch Status */}
      {shown && (
        <div className="flex items-center justify-between text-[11px] bg-slate-950/80 px-2.5 py-1.5 rounded-lg border border-slate-800 font-mono">
          <span className="text-sky-300">State: {shown.nameOf(shown.configuration.stateId)}</span>
          <span className="text-slate-400">
            Unread: {shown.input.slice(shown.configuration.position).join('') || 'ε'}
          </span>
        </div>
      )}

      {/* Vertical Stack Tube */}
      <div className="flex flex-col items-center">
        <div className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1">
          Top ▲
        </div>

        {/* The Stack Box: Open at top, bordered left, right, and bottom */}
        <div className="w-32 min-h-36 max-h-56 overflow-y-auto border-x-2 border-b-2 border-slate-600 bg-slate-950/90 rounded-b-lg p-2 flex flex-col items-center gap-1 shadow-inner">
          {stack.length === 0 ? (
            <div className="my-auto text-[11px] text-slate-600 italic">⟨Empty Stack ∅⟩</div>
          ) : (
            stack.slice(0, SHOWN).map((sym, idx) => (
              <div
                key={idx}
                className={`w-full py-1.5 rounded text-center font-mono font-bold text-xs transition-all duration-150 ${
                  idx === 0
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-900/40 ring-1 ring-indigo-400'
                    : 'bg-slate-800 text-slate-200 border border-slate-700/80'
                }`}
              >
                {sym}
              </div>
            ))
          )}
          {stack.length > SHOWN && (
            <div className="text-[11px] text-slate-300">
              … and {(stack.length - SHOWN).toLocaleString('en-US')} more
            </div>
          )}
        </div>

        <div className="text-[10px] font-bold text-slate-600 uppercase tracking-widest mt-1">
          Bottom ▼
        </div>
      </div>
    </div>
  );
};
