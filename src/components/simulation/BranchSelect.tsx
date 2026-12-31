import type { ReactElement } from 'react';
import { selectConfiguration, useShownStep } from '../../store/sessionStore';

/** Chooses among several branches of one step. */
export function BranchSelect(): ReactElement | null {
  const shown = useShownStep();
  if (!shown || shown.step.configurations.length < 2) return null;
  const { step, configuration, input, nameOf } = shown;
  return (
    <label className="flex items-center gap-1 text-[10px] text-slate-400">
      Branch:
      <select
        value={configuration.id}
        onChange={(e) => {
          selectConfiguration(Number(e.target.value));
        }}
        className="bg-slate-800 border border-slate-700 rounded px-1.5 py-0.5 text-slate-200"
      >
        {step.configurations.map((c, i) => (
          <option key={c.id} value={c.id}>
            {`${(i + 1).toString()}: ${nameOf(c.stateId)}`}
            {c.tapes ? '' : `, rest ${input.slice(c.position).join('') || 'ε'}`}
          </option>
        ))}
      </select>
    </label>
  );
}
