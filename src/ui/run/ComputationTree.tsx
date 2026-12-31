import { useMemo, type ReactElement } from 'react';
import { computationTree, type TreeNode } from '../../core/sim/tree';
import type { Simulation } from '../../core/sim/types';
import { useSessionStore } from '../../store/sessionStore';
import type { GraphDocument } from '../../types/document';
import { Dialog } from '../components/Dialog';
import { ConfigurationView } from './ConfigurationView';

const LIMIT = 200;

/** Every branch of the run; one column for each step. */
export function ComputationTree({ doc }: { doc: GraphDocument }): ReactElement | null {
  const run = useSessionStore((s) => s.run);
  const simulation = run?.simulation;
  const tree = useMemo(
    () => (simulation ? computationTree(simulation.steps(), LIMIT) : null),
    [simulation],
  );
  if (!simulation || !tree) return null;
  return (
    <Dialog
      title="Computation tree"
      size="large"
      onClose={() => {
        useSessionStore.setState({ dialog: null });
      }}
    >
      <p className="mb-4 text-soft">
        {tree.total > LIMIT
          ? `Showing the first ${LIMIT.toString()} of ${tree.total.toLocaleString('en-US')} configurations. `
          : ''}
        Each column is one step.
      </p>
      <div className="overflow-x-auto pb-2">
        <ul className="w-max">
          <Branch node={tree.root} doc={doc} simulation={simulation} />
        </ul>
      </div>
    </Dialog>
  );
}

function Branch({
  node: { configuration, children },
  doc,
  simulation,
}: {
  node: TreeNode;
  doc: GraphDocument;
  simulation: Simulation;
}): ReactElement {
  const steps = simulation.steps();
  const isLast = steps[steps.length - 1].configurations.some((c) => c.id === configuration.id);
  const fate = simulation.fate(configuration.id);
  const note = {
    accepts: '✓ Accepts',
    stuck: '✗ Stuck',
    merged: 'Continues like another branch',
    continues: children.length === 0 && !isLast ? 'Next steps not drawn' : '',
  }[fate];
  return (
    <li className="flex items-start py-1">
      <div
        className={`w-56 flex-none rounded border-[1.5px] px-3 py-1 font-math text-lg ${fate === 'accepts' ? 'border-ok bg-ok-wash' : fate === 'stuck' ? 'border-no bg-paper' : 'border-edge bg-paper'}`}
      >
        <ConfigurationView doc={doc} configuration={configuration} input={simulation.input} />
        {note && (
          <span
            className={`block font-ui text-sm ${fate === 'accepts' ? 'font-bold text-ok' : fate === 'stuck' ? 'text-no' : 'text-soft'}`}
          >
            {note}
          </span>
        )}
      </div>
      {children.length > 0 && (
        <ul className="relative ml-4 border-l-[1.5px] border-edge pl-4 before:absolute before:top-5 before:-left-4 before:w-4 before:border-t-[1.5px] before:border-edge">
          {children.map((child) => (
            <Branch key={child.configuration.id} node={child} doc={doc} simulation={simulation} />
          ))}
        </ul>
      )}
    </li>
  );
}
