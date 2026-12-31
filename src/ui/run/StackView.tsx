import type { ReactElement } from 'react';

const SHOWN = 12;

export function StackView({ stack }: { stack: string[] }): ReactElement {
  const hidden = stack.length - SHOWN;
  return (
    <div className="mt-auto flex items-end gap-3.5 pt-6">
      <div
        role="img"
        aria-label={`Stack, top first: ${stack.join(' ') || 'empty'}`}
        className="flex-none"
      >
        <div className="min-h-9.5 w-[72px] border-[1.75px] border-t-0 border-ink bg-paper font-math text-[21px]">
          {stack.slice(0, SHOWN).map((symbol, i) => (
            <div
              key={i}
              className={`h-9.5 border-t border-ink text-center leading-9.5 ${i === 0 ? 'bg-spot text-on-spot' : ''}`}
            >
              {symbol}
            </div>
          ))}
        </div>
        {hidden > 0 && <p className="mt-1 text-sm text-soft">+ {hidden} below</p>}
      </div>
      <p className="text-[15px] text-soft">
        {stack.length === 0 ? 'The stack is empty.' : 'Stack, top first'}
      </p>
    </div>
  );
}
