import type { ReactElement, ReactNode } from 'react';
import type { Outcome } from '../../core/sim/types';
import { continueRun, useSessionStore } from '../../store/sessionStore';
import type { GraphDocument, GraphKind } from '../../types/document';
import { Button } from '../components/Button';
import { Icon } from '../components/Icon';
import { WithNames } from '../components/MathText';

const LOOK = {
  accepted: { icon: 'check', box: 'bg-ok-wash', color: 'text-ok' },
  rejected: { icon: 'close', box: 'bg-no-wash', color: 'text-no' },
  limit: { icon: 'alert', box: 'bg-warn-wash', color: 'text-warn' },
  conflict: { icon: 'alert', box: 'bg-warn-wash', color: 'text-warn' },
} as const;

/** Always in the page, because screen readers only report changes inside of it. */
export function ResultBox({
  outcome,
  title,
  children,
}: {
  /** null while there is nothing to say. */
  outcome: keyof typeof LOOK | null;
  title: string;
  children: ReactNode;
}): ReactElement {
  return (
    <div role="status" aria-label="Result" className="flex-none">
      {outcome && (
        <div
          className={`mx-6 mb-3 flex max-h-[20vh] min-h-11 overflow-y-auto flex-wrap items-center gap-x-3 gap-y-1 rounded px-4 py-1.5 max-[1099px]:mx-4 max-[699px]:mx-3 ${LOOK[outcome].box}`}
        >
          <Icon
            name={LOOK[outcome].icon}
            className={`size-6! stroke-[2.75]! ${LOOK[outcome].color}`}
          />
          <b className={`text-[19px] ${LOOK[outcome].color}`}>{title}</b>
          {children}
        </div>
      )}
    </div>
  );
}

/** A machine with output does not decide, so its outcomes have other names. */
export function outcomeTitle(kind: GraphKind, outcome: Outcome): string {
  if (outcome === 'limit') return 'No result yet';
  if (kind === 'mealy' || kind === 'moore') {
    return outcome === 'accepted' ? 'Finished' : 'No transition';
  }
  return outcome === 'accepted' ? 'Accepted' : 'Rejected';
}

export function ResultBar({ doc }: { doc: GraphDocument }): ReactElement {
  const run = useSessionStore((s) => s.run);
  const step = run?.simulation.steps()[run.shown];
  const { outcome, reason, configurations } = step ?? {};
  const names = new Set(doc.states.map((s) => s.name));
  const id = run?.simulation.acceptedId() ?? configurations?.[0].id;
  const tapes =
    outcome && outcome !== 'limit' && id !== undefined
      ? run?.simulation.result(id).tapes?.map((tape) => tape || 'blank')
      : undefined;
  return (
    <ResultBox
      outcome={outcome && reason ? outcome : null}
      title={outcome ? outcomeTitle(doc.kind, outcome) : ''}
    >
      <span className="min-w-0 flex-[1_1_240px] wrap-anywhere">
        <WithNames text={reason?.replace(/\.$/, '') ?? ''} names={names} />.
        {tapes && ` ${tapes.length === 1 ? 'Tape' : 'Tapes'}: ${tapes.join(' and ')}`}
      </span>
      {outcome === 'limit' && (
        <Button
          variant="outline"
          onClick={() => {
            continueRun(10_000);
          }}
        >
          Run 10,000 more steps
        </Button>
      )}
    </ResultBox>
  );
}
