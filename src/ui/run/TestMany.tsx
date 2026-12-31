import { useEffect, useRef, useState, type ReactElement } from 'react';
import { firstError } from '../../core/model/diagnose';
import { setTests } from '../../core/model/edit';
import { runBatch } from '../../core/sim/engine';
import type { RunResult } from '../../core/sim/types';
import { editGraph } from '../../store/documentStore';
import type { DocTest, GraphDocument } from '../../types/document';
import { Button } from '../components/Button';
import { Dialog } from '../components/Dialog';
import { Field } from '../components/Field';
import { outcomeTitle } from './outcomeTitle';
import { parseTestList } from './testList';

/** Milliseconds of work between two pictures, so that the page stays usable. */
const CHUNK = 12;
const LOOK = {
  accepted: { mark: '✓', color: 'text-ok' },
  rejected: { mark: '✗', color: 'text-no' },
  limit: { mark: '…', color: 'text-warn' },
};

const newTest = (input = '', expected: DocTest['expected'] = null): DocTest => ({
  id: crypto.randomUUID(),
  input,
  expected,
});

const differs = (test: DocTest, result: RunResult | undefined): boolean =>
  result !== undefined &&
  test.expected !== null &&
  result.outcome !== (test.expected === 'accept' ? 'accepted' : 'rejected');

