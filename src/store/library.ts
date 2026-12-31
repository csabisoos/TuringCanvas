/** The files in the browser's storage: one key for each file, and an index of all of them. */
import { openText } from '../core/io/jff';
import { readJson, serializeDocument } from '../core/io/json';
import { createDocument, newDocumentId } from '../core/model/edit';
import type { DocumentKind, TcDocument } from '../types/document';

export interface FileEntry {
  id: string;
  name: string;
  kind: DocumentKind;
  updatedAt: number;
  /** Nothing is in it and it has no name yet. */
  isBlank?: boolean;
}

const INDEX = 'turingcanvas-files';
const OLD_RECENT_FILES = 'turingcanvas_recent_files';
const fileKey = (id: string): string => `turingcanvas-file:${id}`;

/** Storage can be blocked, for example in a private window. */
function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function parseArray(text: string | null): unknown[] {
  try {
    const value: unknown = JSON.parse(text ?? '[]');
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

const isEntry = (value: unknown): value is FileEntry => {
  const entry = value as Partial<FileEntry> | null;
  return (
    typeof entry?.id === 'string' &&
    typeof entry.name === 'string' &&
    typeof entry.kind === 'string' &&
    typeof entry.updatedAt === 'number'
  );
};

/** Whether this browser keeps files at all. A full storage is noticed when a file is saved. */
export function canStore(): boolean {
  const key = 'turingcanvas-probe';
  try {
    localStorage.setItem(key, '');
    localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

/** The stored index as text, which changes whenever a file is stored or deleted. */
export const filesIndex = (): string | null => read(INDEX);

const listeners = new Set<() => void>();
/** Also hears of changes in other tabs. */
export function subscribeToFiles(onChange: () => void): () => void {
  listeners.add(onChange);
  window.addEventListener('storage', onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener('storage', onChange);
  };
}

function writeIndex(files: FileEntry[]): void {
  localStorage.setItem(INDEX, JSON.stringify(files));
  for (const onChange of listeners) onChange();
}

/** Newest first. */
export function listFiles(index = filesIndex()): FileEntry[] {
  return parseArray(index)
    .filter(isEntry)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export function loadFile(id: string): { doc: TcDocument; updatedAt: number } | null {
  const entry = listFiles().find((file) => file.id === id);
  const text = read(fileKey(id));
  if (!entry || text === null) return null;
  const result = readJson(text, entry.name);
  return result.status === 'ok' ? { doc: result.doc, updatedAt: entry.updatedAt } : null;
}

export const isBlank = (doc: TcDocument): boolean =>
  doc.name === createDocument(doc.kind).name &&
  (doc.kind === 'grammar'
    ? doc.rules.length === 0
    : doc.kind === 'regex'
      ? doc.expression === '' && doc.tests.length === 0
      : doc.states.length === 0 && doc.notes.length === 0 && doc.tests.length === 0);

function store(doc: TcDocument, updatedAt: number): boolean {
  const key = fileKey(doc.id);
  const before = read(key);
  try {
    localStorage.setItem(key, serializeDocument(doc));
    const entry: FileEntry = {
      id: doc.id,
      name: doc.name,
      kind: doc.kind,
      updatedAt,
    };
    if (isBlank(doc)) entry.isBlank = true;
    const others = listFiles().filter((file) => file.id !== doc.id);
    writeIndex([entry, ...others]);
    return true;
  } catch {
    // A file without an entry in the index would take up space nobody can free.
    if (before === null) remove(key);
    return false;
  }
}

function remove(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Storage is blocked, so there is nothing to remove.
  }
}

/**
 * `loadedAt` is the time of the version the caller started from. If the stored file is newer,
 * another tab changed it; then this version is saved as a copy, and `savedAs` is that copy.
 */
export function saveFile(
  doc: TcDocument,
  loadedAt: number | null,
): { ok: true; updatedAt: number; savedAs: TcDocument } | { ok: false } {
  const stored = listFiles().find((file) => file.id === doc.id);
  const isNewer = stored !== undefined && stored.updatedAt > (loadedAt ?? -Infinity);
  const savedAs = isNewer ? { ...doc, id: newDocumentId(), name: `${doc.name} (copy)` } : doc;
  // Later than the version before, even within the same millisecond.
  const updatedAt = Math.max(Date.now(), (stored?.updatedAt ?? 0) + 1);
  return store(savedAs, updatedAt) ? { ok: true, updatedAt, savedAs } : { ok: false };
}

export function deleteFile(id: string): void {
  try {
    const others = listFiles().filter((file) => file.id !== id);
    writeIndex(others);
  } catch {
    return;
  }
  remove(fileKey(id));
}

/** Characters that the files take up. */
export const sizeOfFiles = (): number =>
  listFiles().reduce((sum, { id }) => sum + (read(fileKey(id))?.length ?? 0), 0);

/** A blank file is kept only for a reload and the browser's Back. */
export function dropOldBlankFiles(): void {
  const yesterday = Date.now() - 24 * 60 * 60 * 1000;
  for (const { id, isBlank, updatedAt } of listFiles()) {
    if (isBlank && updatedAt < yesterday) deleteFile(id);
  }
}

/** Moves the old list into the library. What cannot be read stays where it is. */
export function importOldRecentFiles(): void {
  const old = parseArray(read(OLD_RECENT_FILES));
  if (old.length === 0) return;
  const left = old.filter((entry) => !importOldFile(entry));
  if (left.length === 0) {
    remove(OLD_RECENT_FILES);
  } else if (left.length < old.length) {
    try {
      localStorage.setItem(OLD_RECENT_FILES, JSON.stringify(left));
    } catch {
      // The list only gets shorter, so this fails only if storage is blocked.
    }
  }
}

function importOldFile(entry: unknown): boolean {
  const { name, json, machineType, lastModified } = (entry ?? {}) as Partial<
    Record<string, unknown>
  >;
  if (typeof name !== 'string' || typeof json !== 'string') return false;
  const [kind, tapes] = machineType === 'mtm' ? ['tm', 2] : [String(machineType), 1];
  const result = openText(name, json, { kind, tapes });
  if (result.status !== 'ok') return false;
  // A file saved by the new version keeps its id; the library may have it already.
  const doc = { ...result.doc, id: newDocumentId() };
  return store(doc, typeof lastModified === 'number' ? lastModified : Date.now());
}
