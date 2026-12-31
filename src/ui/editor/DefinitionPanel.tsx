import { useMemo, useState, type ReactElement, type ReactNode } from 'react';
import { diagnose, type Diagnostic } from '../../core/model/diagnose';
import { setTapes } from '../../core/model/edit';
import { edit } from '../../store/documentStore';
import { select } from '../../store/sessionStore';
import type { GraphDocument, PdaDocument, TmDocument } from '../../types/document';
import { Button } from '../components/Button';
import { Dialog } from '../components/Dialog';
import { Icon } from '../components/Icon';
import { WithNames } from '../components/MathText';
import { definitionRows } from './definition';
import { TransitionTable } from './TransitionTable';

const TITLES = {
  fa: 'Finite automaton',
  pda: 'Pushdown automaton',
  tm: 'Turing machine',
  mealy: 'Mealy machine',
  moore: 'Moore machine',
};
const ITALIC = new Set(['Q', 'F', 'δ', 'λ']);
const ICONS = {
  ok: { icon: 'check', color: 'text-spot' },
  info: { icon: 'alert', color: 'text-soft' },
  error: { icon: 'alert', color: 'text-warn' },
} as const;

/** The drawing as M = (Q, Σ, δ, q₀, F), and what can be said about it. */
export function DefinitionPanel({
  doc,
  readOnly = false,
}: {
  doc: GraphDocument;
  readOnly?: boolean;
}): ReactElement {
  const rows = useMemo(() => definitionRows(doc), [doc]);
  const facts = useMemo(() => diagnose(doc), [doc]);
  const names = useMemo(() => new Set(doc.states.map((s) => s.name)), [doc.states]);
  const title = doc.kind === 'tm' && doc.tapes > 1 ? 'Multi-tape Turing machine' : TITLES[doc.kind];
  return (
    <>
      <h2 className="font-math text-2xl font-semibold">{title}</h2>
      {doc.states.length === 0 ? (
        <p className="mt-3.5 max-w-[34ch] text-soft">
          The formal definition writes itself here as you draw.
        </p>
      ) : (
        <dl className="mt-4 grid grid-cols-[38px_1fr] font-math text-xl leading-[1.75]">
          {rows.map(({ symbol, value }) => (
            <div key={symbol} className="contents">
              <dt>{/[ΣΓ]/.test(symbol) ? symbol : <i>{symbol}</i>}</dt>
              <dd className="wrap-anywhere">
                = {symbol === 'M' ? tuple(value, names) : <WithNames text={value} names={names} />}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {!readOnly && doc.kind === 'pda' && <Acceptance doc={doc} />}
      {!readOnly && doc.kind === 'tm' && <Tapes doc={doc} />}
      {doc.states.length > 0 && (
        <>
          <TransitionTable doc={doc} names={names} />
          <ul aria-label="Facts" className="mt-5 text-[15px] leading-normal">
            {facts.map((fact) => (
              <Fact key={fact.code + fact.ids.join()} fact={fact} names={names} />
            ))}
          </ul>
        </>
      )}
    </>
  );
}

function tuple(value: string, names: ReadonlySet<string>): ReactNode {
  return value
    .split(/([QFδλ](?=[,)]))/)
    .map((part, i) =>
      ITALIC.has(part) ? <i key={i}>{part}</i> : <WithNames key={i} text={part} names={names} />,
    );
}

function Fact({ fact, names }: { fact: Diagnostic; names: ReadonlySet<string> }): ReactElement {
  const { icon, color } = ICONS[fact.severity];
  const text = <WithNames text={fact.message} names={names} />;
  return (
    <li className="mt-1.5 flex gap-2">
      <Icon name={icon} className={`mt-px ${color}`} />
      {fact.ids.length > 0 ? (
        <button
          type="button"
          title="Show it in the drawing"
          className="min-w-0 cursor-pointer text-left wrap-anywhere underline decoration-edge decoration-dotted underline-offset-4 hover:decoration-solid"
          onClick={() => {
            select(fact.ids);
          }}
        >
          {text}
        </button>
      ) : (
        <span className="min-w-0 wrap-anywhere">{text}</span>
      )}
    </li>
  );
}

const SELECT =
  'h-10 rounded border border-edge bg-paper px-2 font-ui text-base text-ink pointer-coarse:h-11';

function Acceptance({ doc }: { doc: PdaDocument }): ReactElement {
  return (
    <div className="mt-3 flex items-center gap-2.5">
      <label htmlFor="acceptance">Accepts by</label>
      <select
        id="acceptance"
        className={SELECT}
        value={doc.acceptance}
        onChange={({ target }) => {
          const acceptance = target.value as PdaDocument['acceptance'];
          edit((d) => (d.kind === 'pda' ? { ...d, acceptance } : d));
        }}
      >
        <option value="finalState">Final state</option>
        <option value="emptyStack">Empty stack</option>
        <option value="both">Both</option>
      </select>
    </div>
  );
}

function Tapes({ doc }: { doc: TmDocument }): ReactElement {
  /** The number that waits for a confirmation. */
  const [wanted, setWanted] = useState<number | null>(null);
  const change = (tapes: number): void => {
    edit((d) => (d.kind === 'tm' ? setTapes(d, tapes) : d));
    setWanted(null);
  };
  const cancel = (): void => {
    setWanted(null);
  };
  const title = `Change to ${(wanted ?? 1).toString()} ${wanted === 1 ? 'tape' : 'tapes'}?`;
  const isMore = (wanted ?? 0) > doc.tapes;
  const isOne = Math.abs((wanted ?? 0) - doc.tapes) === 1;
  return (
    <>
      <div className="mt-3 flex items-center gap-2.5">
        <label htmlFor="tapes">Tapes</label>
        <select
          id="tapes"
          className={SELECT}
          value={doc.tapes}
          onChange={({ target }) => {
            const tapes = Number(target.value);
            if (doc.transitions.length === 0) change(tapes);
            else setWanted(tapes);
          }}
        >
          {[1, 2, 3, 4, 5].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </div>
      {wanted !== null && (
        <Dialog
          title={title}
          onClose={cancel}
          footer={
            <>
              <Button
                variant="primary"
                onClick={() => {
                  change(wanted);
                }}
              >
                Change
              </Button>
              <Button variant="outline" onClick={cancel}>
                Cancel
              </Button>
            </>
          }
        >
          <p>
            {isMore
              ? `Every transition gets a blank and S for the new ${isOne ? 'tape' : 'tapes'}.`
              : `The labels of the last ${isOne ? 'tape' : 'tapes'} are removed.`}
          </p>
        </Dialog>
      )}
    </>
  );
}
