import { useEffect, useRef, type ReactElement } from 'react';
import { pathTo } from '../../core/sim/engine';
import type { Configuration } from '../../core/sim/types';
import {
  selectConfiguration,
  setPlaying,
  showStep,
  useSessionStore,
  useShownStep,
  type RunState,
} from '../../store/sessionStore';
import type { GraphDocument } from '../../types/document';
import { Button } from '../components/Button';
import { ConfigurationView } from './ConfigurationView';
import { configurationText } from './configurationText';
import { StackView } from './StackView';

/** More rows than these are not drawn at once. */
const BRANCHES = 200;
const STEPS = { before: 60, after: 20 };

/** The computation as a chain of configurations, or the branches of the step on screen. */
export function RunMargin({ doc }: { doc: GraphDocument }): ReactElement | null {
  const run = useSessionStore((s) => s.run);
  const shown = useShownStep();
  if (!run || !shown) return null;
  const { configuration } = shown;
  const hasBranches = run.simulation.steps().some((s) => s.configurations.length > 1);
  return (
    <>
      <h2 className="font-math text-2xl font-semibold">Computation</h2>
      {hasBranches ? (
        <Branches doc={doc} run={run} chosen={configuration} />
      ) : (
        <Chain
          doc={doc}
          run={run}
          configurations={run.simulation.steps().map((s) => s.configurations[0])}
        />
      )}
      {doc.kind === 'tm' && (
        <p className="mt-auto pt-6 text-[15px] text-soft">
          The state stands left of the cell under the head.
        </p>
      )}
      {configuration.stack && <StackView stack={configuration.stack} />}
    </>
  );
}

function Branches({
  doc,
  run,
  chosen,
}: {
  doc: GraphDocument;
  run: RunState;
  chosen: Configuration;
}): ReactElement {
  const { simulation, shown } = run;
  const { configurations } = simulation.steps()[shown];
  const path = pathTo(simulation, chosen.id);
  const count = configurations.length;
  const at = configurations.findIndex((c) => c.id === chosen.id);
  const start = at < BRANCHES ? 0 : Math.min(at - BRANCHES / 2, count - BRANCHES);
  const row = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    row.current?.scrollIntoView({ block: 'nearest' });
  }, [chosen.id]);
  return (
    <>
      <div className="mt-3 flex items-center justify-between gap-2">
        <h3 className="text-[17px] font-bold">
          Step {shown.toLocaleString('en-US')}, {count.toLocaleString('en-US')}{' '}
          {count === 1 ? 'branch' : 'branches'}
        </h3>
        <Button
          variant="outline"
          onClick={() => {
            setPlaying(false);
            useSessionStore.setState({ dialog: 'tree' });
          }}
        >
          Show tree
        </Button>
      </div>
      {count > BRANCHES && (
        <p className="mt-1 text-sm text-soft">
          Showing {start === 0 && 'the first '}
          {BRANCHES} of {count.toLocaleString('en-US')} branches
        </p>
      )}
      <ul
        aria-label="Branches"
        className="-mx-7 mt-2 max-h-[38vh] flex-none overflow-y-auto font-math text-xl"
      >
        {configurations.slice(start, start + BRANCHES).map((configuration) => {
          const isChosen = configuration.id === chosen.id;
          const fate = simulation.fate(configuration.id);
          return (
            <li key={configuration.id}>
              <button
                type="button"
                ref={isChosen ? row : undefined}
                aria-pressed={isChosen}
                aria-label={configurationText(doc, configuration, simulation.input)}
                onClick={() => {
                  selectConfiguration(configuration.id);
                }}
                className={`flex min-h-9.5 w-full cursor-pointer items-center justify-between gap-3 px-7 text-left -outline-offset-3 pointer-coarse:min-h-11 ${isChosen ? 'bg-spot font-semibold text-on-spot' : 'hover:bg-wash'}`}
              >
                <ConfigurationView
                  doc={doc}
                  configuration={configuration}
                  input={simulation.input}
                />
                <span className="flex-none font-ui text-sm font-normal">
                  {{ accepts: 'accepts', stuck: 'stuck', merged: '', continues: '' }[fate]}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <h3 className="mt-5 text-[17px] font-bold">Path of the chosen branch</h3>
      <Chain doc={doc} run={run} configurations={path} />
    </>
  );
}

function Chain({
  doc,
  run: { simulation, shown },
  configurations,
}: {
  doc: GraphDocument;
  run: RunState;
  configurations: Configuration[];
}): ReactElement {
  const current = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    current.current?.scrollIntoView({ block: 'nearest' });
  }, [shown]);
  const start = Math.max(0, shown - STEPS.before);
  const outcome = simulation.outcome();
  const last = simulation.steps().length - 1;
  const total = outcome === null || outcome === 'limit' ? '' : ` of ${last.toString()}`;
  return (
    <ol aria-label="Steps" start={start} className="-mx-7 mt-3 font-math text-xl">
      {start > 0 && <li className="px-7 pl-16.5 text-soft">…</li>}
      {configurations.slice(start, shown + STEPS.after).map((configuration, i) => {
        const index = start + i;
        const isNow = index === shown;
        const text = configurationText(doc, configuration, simulation.input).replace(
          /\n/g,
          ' and ',
        );
        return (
          <li key={configuration.id} aria-current={isNow ? 'step' : undefined} className="relative">
            <button
              type="button"
              ref={isNow ? current : undefined}
              onClick={() => {
                showStep(index);
              }}
              className={`flex min-h-9.5 w-full cursor-pointer items-center gap-3 px-7 text-left -outline-offset-3 pointer-coarse:min-h-11 ${isNow ? 'bg-spot pr-32 font-semibold text-on-spot' : index > shown ? 'text-soft hover:bg-wash' : 'hover:bg-wash'}`}
            >
              {/* The whole text, where the view may cut it. */}
              <span className="sr-only">{`Step ${index.toString()}: ${text}`}</span>
              <span aria-hidden="true" className="flex min-w-0 items-center gap-3">
                <span className="w-5.5 flex-none text-right">{index > 0 && '⊢'}</span>
                <ConfigurationView
                  doc={doc}
                  configuration={configuration}
                  input={simulation.input}
                />
              </span>
            </button>
            {isNow && (
              <span className="pointer-events-none absolute inset-y-0 right-7 flex items-center font-ui text-sm text-on-spot">
                step {index.toLocaleString('en-US')}
                {total}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
