import { create } from 'zustand';
import type { GraphDocument, TcDocument } from '../types/document';
import { saveFile } from './library';

/** The open file. Every change goes through `edit`, so all of them can be undone and are saved. */
export interface DocumentState {
  doc: TcDocument | null;
  /** The time of the stored version this one started from; null if it was never stored. */
  loadedAt: number | null;
  saveState: 'saved' | 'saving' | 'failed';
  /** Another tab changed the file, so this version was saved as a copy. */
  savedAsCopy: boolean;
  /** Grows with every file opened, so that the interface can start afresh. */
  openCount: number;
  past: TcDocument[];
  future: TcDocument[];
}

const HISTORY_LIMIT = 100;
const SAVE_DELAY = 500;

const CLOSED: DocumentState = {
  doc: null,
  loadedAt: null,
  saveState: 'saved',
  savedAsCopy: false,
  openCount: 0,
  past: [],
  future: [],
};

export const useDocumentStore = create<DocumentState>()(() => CLOSED);

const { getState, setState } = useDocumentStore;
let timer: ReturnType<typeof setTimeout> | undefined;
let lastMerge: string | undefined;

const isBlank = (doc: TcDocument): boolean =>
  doc.kind === 'grammar'
    ? doc.rules.length === 0
    : doc.kind === 'regex'
      ? doc.expression === ''
      : doc.states.length === 0 && doc.notes.length === 0;

/**
 * Clears the history. Edits of the file before are saved first. A document that is not in the
 * library yet is stored at once unless it is blank. Returns false and keeps the file open if its
 * last edits cannot be saved.
 */
export function openDocument(doc: TcDocument, loadedAt: number | null): boolean {
  saveNow();
  if (getState().saveState === 'failed') return false;
  lastMerge = undefined;
  const isNew = loadedAt === null && !isBlank(doc);
  const openCount = getState().openCount + 1;
  setState({ ...CLOSED, doc, loadedAt, openCount, saveState: isNew ? 'saving' : 'saved' });
  saveNow();
  return true;
}

/** The user gives up the edits that cannot be saved, so another file can be opened. */
export function discardEdits(): void {
  clearTimeout(timer);
  setState({ saveState: 'saved' });
}

/** Returns false and keeps the file open if its last edits cannot be saved. */
export function closeDocument(): boolean {
  saveNow();
  if (getState().saveState === 'failed') return false;
  lastMerge = undefined;
  setState({ ...CLOSED, openCount: getState().openCount + 1 });
  return true;
}

/**
 * `recipe` returns the new document, or the same object if nothing changes. Consecutive edits
 * with the same `merge` key are one step for undo.
 */
export function edit(
  recipe: (doc: TcDocument) => TcDocument,
  options: { merge?: string } = {},
): void {
  const { doc, past } = getState();
  if (!doc) return;
  const next = recipe(doc);
  if (next === doc) return;
  const isMerged = options.merge !== undefined && options.merge === lastMerge;
  lastMerge = options.merge;
  change(next, isMerged ? past : [...past, doc].slice(-HISTORY_LIMIT), []);
}

/** Does nothing if the open file is no drawing. */
export function editGraph(
  recipe: <D extends GraphDocument>(doc: D) => D,
  options?: { merge?: string },
): void {
  edit((doc) => (doc.kind === 'grammar' || doc.kind === 'regex' ? doc : recipe(doc)), options);
}

export function undo(): void {
  const { doc, past, future } = getState();
  const previous = past.length > 0 ? past[past.length - 1] : undefined;
  if (!doc || !previous) return;
  lastMerge = undefined;
  change(previous, past.slice(0, -1), [doc, ...future]);
}

export function redo(): void {
  const { doc, past, future } = getState();
  if (!doc || future.length === 0) return;
  lastMerge = undefined;
  change(future[0], [...past, doc], future.slice(1));
}

function change(doc: TcDocument, past: TcDocument[], future: TcDocument[]): void {
  clearTimeout(timer);
  timer = setTimeout(saveNow, SAVE_DELAY);
  setState({ doc, past, future, saveState: 'saving' });
}

/** Saves unsaved edits; also tries again after a failure. */
export function saveNow(): void {
  clearTimeout(timer);
  const { doc, loadedAt, saveState, past, future } = getState();
  if (!doc || saveState === 'saved') return;
  const result = saveFile(doc, loadedAt);
  if (!result.ok) {
    setState({ saveState: 'failed' });
    return;
  }
  const { savedAs, updatedAt } = result;
  if (savedAs === doc) {
    setState({ loadedAt: updatedAt, saveState: 'saved' });
    return;
  }
  // Undo must not lead back to the file that now belongs to the other tab.
  const { id, name } = savedAs;
  const move = (old: TcDocument): TcDocument => ({ ...old, id, name });
  setState({
    doc: savedAs,
    loadedAt: updatedAt,
    saveState: 'saved',
    savedAsCopy: true,
    past: past.map(move),
    future: future.map(move),
  });
}

export function dismissCopyNotice(): void {
  setState({ savedAsCopy: false });
}

window.addEventListener('pagehide', saveNow);
window.addEventListener('beforeunload', (event) => {
  saveNow();
  // The browser asks before it throws the drawing away.
  if (getState().saveState === 'failed') event.preventDefault();
});
