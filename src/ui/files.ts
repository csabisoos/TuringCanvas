/** What the user can do with files, with its messages and its address. */
import { create } from 'zustand';
import { openText, serializeJff } from '../core/io/jff';
import { serializeDocument, type ReadResult } from '../core/io/json';
import { createDocument, newDocumentId } from '../core/model/edit';
import { documentToSvg } from '../core/io/svg';
import { download, pickTextFile } from '../platform/files';
import { fontFaces, svgToPng } from '../platform/image';
import {
  closeDocument,
  discardEdits,
  dismissCopyNotice,
  openDocument,
  saveNow,
  useDocumentStore,
} from '../store/documentStore';
import { deleteFile, isBlank, listFiles, loadFile } from '../store/library';
import { isGraph, useSessionStore } from '../store/sessionStore';
import type { DocumentKind, GraphKind, TcDocument } from '../types/document';
import type { AutomataEdge, AutomataNode } from '../types/ui';
import { clearNotices, notify } from './components/notices';
import { fromLegacyGraph } from '../core/model/adapters';
import { rulesFromText } from '../core/grammar/text';
import { navigate, parseRoute } from './shell/route';

export const KIND_NAMES: Record<DocumentKind, string> = {
  fa: 'Finite automaton',
  pda: 'Pushdown automaton',
  tm: 'Turing machine',
  mealy: 'Mealy machine',
  moore: 'Moore machine',
  grammar: 'Grammar',
  regex: 'Regular expression',
};

type Question = Extract<ReadResult, { status: 'ask' }>;
export const useQuestion = create<{ question: Question | null; fileName: string }>()(() => ({
  question: null,
  fileName: '',
}));

/** False if the open drawing could not be saved and the user wants to keep it. */
export function mayLeaveDrawing(): boolean {
  saveNow();
  const { doc, saveState } = useDocumentStore.getState();
  if (saveState !== 'failed') return true;
  if (
    doc &&
    !isBlank(doc) &&
    !window.confirm('Your drawing is not saved. Open another file and lose it?')
  )
    return false;
  discardEdits();
  return true;
}

function show(doc: TcDocument, loadedAt: number | null): boolean {
  if (!mayLeaveDrawing() || !openDocument(doc, loadedAt)) {
    const kept = useDocumentStore.getState().doc;
    const replace = parseRoute(location.hash)?.view === 'file';
    if (kept) navigate({ view: 'file', id: kept.id }, { replace });
    return false;
  }
  clearNotices();
  // Another tab may have changed the file; then this one is a copy with its own id.
  const id = useDocumentStore.getState().doc?.id ?? doc.id;
  navigate({ view: 'file', id });
  return true;
}

/** A new grammar starts with a rule that shows how rules are written. */
export function newFile(
  kind: DocumentKind,
  { tapes, rules = '' }: { tapes?: number; rules?: string } = {},
): void {
  const doc = createDocument(kind, { tapes });
  openNew(doc.kind === 'grammar' ? { ...doc, rules: rulesFromText(rules) } : doc);
}

export function openNew(doc: TcDocument): void {
  show(doc, null);
}

/** The result of a conversion; the file it was made from stays as it is. */
export function openAsNewFile(doc: TcDocument): void {
  if (!show(doc, null)) return;
  notify({
    kind: 'success',
    title: 'Opened as a new file',
    text: 'Your original is unchanged.',
  });
}

/** Opens the result of a conversion as a new file; false if that did not happen. */
export function openConverted(
  kind: GraphKind,
  nodes: AutomataNode[],
  edges: AutomataEdge[],
): boolean {
  const name = useDocumentStore.getState().doc?.name;
  const { doc: converted, unreadable } = fromLegacyGraph(kind, { nodes, edges }, { name });
  if (unreadable > 0) {
    notify({
      kind: 'error',
      title: 'The result could not be opened',
      text: 'The characters , ; / and | separate parts of labels and cannot be symbols.',
    });
    return false;
  }
  return show(converted, null);
}

/** Opens the file, or shows the question or the error. */
export function openResult(result: ReadResult, fileName: string): void {
  useQuestion.setState({ question: null, fileName });
  if (result.status === 'error') {
    notify({
      kind: 'error',
      title: `${fileName} could not be opened`,
      text: result.message,
      action: { label: 'Choose another file', onSelect: () => void openFromDisk() },
    });
  } else if (result.status === 'ask') {
    useQuestion.setState({ question: result });
  } else if (show({ ...result.doc, id: newDocumentId() }, null) && result.notice !== null) {
    // The new id: a copy opened again must not replace the file it was made from.
    notify({ kind: 'info', title: result.notice });
  }
}

/** null: the user does not want to open the file. */
export function answerQuestion(index: number | null): void {
  const { question, fileName } = useQuestion.getState();
  useQuestion.setState({ question: null });
  if (question && index !== null) openResult(question.choose(index), fileName);
}

