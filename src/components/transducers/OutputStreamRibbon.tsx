import type { ReactElement } from 'react';
import { useShownStep } from '../../store/sessionStore';

export function OutputStreamRibbon(): ReactElement {
  const shown = useShownStep();
  const output = Array.from(shown?.configuration.output ?? '');

  return (
    <div className="w-full bg-gray-900 border border-gray-800 rounded-lg p-3 shadow-md flex flex-col gap-2.5">
      <div className="flex items-center justify-between border-b border-gray-800 pb-1.5">
        <span className="text-xs font-semibold uppercase tracking-wider text-purple-400">
          Output
        </span>
      </div>

      {/* Output stream banner */}
      <div className="flex flex-col gap-1">
        <span className="text-[11px] text-gray-400 font-medium">Output so far</span>
        <div className="flex items-center gap-1.5 p-2 bg-gray-950/80 rounded border border-gray-800 overflow-x-auto min-h-[42px]">
          {output.length > 0 ? (
            output.map((char, idx) => {
              const isLatest = idx === output.length - 1;
              return (
                <span
                  key={idx}
                  className={`inline-flex items-center justify-center w-7 h-7 rounded font-mono text-sm font-bold shadow-sm transition-all duration-150 ${
                    isLatest
                      ? 'bg-purple-600 text-white ring-2 ring-purple-300 scale-105'
                      : 'bg-gray-800 text-purple-200 border border-gray-700'
                  }`}
                >
                  {char}
                </span>
              );
            })
          ) : (
            <span className="text-xs font-mono text-gray-500 italic">ε</span>
          )}
        </div>
      </div>

      {/* State & Input breakdown */}
      {shown && (
        <p className="text-xs text-gray-300">
          State {shown.nameOf(shown.configuration.stateId)}, read{' '}
          {shown.input.slice(0, shown.configuration.position).join('') || 'ε'}
        </p>
      )}
    </div>
  );
}