export function TestMany({
  doc,
  onClose,
}: {
  doc: GraphDocument;
  onClose: () => void;
}): ReactElement {
  const { tests } = doc;
  const hasOutput = doc.kind === 'mealy' || doc.kind === 'moore';
  /** By the input, because the machine cannot change while the dialog is open. */
  const [results, setResults] = useState<ReadonlyMap<string, RunResult>>(new Map());
  const [pasted, setPasted] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const frame = useRef(0);
  const table = useRef<HTMLTableElement>(null);
  useEffect(
    () => (): void => {
      cancelAnimationFrame(frame.current);
    },
    [],
  );
  const problem = firstError(doc);

  const change = (next: DocTest[], merge?: string): void => {
    editGraph((d) => setTests(d, next), { merge });
  };
  const update = (id: string, patch: Partial<DocTest>, merge?: string): void => {
    change(
      tests.map((t) => (t.id === id ? { ...t, ...patch } : t)),
      merge,
    );
  };
  const add = (): void => {
    change([...tests, newTest()]);
    requestAnimationFrame(() => {
      const inputs = table.current?.querySelectorAll('input');
      inputs?.[inputs.length - 1].focus();
    });
  };
  const runAll = (): void => {
    const inputs = [...new Set(tests.map((t) => t.input))];
    const found = new Map<string, RunResult>();
    const runChunk = (): void => {
      const start = performance.now();
      do {
        const input = inputs[found.size];
        found.set(input, runBatch(doc, [input])[0]);
      } while (found.size < inputs.length && performance.now() - start < CHUNK);
      setResults(new Map(found));
      if (found.size < inputs.length) frame.current = requestAnimationFrame(runChunk);
      else setIsRunning(false);
    };
    setIsRunning(true);
    frame.current = requestAnimationFrame(runChunk);
  };

  const judged = tests.filter((t) => t.expected !== null && results.has(t.input));
  const wrong = judged.filter((t) => differs(t, results.get(t.input))).length;
  return (
    <Dialog
      title="Test many inputs"
      size="medium"
      onClose={onClose}
      footer={
        <>
          <Button
            variant="primary"
            icon="play"
            disabled={problem !== null || tests.length === 0 || isRunning}
            onClick={runAll}
          >
            Run all
          </Button>
          <Button variant="outline" icon="plus" onClick={add}>
            Add input
          </Button>
          <Button
            variant="outline"
            aria-expanded={pasted !== null}
            onClick={() => {
              setPasted(pasted === null ? '' : null);
            }}
          >
            Paste list
          </Button>
          <span role="status" className="ml-auto">
            {judged.length > 0 &&
              `${judged.length.toString()} tested against expectations, ${wrong === 0 ? 'none' : wrong.toString()} ${wrong === 1 || wrong === 0 ? 'differs' : 'differ'}`}
          </span>
        </>
      }
    >
      {problem && (
        <p role="alert" className="mb-3 rounded bg-no-wash px-4 py-2.5">
          This machine cannot run yet. {problem.message}
        </p>
      )}
      <p className="text-soft">
        An empty input tests ε. {!hasOutput && 'Set what you expect to mark differences.'}
      </p>
      {pasted !== null && (
        <div className="mt-4 rounded border border-line p-4">
          <Field
            label="Inputs to add"
            multiline
            math
            autoFocus
            rows={5}
            value={pasted}
            onChange={setPasted}
            hint={
              hasOutput
                ? 'One input on each line.'
                : 'One input on each line. Two spaces and accept or reject set what you expect.'
            }
          />
          <Button
            variant="primary"
            className="mt-3"
            disabled={parseTestList(pasted).length === 0}
            onClick={() => {
              const added = parseTestList(pasted).map((t) => newTest(t.input, t.expected));
              change([...tests, ...added]);
              setPasted(null);
            }}
          >
            Add to the list
          </Button>
        </div>
      )}
      {tests.length === 0 ? (
        <p className="mt-6">No inputs yet. Add one, or paste a list.</p>
      ) : (
        <table ref={table} className="mt-3.5 w-full border-collapse">
          <thead className="text-left text-sm text-soft">
            <tr className="[&>th]:border-b [&>th]:border-line [&>th]:py-2 [&>th]:pr-3 [&>th]:font-normal">
              <th scope="col">Input</th>
              {!hasOutput && <th scope="col">Expected</th>}
              <th scope="col">Result</th>
              <th scope="col">{hasOutput ? 'Output' : ''}</th>
              <th scope="col">
                <span className="sr-only">Delete</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {tests.map((test, i) => {
              const number = (i + 1).toString();
              const result = results.get(test.input);
              return (
                <tr
                  key={test.id}
                  className="[&>td]:border-b [&>td]:border-line [&>td]:py-1.5 [&>td]:pr-3"
                >
                  <td className="w-2/5">
                    <input
                      aria-label={`Input ${number}`}
                      value={test.input}
                      placeholder="ε"
                      spellCheck={false}
                      autoComplete="off"
                      autoCapitalize="off"
                      onChange={({ target }) => {
                        update(test.id, { input: target.value }, `test ${test.id}`);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' && i === tests.length - 1) add();
                      }}
                      className="h-10 w-full min-w-20 rounded border border-edge bg-paper px-3 font-math text-xl placeholder:text-soft pointer-coarse:h-11"
                    />
                  </td>
                  {!hasOutput && (
                    <td>
                      <select
                        aria-label={`Expected for input ${number}`}
                        value={test.expected ?? ''}
                        onChange={({ target }) => {
                          const expected = (target.value || null) as DocTest['expected'];
                          update(test.id, { expected });
                        }}
                        className="h-10 rounded border border-edge bg-paper px-2 pointer-coarse:h-11"
                      >
                        <option value="">Not set</option>
                        <option value="accept">Accept</option>
                        <option value="reject">Reject</option>
                      </select>
                    </td>
                  )}
                  <td
                    title={result?.reason}
                    className={`font-bold whitespace-nowrap ${result ? LOOK[result.outcome].color : ''}`}
                  >
                    {result &&
                      `${LOOK[result.outcome].mark} ${outcomeTitle(doc.kind, result.outcome)}`}
                  </td>
                  <td className="wrap-anywhere">
                    {hasOutput ? (
                      <span className="font-math text-xl">
                        {result && (result.output === '' ? 'ε' : result.output)}
                      </span>
                    ) : (
                      differs(test, result) && <b className="text-warn">Differs</b>
                    )}
                  </td>
                  <td className="w-10 pr-0!">
                    <Button
                      icon="trash"
                      label={`Delete input ${number}`}
                      onClick={() => {
                        change(tests.filter((t) => t.id !== test.id));
                      }}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </Dialog>
  );
}
