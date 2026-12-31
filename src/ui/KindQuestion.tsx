import type { ReactElement } from 'react';
import { Button } from './components/Button';
import { Dialog } from './components/Dialog';
import { answerQuestion, KIND_NAMES, useQuestion } from './files';

/** Some files of the old version do not say which machine they hold. */
export function KindQuestion(): ReactElement | null {
  const question = useQuestion((s) => s.question);
  if (!question) return null;
  const cancel = (): void => {
    answerQuestion(null);
  };
  return (
    <Dialog
      title="Which kind of machine is this?"
      onClose={cancel}
      footer={<Button onClick={cancel}>Cancel</Button>}
    >
      <p className="mb-3">The file does not say it, and its labels fit more than one kind.</p>
      <div className="flex flex-col gap-2">
        {question.kinds.map(({ kind, tapes }, index) => (
          <Button
            key={`${kind}${tapes.toString()}`}
            variant="outline"
            className="justify-start"
            onClick={() => {
              answerQuestion(index);
            }}
          >
            {KIND_NAMES[kind]}
            {tapes > 1 ? ` with ${tapes.toString()} tapes` : ''}
          </Button>
        ))}
      </div>
    </Dialog>
  );
}
