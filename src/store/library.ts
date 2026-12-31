/** The files in the browser's storage: one key for each file, and an index of all of them. */
import { openText } from '../core/io/jff';
import { type ReadResult, readJson, serializeDocument } from '../core/io/json';
import { createDocument } from '../core/model/edit';
import type { DocumentKind, TcDocument } from '../types/document';

export interface FileEntry {
  id: string;
  name: string;
  kind: DocumentKind;
  updatedAt: number;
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

function readArray(key: string): unknown[] {
  try {
    const value: unknown = JSON.parse(read(key) ?? '[]');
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

/** Newest first. */
export function listFiles(): FileEntry[] {
  return readArray(INDEX)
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

function store(doc: TcDocument, updatedAt: number): boolean {
  const key = fileKey(doc.id);
  const before = read(key);
  try {
    localStorage.setItem(key, serializeDocument(doc));
    const entry: FileEntry = { id: doc.id, name: doc.name, kind: doc.kind, updatedAt };
    const others = listFiles().filter((file) => file.id !== doc.id);
    localStorage.setItem(INDEX, JSON.stringify([entry, ...others]));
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
  const savedAs = isNewer
    ? { ...doc, id: createDocument('fa').id, name: `${doc.name} (copy)` }
    : doc;
  // Later than the version before, even within the same millisecond.
  const updatedAt = Math.max(Date.now(), (stored?.updatedAt ?? 0) + 1);
  return store(savedAs, updatedAt) ? { ok: true, updatedAt, savedAs } : { ok: false };
}

export function deleteFile(id: string): void {
  try {
    const others = listFiles().filter((file) => file.id !== id);
    localStorage.setItem(INDEX, JSON.stringify(others));
  } catch {
    return;
  }
  remove(fileKey(id));
}

/** Moves the old list into the library. What cannot be read stays where it is. */
export function importOldRecentFiles(): void {
  const old = readArray(OLD_RECENT_FILES);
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
  let result: ReadResult = openText(name, json);
  if (result.status === 'ask') {
    const { kinds, choose } = result;
    const [kind, tapes] = machineType === 'mtm' ? ['tm', 2] : [machineType, 1];
    const index = kinds.findIndex((k) => k.kind === kind && k.tapes === tapes);
    if (index >= 0) result = choose(index);
  }
  if (result.status !== 'ok') return false;
  // A file saved by the new version keeps its id; the library may have it already.
  const doc = { ...result.doc, id: createDocument('fa').id };
  return store(doc, typeof lastModified === 'number' ? lastModified : Date.now());
}
