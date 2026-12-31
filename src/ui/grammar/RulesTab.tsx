import { useEffect, useRef, useState, type KeyboardEvent, type ReactElement } from 'react';
import { parseGrammar } from '../../core/grammar/Grammar';
import type { RuleError } from '../../core/grammar/fromDocument';
import { rulesFromText, rulesToText } from '../../core/grammar/text';
import { edit } from '../../store/documentStore';
import type { GrammarDocument, GrammarRule } from '../../types/document';
import { Button } from '../components/Button';
import { Dialog } from '../components/Dialog';
import { Field } from '../components/Field';

function change(recipe: (rules: GrammarRule[]) => GrammarRule[], merge?: string): void {
  edit((doc) => (doc.kind === 'grammar' ? { ...doc, rules: recipe(doc.rules) } : doc), { merge });
}

export function RulesTab({
  doc: { rules },
  errors,
}: {
  doc: GrammarDocument;
  errors: RuleError[];
}): ReactElement {
  const [isPasting, setIsPasting] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  /** The field that gets the keyboard once it is there. */
  const wanted = useRef<string | null>(null);
  useEffect(() => {
    if (wanted.current === null) return;
    const id = wanted.current;
    wanted.current = null;
    (
      document.getElementById(id) ?? list.current?.querySelector<HTMLElement>('[data-add]')
    )?.focus();
  }, [rules]);

  const add = (after: number): void => {
    const row: GrammarRule = { id: crypto.randomUUID(), left: '', right: '' };
    wanted.current = `${row.id}-left`;
    change((all) => [...all.slice(0, after + 1), row, ...all.slice(after + 1)]);
  };
  const remove = (index: number): void => {
    const next = index > 0 ? rules[index - 1] : rules.length > 1 ? rules[1] : null;
    wanted.current = next ? `${next.id}-right` : 'none';
    change((all) => all.filter((_, i) => i !== index));
  };
  const write = (id: string, side: 'left' | 'right', text: string): void => {
    change((all) => all.map((r) => (r.id === id ? { ...r, [side]: text } : r)), `${side} ${id}`);
  };

  return (
    <div ref={list} className="max-w-[545px]">
      <p className="text-soft">
        Write one variable on each line. Separate alternatives with | and leave the right side empty
        for ε.
      </p>
      <ol className="mt-5">
        {rules.map(({ id, left, right }, i) => {
          const n = (i + 1).toString();
          const error = errors.find((e) => e.ruleId === id)?.message;
          const onKeyDown = (event: KeyboardEvent): void => {
            if (event.key === 'Backspace' && left === '' && right === '') {
              event.preventDefault();
              remove(i);
            }
          };
          return (
            <li key={id} className="flex items-start gap-2.5 max-[700px]:gap-1.5">
              <div className="min-w-0 flex-1 border-b border-line py-2">
                <div className="grid grid-cols-[24px_minmax(60px,auto)_24px_1fr] items-center gap-x-2.5 max-[700px]:gap-x-1.5">
                  <span aria-hidden="true" className="text-soft">
                    {n}
                  </span>
                  {/* As wide as its text, so that long names stay readable. */}
                  <div className="grid max-w-45 min-w-15 overflow-hidden">
                    <span
                      aria-hidden="true"
                      className="invisible col-start-1 row-start-1 h-0 px-3.5 font-math text-xl whitespace-pre"
                    >
                      {left}
                    </span>
                    <div className="col-start-1 row-start-1 w-0 min-w-full">
                      <Field
                        id={`${id}-left`}
                        label={`Variable of rule ${n}`}
                        hideLabel
                        math
                        value={left}
                        describedBy={error && `${id}-problem`}
                        onChange={(text) => {
                          write(id, 'left', text);
                        }}
                        onKeyDown={onKeyDown}
                      />
                    </div>
                  </div>
                  <span aria-hidden="true" className="text-center font-math text-2xl">
                    →
                  </span>
                  <Field
                    id={`${id}-right`}
                    label={`Right side of rule ${n}`}
                    hideLabel
                    math
                    value={right}
                    placeholder={left === '' ? undefined : 'ε'}
                    describedBy={error && `${id}-problem`}
                    onChange={(text) => {
                      write(id, 'right', text);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault();
                        add(i);
                      } else onKeyDown(event);
                    }}
                  />
                </div>
                {error && (
                  <p id={`${id}-problem`} className="mt-1.5 pl-8.5 text-sm text-no">
                    {error}
                  </p>
                )}
              </div>
              <Button
                icon="trash"
                label={`Delete rule ${n}`}
                className="mt-2"
                onClick={() => {
                  remove(i);
                }}
              />
            </li>
          );
        })}
      </ol>
      <div className="mt-4.5 flex flex-wrap gap-2.5">
        <Button
          data-add
          variant="outline"
          icon="plus"
          onClick={() => {
            add(rules.length - 1);
          }}
        >
          Add rule
        </Button>
        <Button
          onClick={() => {
            setIsPasting(true);
          }}
        >
          Paste as text
        </Button>
      </div>
      {isPasting && (
        <PasteDialog
          rules={rules}
          onClose={() => {
            setIsPasting(false);
          }}
        />
      )}
    </div>
  );
}

function PasteDialog({
  rules,
  onClose,
}: {
  rules: GrammarRule[];
  onClose: () => void;
}): ReactElement {
  const [text, setText] = useState(() => rulesToText(rules));
  const [problems, setProblems] = useState<string[]>([]);
  const replace = (): void => {
    const found = parseGrammar(text).errors.map((e) => e.message);
    const rows = rulesFromText(text);
    if (found.length === 0 && rows.length === 0) found.push('Write a rule like S -> aS | b.');
    setProblems(found);
    if (found.length > 0) return;
    // New names, because undo keeps the old rows too.
    change(() => rows.map((row) => ({ ...row, id: crypto.randomUUID() })));
    onClose();
  };
  return (
    <Dialog
      title="Paste as text"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={replace}>
            Replace all rules
          </Button>
        </>
      }
    >
      <Field
        label="One rule on each line, for example S -> aS | b"
        math
        multiline
        rows={10}
        value={text}
        onChange={(next) => {
          setText(next);
          setProblems([]);
        }}
      />
      {problems.length > 0 && (
        <ul role="alert" className="mt-2 text-no">
          {problems.slice(0, 5).map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
          {problems.length > 5 && <li>And {(problems.length - 5).toString()} more.</li>}
        </ul>
      )}
    </Dialog>
  );
}
