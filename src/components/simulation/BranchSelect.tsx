import type { ReactElement } from 'react';
import { selectConfiguration, useSessionStore, useShownStep } from '../../store/sessionStore';

const LISTED = 100;

/** Chooses among several branches of one step. */
export function BranchSelect(): ReactElement | null {
  const shown = useShownStep();
  const acceptedId = useSessionStore((s) => s.run?.simulation.acceptedId());
  if (!shown || shown.step.configurations.length < 2) return null;
  const { step, configuration, input, nameOf } = shown;
  // Every step can double the branches; a list of all of them would stop the page.
  const listed = step.configurations
    .map((c, i) => ({ c, i }))
    .filter(({ c, i }) => i < LISTED || c.id === configuration.id || c.id === acceptedId);
  const hidden = step.configurations.length - listed.length;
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
        {listed.map(({ c, i }) => (
          <option key={c.id} value={c.id}>
            {`${(i + 1).toString()}: ${nameOf(c.stateId)}`}
            {c.tapes ? '' : `, rest ${input.slice(c.position).join('') || 'ε'}`}
          </option>
        ))}
        {hidden > 0 && <option disabled>{`… and ${hidden.toLocaleString('en-US')} more`}</option>}
      </select>
    </label>
  );
}
