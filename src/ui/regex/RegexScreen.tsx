import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { alphabetOf, matches, readRegex, regexToNfa } from '../../core/regex/toNfa';
import { setTests } from '../../core/model/edit';
import { edit, useDocumentStore } from '../../store/documentStore';
import { useSessionStore } from '../../store/sessionStore';
import type { DocTest, RegexDocument } from '../../types/document';
import { StaticGraph } from '../canvas/StaticGraph';
import { Button } from '../components/Button';
import { Margin, MarginButton } from '../editor/Margin';
import { openAsNewFile } from '../files';
import { parseTestList } from '../run/testList';

const CHECK_DELAY = 250;
/** More states than this cannot be read in the preview. */
const MAX_STATES = 60;
const LARGE = 'px-3 font-math text-[34px] leading-none whitespace-pre';

export function RegexScreen(): ReactElement | null {
  const doc = useDocumentStore((s) => (s.doc?.kind === 'regex' ? s.doc : null));
  return doc && <Screen doc={doc} />;
}

/** The text a moment after the last key, so that half-typed expressions show no mistakes. */
function useChecked(expression: string): string {
  const [checked, setChecked] = useState(expression);
  useEffect(() => {
    const timer = setTimeout(() => {
      setChecked(expression);
    }, CHECK_DELAY);
    return (): void => {
      clearTimeout(timer);
    };
  }, [expression]);
  return checked;
}

function Screen({ doc }: { doc: RegexDocument }): ReactElement {
  const { expression } = doc;
  const checked = useChecked(expression);
  const problem = useMemo(() => {
    const read = readRegex(checked);
    return read.ok ? null : read;
  }, [checked]);
  const isEmpty = checked.trim() === '';
  /** What is drawn: the last expression without a mistake. */
  const [valid, setValid] = useState<string | null>(null);
  if (!problem && valid !== checked) setValid(checked);
  if (isEmpty && valid !== null) setValid(null);
  const isCurrent = !problem && checked === expression;

  return (
    <div className="relative flex min-h-0 flex-1">
      <Margin label="Definition">
        <Definition doc={doc} expression={problem ? null : checked} />
      </Margin>
      <div className="flex min-w-0 flex-1 flex-col overflow-y-auto pt-7 pb-5">
        <div className="px-10 max-[700px]:px-4">
          <ExpressionField expression={expression} problem={isEmpty ? null : problem} />
        </div>
        {valid === null ? (
          <p className="px-10 pt-7 text-soft max-[700px]:px-4">
            {isEmpty
              ? 'Type an expression, for example (a|b)*abb. Its automaton is drawn here.'
              : 'The automaton is drawn here when the expression is complete.'}
          </p>
        ) : (
          <Preview doc={doc} expression={valid} isCurrent={isCurrent} isWrong={!!problem} />
        )}
        <div className="mt-auto px-10 pt-4 max-[700px]:px-4 min-[1100px]:hidden">
          <MarginButton>Definition and test words</MarginButton>
        </div>
      </div>
    </div>
  );
}

function ExpressionField({
  expression,
  problem,
}: {
  expression: string;
  problem: { message: string; position: number } | null;
}): ReactElement {
  const [scrolled, setScrolled] = useState(0);
  return (
    <>
      <label htmlFor="expression">Expression</label>
      <input
        id="expression"
        autoFocus={expression === ''}
        value={expression}
        spellCheck={false}
        autoComplete="off"
        autoCapitalize="off"
        aria-invalid={problem ? true : undefined}
        aria-describedby="expression-problem"
        onChange={({ target }) => {
          edit((d) => (d.kind === 'regex' ? { ...d, expression: target.value } : d), {
            merge: 'text',
          });
        }}
        onScroll={({ currentTarget }) => {
          setScrolled(currentTarget.scrollLeft);
        }}
        className={`mt-1.5 block h-16 w-full rounded bg-paper text-ink ${LARGE} ${problem ? 'outline-2 -outline-offset-2 outline-no' : 'border border-edge'}`}
      />
      <div id="expression-problem" aria-live="polite">
        {problem && (
          <>
            <div aria-hidden="true" className={`h-6 overflow-hidden text-no ${LARGE}`}>
              <div style={{ transform: `translateX(-${scrolled.toString()}px)` }}>
                <span className="invisible">{expression.slice(0, problem.position)}</span>^
              </div>
            </div>
            <p className="text-no">{problem.message}</p>
          </>
        )}
      </div>
    </>
  );
}

