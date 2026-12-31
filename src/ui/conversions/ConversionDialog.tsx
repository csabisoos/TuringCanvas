import { useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import type { Conversion, ConversionStep, Marks, StepTable } from '../../core/conversions/steps';
import { isGraph } from '../../store/sessionStore';
import type { TcDocument } from '../../types/document';
import { StaticGraph } from '../canvas/StaticGraph';
import { Button } from '../components/Button';
import { Dialog } from '../components/Dialog';
import { WithNames } from '../components/MathText';
import { Tabs } from '../components/Tabs';
import { openAsNewFile } from '../files';

/** More than this cannot be read in a window, and takes long to draw. */
const MAX_STATES = 300;
const MAX_ROWS = 200;

const count = (n: number, noun: string): string =>
  `${n.toLocaleString('en-US')} ${noun}${n === 1 ? '' : 's'}`;

export function ConversionDialog({
  title,
  conversion,
  onClose,
}: {
  title: string;
  conversion: Conversion;
  onClose: () => void;
}): ReactElement {
  return conversion.ok ? (
    <Steps title={title} conversion={conversion} onClose={onClose} />
  ) : (
    <Dialog
      title={title}
      onClose={onClose}
      footer={
        <Button variant="primary" onClick={onClose}>
          Back to the file
        </Button>
      }
    >
      <p role="alert" className="wrap-anywhere">
        {conversion.reason}
      </p>
    </Dialog>
  );
}

function Steps({
  title,
  conversion: { source, steps, result },
  onClose,
}: {
  title: string;
  conversion: Extract<Conversion, { ok: true }>;
  onClose: () => void;
}): ReactElement {
  const [index, setIndex] = useState(0);
  const [tab, setTab] = useState('source');
  const step = useMemo(() => steps[index](), [steps, index]);
  const isLast = index === steps.length - 1;
  const names = useMemo(() => namesOf(source, result), [source, result]);

  const footer = useRef<HTMLDivElement>(null);
  const isOpen = useRef(false);
  useEffect(() => {
    // The button that was pressed may be off now; the keyboard goes on with the one that is next.
    const isLost = document.activeElement?.matches('body, dialog, :disabled') !== false;
    if (isOpen.current && !isLost) return;
    isOpen.current = true;
    footer.current?.querySelector<HTMLElement>('[data-next]')?.focus();
  }, [index]);

  const go = (to: number): void => {
    setIndex(to);
    if (to === steps.length - 1) setTab('result');
  };
  return (
    <Dialog
      title={title}
      size="large"
      flush
      onClose={onClose}
      footer={
        <div ref={footer} className="flex w-full flex-wrap items-center gap-2">
          <Button
            variant="outline"
            icon="back"
            disabled={index === 0}
            onClick={() => {
              go(index - 1);
            }}
          >
            Back
          </Button>
          <Button
            variant={isLast ? 'outline' : 'primary'}
            icon="step"
            disabled={isLast}
            data-next={isLast ? undefined : true}
            onClick={() => {
              go(index + 1);
            }}
          >
            Next step
          </Button>
          <Button
            variant="outline"
            disabled={isLast}
            onClick={() => {
              go(steps.length - 1);
            }}
          >
            Finish all steps
          </Button>
          <span className="text-[15px] text-soft">
            Step {(index + 1).toLocaleString('en-US')} of {steps.length.toLocaleString('en-US')}
          </span>
          <Button
            variant={isLast ? 'primary' : 'outline'}
            disabled={!isLast}
            data-next={isLast || undefined}
            className="ml-auto"
            onClick={() => {
              openAsNewFile(result);
            }}
          >
            Open result as new file
          </Button>
        </div>
      }
    >
      <div className="flex-none border-t border-line min-[1100px]:hidden">
        <Tabs
          label="Drawings"
          tabs={[
            { id: 'source', label: 'Yours' },
            { id: 'result', label: 'Result' },
          ]}
          selected={tab}
          onSelect={setTab}
        />
      </div>
      <div className="grid h-[656px] min-h-[480px] shrink grid-cols-1 grid-rows-[45%_1fr] border-line min-[1100px]:grid-cols-2 min-[1100px]:border-t">
        <Pane
          title={`Your ${sourceNoun(source)}`}
          className={`min-[1100px]:border-r ${tab === 'source' ? '' : 'max-[1099px]:hidden'}`}
        >
          <Drawing doc={source} marks={step.sourceMarks} label="Your automaton" />
        </Pane>
        <Pane
          title={resultTitle(step, isLast)}
          className={`min-[1100px]:col-start-2 min-[1100px]:row-span-2 min-[1100px]:row-start-1 ${tab === 'result' ? '' : 'max-[1099px]:hidden'}`}
        >
          {step.result ? (
            <Drawing doc={step.result} marks={step.resultMarks} label="Result" />
          ) : step.text === null ? (
            <p className="text-soft">The result appears here after the last step.</p>
          ) : (
            <Lines text={step.text} names={names} />
          )}
        </Pane>
        <section
          aria-label="This step"
          className="flex min-h-0 flex-col border-line py-4 max-[1099px]:border-t min-[1100px]:border-t min-[1100px]:border-r"
        >
          <p
            aria-live="polite"
            className="max-h-1/2 max-w-[65ch] flex-none overflow-y-auto px-7 wrap-anywhere"
          >
            <WithNames text={step.explanation} names={names} />
          </p>
          {step.table && (
            <div tabIndex={0} className="mt-3 min-h-0 flex-1 overflow-auto px-7 -outline-offset-3">
              <Table table={step.table} names={names} />
            </div>
          )}
        </section>
      </div>
    </Dialog>
  );
}

const sourceNoun = ({ kind }: TcDocument): string =>
  kind === 'regex' ? 'expression' : kind === 'grammar' ? 'grammar' : 'automaton';

function namesOf(...docs: TcDocument[]): ReadonlySet<string> {
  return new Set(docs.flatMap((d) => (isGraph(d) ? d.states.map((s) => s.name) : [])));
}

function resultTitle({ result }: ConversionStep, isLast: boolean): string {
  const title = isLast ? 'Result' : 'Result so far';
  return isGraph(result) ? `${title}, ${count(result.states.length, 'state')}` : title;
}

function Pane({
  title,
  className,
  children,
}: {
  title: string;
  className: string;
  children: ReactNode;
}): ReactElement {
  return (
    <section
      aria-label={title}
      className={`flex min-h-0 min-w-0 flex-col border-line px-7 py-4 ${className}`}
    >
      <h3 className="flex-none font-bold">{title}</h3>
      <div className="min-h-0 flex-1 overflow-auto pt-2">{children}</div>
    </section>
  );
}

function Drawing({
  doc,
  marks,
  label,
}: {
  doc: TcDocument;
  marks: Marks;
  label: string;
}): ReactElement {
  if (doc.kind === 'regex') {
    return <p className="font-math text-xl leading-relaxed wrap-anywhere">{doc.expression}</p>;
  }
  if (doc.kind === 'grammar') {
    const text = doc.rules.map(({ left, right }) => `${left} → ${right}`).join('\n');
    return <Lines text={text} names={NO_NAMES} />;
  }
  if (doc.states.length > MAX_STATES) {
    return (
      <p className="text-soft">
        {count(doc.states.length, 'state')} are too many to draw here. The result opens as a file.
      </p>
    );
  }
  return <StaticGraph doc={doc} marks={marks} label={label} />;
}

const NO_NAMES: ReadonlySet<string> = new Set();

function Lines({ text, names }: { text: string; names: ReadonlySet<string> }): ReactElement {
  return (
    <ul className="font-math text-lg">
      {text.split('\n').map((line, i) => (
        <li key={i} className="py-0.5 wrap-anywhere">
          <WithNames text={line} names={names} />
        </li>
      ))}
    </ul>
  );
}

function Table({
  table: { caption, columns, rows, current },
  names,
}: {
  table: StepTable;
  names: ReadonlySet<string>;
}): ReactElement {
  const ref = useRef<HTMLTableElement>(null);
  useEffect(() => {
    ref.current?.querySelector('[data-current]')?.scrollIntoView({ block: 'nearest' });
  }, [current]);
  const start = Math.max(0, Math.min((current?.row ?? 0) - MAX_ROWS / 2, rows.length - MAX_ROWS));
  const shown = rows.slice(start, start + MAX_ROWS);
  const line = 'border-ink py-1';
  return (
    <table ref={ref} className="border-separate border-spacing-0 font-math text-xl">
      <caption className="pb-1 text-left font-ui text-base font-bold whitespace-nowrap">
        {caption}
        {rows.length > MAX_ROWS &&
          `, ${(start + 1).toLocaleString('en-US')} to ${(start + shown.length).toLocaleString('en-US')} of ${rows.length.toLocaleString('en-US')}`}
      </caption>
      <thead className="sticky top-0 bg-paper">
        <tr>
          {columns.map((column, i) => (
            <th key={i} scope="col" className={`${line} border-b-[1.5px] px-4 font-normal`}>
              {column === 'δ' ? <i>δ</i> : column}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {shown.map(([head, ...cells], i) => {
          const isRow = current?.row === start + i;
          return (
            <tr key={head} data-current={(isRow && current.column === null) || undefined}>
              <th
                scope="row"
                className={`${line} border-r-[1.5px] pr-4 text-right font-normal whitespace-nowrap`}
              >
                <WithNames text={head} names={names} />
              </th>
              {cells.map((cell, k) => {
                const isCurrent = isRow && current.column === k + 1;
                return (
                  <td
                    key={k}
                    data-current={isCurrent || undefined}
                    className={`min-w-12 px-4 text-center ${isCurrent ? 'font-bold text-spot outline-2 -outline-offset-1 outline-spot' : cell === '?' ? 'text-soft' : ''}`}
                  >
                    <WithNames text={cell} names={names} />
                  </td>
                );
              })}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
