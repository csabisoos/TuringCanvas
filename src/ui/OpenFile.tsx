import { useEffect, useRef, type ReactElement } from 'react';
import { create } from 'zustand';
import { openText } from '../core/io/jff';
import type { ReadResult } from '../core/io/json';
import { newDocumentId } from '../core/model/edit';
import { pickTextFile } from '../platform/files';
import {
  discardEdits,
  dismissCopyNotice,
  openDocument,
  saveNow,
  useDocumentStore,
} from '../store/documentStore';
import { loadFile } from '../store/library';
import { useAutomataStore } from '../store/useAutomataStore';
import type { GraphKind, TcDocument } from '../types/document';
import type { AutomataEdge, AutomataNode } from '../types/ui';

type Question = Extract<ReadResult, { status: 'ask' }>;

interface Messages {
  error: string | null;
  notice: string | null;
  question: Question | null;
}
const NONE: Messages = { error: null, notice: null, question: null };
const useMessages = create<Messages>()(() => NONE);

const KIND_NAMES: Record<GraphKind, string> = {
  fa: 'Finite automaton',
  pda: 'Pushdown automaton',
  tm: 'Turing machine',
  mealy: 'Mealy machine',
  moore: 'Moore machine',
};

export function showNotice(notice: string): void {
  useMessages.setState({ ...NONE, notice });
}

/** False if the open drawing could not be saved and the user wants to keep it. */
export function mayLeaveDrawing(): boolean {
  saveNow();
  if (useDocumentStore.getState().saveState !== 'failed') return true;
  if (!window.confirm('Your drawing is not saved. Open another file and lose it?')) return false;
  discardEdits();
  return true;
}

/** Opens the result of a conversion as a new file; false if that did not happen. */
export function openConverted(
  kind: GraphKind,
  nodes: AutomataNode[],
  edges: AutomataEdge[],
): boolean {
  if (!mayLeaveDrawing()) return false;
  const error = useAutomataStore.getState().openConverted(kind, nodes, edges);
  useMessages.setState({ ...NONE, error });
  return error === null;
}

function show(doc: TcDocument, loadedAt: number | null): void {
  if (!mayLeaveDrawing()) return;
  openDocument(doc, loadedAt);
  useAutomataStore.getState().setContentView('editor');
}

/** Opens the file, or shows the question or the error. */
export function openResult(result: ReadResult): void {
  useMessages.setState(NONE);
  if (result.status === 'error') {
    useMessages.setState({ error: result.message });
  } else if (result.status === 'ask') {
    useMessages.setState({ question: result });
  } else if (result.doc.kind === 'grammar' || result.doc.kind === 'regex') {
    // shortcut: the old screens for these do not work on documents, until Milestone 8
    useMessages.setState({
      error: 'Files with grammars or regular expressions cannot be opened yet.',
    });
  } else {
    // A new id: a copy opened again must not replace the file it was made from.
    show({ ...result.doc, id: newDocumentId() }, null);
    useMessages.setState({ notice: result.notice });
  }
}

export async function openFromDisk(): Promise<void> {
  try {
    const file = await pickTextFile('.json,.jff,.xml');
    if (file) openResult(openText(file.name, file.text));
  } catch {
    useMessages.setState({ ...NONE, error: 'This file cannot be read.' });
  }
}

export function openFromLibrary(id: string): void {
  const file = loadFile(id);
  if (file) {
    useMessages.setState(NONE);
    show(file.doc, file.updatedAt);
  } else {
    useMessages.setState({ ...NONE, error: 'This file is damaged and cannot be opened.' });
  }
}

/** What the user has to know or answer about files. */
export function OpenFileMessages(): ReactElement {
  const { error, notice, question } = useMessages();
  const copyName = useDocumentStore((s) => (s.savedAsCopy ? s.doc?.name : undefined));
  const close = (): void => {
    useMessages.setState(NONE);
  };
  return (
    <>
      {question && <KindQuestion question={question} onCancel={close} />}
      <div className="fixed left-1/2 top-16 z-50 flex w-max max-w-[90vw] -translate-x-1/2 flex-col gap-2">
        {error !== null && <Message role="alert" text={error} onClose={close} />}
        {notice !== null && <Message role="status" text={notice} onClose={close} />}
        {copyName !== undefined && (
          <Message
            role="status"
            text={`Another tab changed this file. Your version is saved as “${copyName}”.`}
            onClose={dismissCopyNotice}
          />
        )}
      </div>
    </>
  );
}

function Message({
  role,
  text,
  onClose,
}: {
  role: 'alert' | 'status';
  text: string;
  onClose: () => void;
}): ReactElement {
  const colours =
    role === 'alert'
      ? 'border-red-700 bg-red-950 text-red-100'
      : 'border-gray-600 bg-gray-800 text-gray-100';
  return (
    <div
      role={role}
      className={`flex items-center gap-4 rounded-md border px-4 py-2 text-sm shadow-lg ${colours}`}
    >
      <span>{text}</span>
      <button type="button" onClick={onClose} className="cursor-pointer underline">
        Close
      </button>
    </div>
  );
}

function KindQuestion({
  question,
  onCancel,
}: {
  question: Question;
  onCancel: () => void;
}): ReactElement {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="kind-question"
      onClose={onCancel}
      className="m-auto rounded-xl border border-gray-700 bg-gray-900 p-6 text-gray-100 backdrop:bg-black/60"
    >
      <h2 id="kind-question" className="mb-4 text-lg font-semibold">
        Which kind of machine is this?
      </h2>
      <div className="flex flex-col gap-2">
        {question.kinds.map(({ kind, tapes }, index) => (
          <button
            key={`${kind}${tapes.toString()}`}
            type="button"
            onClick={() => {
              openResult(question.choose(index));
            }}
            className="cursor-pointer rounded-md bg-gray-800 px-4 py-2 text-left text-sm hover:bg-gray-700"
          >
            {KIND_NAMES[kind]}
            {tapes > 1 ? ` with ${tapes.toString()} tapes` : ''}
          </button>
        ))}
        <button
          type="button"
          onClick={onCancel}
          className="cursor-pointer px-4 py-2 text-sm text-gray-300 underline"
        >
          Cancel
        </button>
      </div>
    </dialog>
  );
}