function Preview({
  doc,
  expression,
  isCurrent,
  isWrong,
}: {
  doc: RegexDocument;
  expression: string;
  isCurrent: boolean;
  isWrong: boolean;
}): ReactElement {
  const conversion = useMemo(() => regexToNfa({ ...doc, expression }), [doc, expression]);
  const result = conversion.ok && conversion.result.kind === 'fa' ? conversion.result : null;
  const count = result?.states.length ?? 0;
  return (
    <>
      <div className="flex flex-wrap items-center gap-2.5 px-10 pt-6 max-[700px]:px-4">
        <h2 className="mr-auto font-bold">
          {isWrong
            ? 'Automaton of the last expression without a mistake'
            : `Equivalent ε-NFA${result ? `, ${count.toString()} states` : ''}`}
        </h2>
        <Button
          variant="outline"
          icon="step"
          disabled={!isCurrent || !result}
          onClick={() => {
            useSessionStore.setState({ dialog: 'toNfa' });
          }}
        >
          Show step by step
        </Button>
        <Button
          variant="primary"
          disabled={!isCurrent || !result}
          onClick={() => {
            if (result) openAsNewFile(result);
          }}
        >
          Open in editor
        </Button>
      </div>
      <div className={`min-h-70 flex-1 px-10 pt-4 max-[700px]:px-4 ${isWrong ? 'opacity-40' : ''}`}>
        {!conversion.ok ? (
          <p>{conversion.reason}</p>
        ) : result && count <= MAX_STATES ? (
          <StaticGraph doc={result} label="Automaton" />
        ) : (
          <p>
            The automaton has {count.toLocaleString('en-US')} states. Open it in the editor to see
            it.
          </p>
        )}
      </div>
    </>
  );
}

const NOTATION = [
  ['r|s or r+s', 'either one'],
  ['rs', 'one after the other'],
  ['r*', 'zero or more times'],
  ['ε, ∅', 'empty word, no words'],
  ['\\*', 'the letter * itself'],
];

/** `expression` is null while it has a mistake. */
function Definition({
  doc,
  expression,
}: {
  doc: RegexDocument;
  expression: string | null;
}): ReactElement {
  const alphabet = useMemo(
    () => (expression === null ? null : alphabetOf(expression)),
    [expression],
  );
  return (
    <>
      <h2 className="font-math text-2xl font-semibold">Regular expression</h2>
      {alphabet && (
        <dl className="mt-4 grid grid-cols-[38px_1fr] font-math text-xl leading-[1.75]">
          <dt>
            <i>r</i>
          </dt>
          <dd className="max-h-40 overflow-y-auto wrap-anywhere">= {expression}</dd>
          <dt>Σ</dt>
          <dd className="wrap-anywhere">
            = {alphabet.length === 0 ? '∅' : `{${alphabet.join(', ')}}`}
          </dd>
        </dl>
      )}
      <h3 className="mt-6 text-[17px] font-bold">Test words</h3>
      <TestWords tests={doc.tests} expression={expression} />
      <h3 className="mt-auto pt-8 text-[17px] font-bold">Notation</h3>
      <table className="mt-1 text-[15px]">
        <tbody>
          {NOTATION.map(([sign, meaning]) => (
            <tr key={sign} className="border-b border-line">
              <th scope="row" className="w-25 py-2 text-left font-math font-normal">
                {sign}
              </th>
              <td>{meaning}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function TestWords({
  tests,
  expression,
}: {
  tests: DocTest[];
  expression: string | null;
}): ReactElement {
  const [word, setWord] = useState('');
  const field = useRef<HTMLInputElement>(null);
  const results = useMemo(() => {
    const found =
      expression === null
        ? null
        : matches(
            expression,
            tests.map((t) => t.input),
          );
    return found?.ok ? found.results : null;
  }, [expression, tests]);
  const change = (next: DocTest[]): void => {
    edit((d) => (d.kind === 'regex' ? setTests(d, next) : d));
  };
  return (
    <>
      {tests.length > 0 && (
        <table aria-label="Test words" className="mt-1.5 w-full table-fixed">
          <tbody>
            {tests.map(({ id, input, expected }, i) => {
              const isMatch = results?.[i];
              const differs =
                isMatch !== undefined && expected !== null && isMatch !== (expected === 'accept');
              return (
                <tr key={id} className="border-b border-line">
                  <th
                    scope="row"
                    className="w-[38%] py-2 pr-2 text-left font-math text-[19px] font-normal wrap-anywhere"
                  >
                    {input || 'ε'}
                  </th>
                  <td className={`font-bold ${isMatch ? 'text-ok' : 'text-no'}`}>
                    {isMatch !== undefined && (isMatch ? '✓ Matches' : '✗ No match')}
                    {differs && (
                      <span className="block text-sm text-warn">Differs from expected</span>
                    )}
                  </td>
                  <td className="w-10">
                    <Button
                      icon="trash"
                      label={`Delete ${input || 'ε'}`}
                      onClick={() => {
                        change(tests.filter((t) => t.id !== id));
                        field.current?.focus();
                      }}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <form
        className="mt-3.5 flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const [added = { input: '', expected: null }] = parseTestList(word);
          change([...tests, { id: crypto.randomUUID(), ...added }]);
          setWord('');
        }}
      >
        <input
          ref={field}
          aria-label="Word to test"
          aria-describedby="word-hint"
          value={word}
          placeholder="ε"
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          onChange={({ target }) => {
            setWord(target.value);
          }}
          className="h-10 min-w-0 flex-1 rounded border border-edge bg-paper px-3 font-math text-xl placeholder:text-soft pointer-coarse:h-11"
        />
        <Button type="submit" variant="outline">
          Test
        </Button>
      </form>
      <p id="word-hint" className="mt-1 text-sm text-soft">
        Two spaces and accept or reject set what you expect.
      </p>
    </>
  );
}
