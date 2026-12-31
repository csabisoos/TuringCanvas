import { useMemo, useState, useSyncExternalStore, type ReactElement } from 'react';
import { compareLanguages } from '../../core/conversions/compare';
import { openText } from '../../core/io/jff';
import { pickTextFile } from '../../platform/files';
import { filesIndex, listFiles, loadFile, subscribeToFiles } from '../../store/library';
import { startRun, useSessionStore } from '../../store/sessionStore';
import type { FaDocument, RegexDocument, TcDocument } from '../../types/document';
import { Button } from '../components/Button';
import { Dialog } from '../components/Dialog';
import { KIND_NAMES } from '../files';
import { ageOf } from '../start/age';

type Comparable = FaDocument | RegexDocument;
const isComparable = (doc: TcDocument): doc is Comparable =>
  doc.kind === 'fa' || doc.kind === 'regex';

const FROM_DISK = 'disk';

/** Whether the open file and another one accept the same words. */
export function CompareDialog({
  doc,
  onClose,
}: {
  doc: Comparable;
  onClose: () => void;
}): ReactElement {
  const index = useSyncExternalStore(subscribeToFiles, filesIndex);
  const files = useMemo(
    () =>
      listFiles(index).filter(
        (f) => (f.kind === 'fa' || f.kind === 'regex') && f.id !== doc.id && !f.isBlank,
      ),
    [index, doc.id],
  );
  const [now] = useState(() => Date.now());
  const [chosen, setChosen] = useState('');
  const [fromDisk, setFromDisk] = useState<Comparable | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const verdict = useMemo(() => {
    if (chosen === '') return null;
    // Read again whenever the list changes: another tab may have changed or deleted the file.
    const other =
      chosen === FROM_DISK
        ? fromDisk
        : files.some((f) => f.id === chosen)
          ? loadFile(chosen)?.doc
          : null;
    if (!other || !isComparable(other)) {
      return { error: 'This file is not in this browser any more. Choose another one.' };
    }
    return { ...compareLanguages(doc, other), other };
  }, [chosen, fromDisk, files, doc]);

  const isSameName = verdict !== null && 'other' in verdict && verdict.other.name === doc.name;
  const own = isSameName ? 'this file' : doc.name;
  const other = ({ name }: Comparable): string => (isSameName ? 'the other file' : name);

  const openFile = async (): Promise<void> => {
    setProblem(null);
    try {
      const file = await pickTextFile('.json,.jff,.xml');
      if (!file) return;
      const read = openText(file.name, file.text);
      if (read.status === 'error') {
        setProblem(read.message);
      } else if (read.status === 'ask' || !isComparable(read.doc)) {
        setProblem(`${file.name} is not a finite automaton or a regular expression.`);
      } else {
        setFromDisk({ ...read.doc, name: file.name });
        setChosen(FROM_DISK);
      }
    } catch {
      setProblem('This file cannot be read.');
    }
  };

  return (
    <Dialog title={`Compare ${doc.name}`} size="medium" onClose={onClose}>
      <p className="mb-4 text-soft">Do both files accept exactly the same words?</p>
      <div className="flex flex-wrap items-center gap-2.5">
        <label htmlFor="other-file">Compare with</label>
        <select
          id="other-file"
          value={chosen}
          onChange={(event) => {
            setProblem(null);
            setChosen(event.target.value);
          }}
          className="h-10 max-w-full min-w-0 flex-1 rounded border border-edge bg-paper px-2.5 pointer-coarse:h-11"
        >
          <option value="" disabled>
            {files.length === 0 ? 'No other file in this browser' : 'Choose a file'}
          </option>
          {fromDisk && <option value={FROM_DISK}>{fromDisk.name}</option>}
          {files.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name} ({KIND_NAMES[f.kind].toLowerCase()}, edited {ageOf(f.updatedAt, now)})
            </option>
          ))}
        </select>
        <Button variant="outline" onClick={() => void openFile()}>
          Open file
        </Button>
      </div>
      <div role="status" className="mt-5 min-h-24">
        {problem !== null ? (
          <p className="font-bold text-no">{problem}</p>
        ) : verdict === null ? null : 'error' in verdict ? (
          <p className="font-bold wrap-anywhere text-no">{verdict.error}</p>
        ) : verdict.same ? (
          <div className="rounded bg-ok-wash px-4 py-3">
            <p className="text-lg font-bold text-ok">Same language</p>
            <p>Both accept exactly the same words.</p>
          </div>
        ) : (
          <div className="rounded bg-no-wash px-4 py-3">
            <p className="text-lg font-bold text-no">Different languages</p>
            <p className="wrap-anywhere">
              <span className="font-math text-lg">{verdict.word || 'ε'}</span> is accepted by{' '}
              {verdict.acceptedByFirst ? own : other(verdict.other)} but not by{' '}
              {verdict.acceptedByFirst ? other(verdict.other) : own}.
            </p>
            {doc.kind === 'fa' && (
              <Button
                variant="outline"
                className="mt-3 bg-paper"
                onClick={() => {
                  onClose();
                  useSessionStore.setState({ input: verdict.word });
                  startRun(verdict.word);
                }}
              >
                Step through this word
              </Button>
            )}
          </div>
        )}
      </div>
    </Dialog>
  );
}