export async function openFromDisk(): Promise<void> {
  clearNotices();
  try {
    const file = await pickTextFile('.json,.jff,.xml');
    if (file) openResult(openText(file.name, file.text), file.name);
  } catch {
    notify({ kind: 'error', title: 'This file cannot be read' });
  }
}

export async function openDropped(file: File): Promise<void> {
  clearNotices();
  try {
    openResult(openText(file.name, await file.text()), file.name);
  } catch {
    notify({ kind: 'error', title: 'This file cannot be read' });
  }
}

/** Shows the file of the address, or goes to the start screen and says why. */
export function openFromLibrary(id: string): void {
  const { doc, saveState, loadedAt } = useDocumentStore.getState();
  if (doc?.id === id) {
    const stored = listFiles().find((entry) => entry.id === id);
    // Another tab may have saved a newer version. It must not replace edits made here.
    if (saveState !== 'saved' || !stored || stored.updatedAt <= (loadedAt ?? 0)) return;
  }
  const file = loadFile(id);
  if (file) {
    show(file.doc, file.updatedAt);
    return;
  }
  notify(
    listFiles().some((entry) => entry.id === id)
      ? {
          kind: 'error',
          title: 'This file is damaged',
          text: 'It cannot be opened.',
          action: {
            label: 'Remove it from the list',
            onSelect: () => {
              deleteFile(id);
              clearNotices();
            },
          },
        }
      : {
          kind: 'error',
          title: 'This file is not in this browser',
          text: 'It was deleted, or it was made in another browser. Files stay where they were made.',
        },
  );
  navigate({ view: 'start' }, { replace: true });
}

/** Follows the address after a reload, Back, Forward or a typed address. */
export function followAddress(): void {
  const route = parseRoute(location.hash);
  answerQuestion(null);
  if (!route) {
    notify({ kind: 'error', title: 'This address leads nowhere' });
    navigate({ view: 'start' }, { replace: true });
  } else if (route.view !== 'file') {
    saveNow();
    // The view hides the header, which these screens need; a window belongs to its file.
    useSessionStore.setState({ presenting: false, dialog: null });
    // What went wrong with a file says nothing about these screens.
    if (route.view !== 'start') clearNotices();
  } else {
    openFromLibrary(route.id);
  }
}

export function deleteOpenFile(): void {
  const { doc } = useDocumentStore.getState();
  if (!doc) return;
  discardEdits();
  closeDocument();
  deleteFile(doc.id);
  navigate({ view: 'start' }, { replace: true });
  notify({ kind: 'success', title: `${doc.name} was deleted` });
}

export function saveCopy(): void {
  const { doc } = useDocumentStore.getState();
  if (doc) download(`${doc.name}.json`, serializeDocument(doc), 'application/json');
}

export function saveJff(): void {
  const { doc } = useDocumentStore.getState();
  if (!doc) return;
  const { xml, lost } = serializeJff(doc);
  download(`${doc.name}.jff`, xml, 'application/xml');
  if (lost.length > 0) {
    notify({ kind: 'info', title: `The .jff file leaves out: ${lost.join(', ')}` });
  }
}

/** The open drawing as a picture. */
async function picture(): Promise<{ name: string; svg: string } | null> {
  const { doc } = useDocumentStore.getState();
  if (!isGraph(doc)) return null;
  // Without its fonts the picture is still right.
  const fontCss = await fontFaces().catch(() => '');
  return { name: doc.name, svg: documentToSvg(doc, { fontCss }) };
}

export async function saveSvg(): Promise<void> {
  const drawing = await picture();
  if (drawing) download(`${drawing.name}.svg`, drawing.svg, 'image/svg+xml');
}

export async function savePng(): Promise<void> {
  const drawing = await picture();
  if (!drawing) return;
  try {
    const { png, isSmaller } = await svgToPng(drawing.svg, 2);
    download(`${drawing.name}.png`, png);
    if (isSmaller) {
      notify({
        kind: 'info',
        title: 'The picture is less sharp than usual',
        text: 'The drawing is too large for the browser. An SVG image is sharp at any size.',
      });
    }
  } catch {
    notify({ kind: 'error', title: 'The browser cannot draw this picture. Try SVG.' });
  }
}

/** Another tab changed the file, so the version here became a file of its own. */
useDocumentStore.subscribe(({ doc, savedAsCopy }, before) => {
  if (!savedAsCopy || !doc) return;
  dismissCopyNotice();
  const route = parseRoute(location.hash);
  if (route?.view === 'file' && route.id === before.doc?.id) {
    navigate({ view: 'file', id: doc.id }, { replace: true });
  }
  notify({
    kind: 'info',
    title: 'Another tab changed this file',
    text: `Your version is saved as “${doc.name}”.`,
  });
});
