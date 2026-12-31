import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addState, createDocument } from '../../core/model/edit';
import type { GraphDocument } from '../../types/document';
import {
  deleteFile,
  dropOldBlankFiles,
  importOldRecentFiles,
  listFiles,
  loadFile,
  saveFile,
} from '../library';

const OLD_KEY = 'turingcanvas_recent_files';

const automaton = (name: string): GraphDocument =>
  addState(createDocument('fa', { name }) as GraphDocument, { x: 1, y: 2 }).doc;

/** Saves and returns the time, for tests in which saving works. */
function save(doc: GraphDocument, loadedAt: number | null): number {
  const result = saveFile(doc, loadedAt);
  if (!result.ok) throw new Error('not saved');
  return result.updatedAt;
}

function fillStorage(): void {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('full', 'QuotaExceededError');
  });
}

describe('library', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ now: 1000 });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('keeps files and lists the newest first', () => {
    const [a, b] = [automaton('a'), automaton('b')];
    const time = save(a, null);
    vi.advanceTimersByTime(10);
    save(b, null);
    expect(listFiles().map((f) => f.name)).toEqual(['b', 'a']);
    vi.advanceTimersByTime(10);
    save({ ...a, name: 'a2' }, time);
    expect(listFiles()).toEqual([
      { id: a.id, name: 'a2', kind: 'fa', updatedAt: 1020 },
      { id: b.id, name: 'b', kind: 'fa', updatedAt: 1010 },
    ]);
    expect(loadFile(a.id)).toEqual({ doc: { ...a, name: 'a2' }, updatedAt: 1020 });
    expect(loadFile('nothing')).toBeNull();
  });

  it('drops blank files after a day', () => {
    saveFile(createDocument('fa'), null);
    save(automaton('a'), null);
    dropOldBlankFiles();
    expect(listFiles()).toHaveLength(2);
    vi.advanceTimersByTime(25 * 60 * 60 * 1000);
    dropOldBlankFiles();
    expect(listFiles().map((f) => f.name)).toEqual(['a']);
  });

  it('deletes a file', () => {
    const doc = automaton('a');
    save(doc, null);
    deleteFile(doc.id);
    expect(listFiles()).toEqual([]);
    expect(loadFile(doc.id)).toBeNull();
    expect(localStorage.getItem(`turingcanvas-file:${doc.id}`)).toBeNull();
  });

  it('saves under a new name if another tab saved a newer version', () => {
    const doc = automaton('homework');
    const loadedAt = save(doc, null);
    const theirs = { ...doc, notes: [{ id: 'n', x: 0, y: 0, text: 'theirs' }] };
    save(theirs, loadedAt);
    const mine = { ...doc, notes: [{ id: 'n', x: 0, y: 0, text: 'mine' }] };
    const result = saveFile(mine, loadedAt);
    if (!result.ok) throw new Error('not saved');
    expect(result.savedAs).toMatchObject({ name: 'homework (copy)', notes: mine.notes });
    expect(result.savedAs.id).not.toBe(doc.id);
    expect(loadFile(doc.id)?.doc).toEqual(theirs);
    expect(loadFile(result.savedAs.id)?.doc).toEqual(result.savedAs);
  });

  it('says so if nothing can be stored, and leaves nothing behind', () => {
    const doc = automaton('a');
    save(doc, null);
    fillStorage();
    expect(saveFile({ ...doc, name: 'b' }, 1000)).toEqual({ ok: false });
    expect(saveFile(automaton('c'), null)).toEqual({ ok: false });
    vi.restoreAllMocks();
    expect(listFiles().map((f) => f.name)).toEqual(['a']);
    expect(localStorage).toHaveLength(2);
  });

  it('works without storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    fillStorage();
    expect(listFiles()).toEqual([]);
    expect(loadFile('a')).toBeNull();
    expect(saveFile(automaton('a'), null)).toEqual({ ok: false });
    expect(() => {
      importOldRecentFiles();
    }).not.toThrow();
  });

  it.each(['{', '7', '[{"id":3}]', '{}'])('ignores a damaged index: %s', (index) => {
    localStorage.setItem('turingcanvas-files', index);
    expect(listFiles()).toEqual([]);
  });

  describe('the recent files of the old version', () => {
    const entry = (name: string, json: string, machineType = 'fa'): object => ({
      id: name,
      name,
      lastModified: 500,
      machineType,
      nodeCount: 1,
      json,
    });
    const graph = (symbols: string[]): string =>
      JSON.stringify({
        nodes: [
          { id: 'a', label: 'q0', position: { x: 0, y: 0 }, isInitial: true, isAccepting: false },
        ],
        edges: symbols.length > 0 ? [{ id: 'e', source: 'a', target: 'a', symbols }] : [],
      });

    it('move into the library with their kinds, once', () => {
      const files = [
        entry('one.json', graph(['a'])),
        entry('two', graph(['a, Z; Z']), 'pda'),
        entry('empty', graph([]), 'mtm'),
        entry('three.jff', '<structure><type>fa</type><automaton/></structure>'),
      ];
      localStorage.setItem(OLD_KEY, JSON.stringify(files));
      importOldRecentFiles();
      importOldRecentFiles();
      expect(localStorage.getItem(OLD_KEY)).toBeNull();
      const moved = listFiles().map((f) => [f.name, f.kind, f.updatedAt]);
      expect(moved.sort()).toEqual([
        ['empty', 'tm', 500],
        ['one', 'fa', 500],
        ['three', 'fa', 500],
        ['two', 'pda', 500],
      ]);
    });

    it('keep their kind although a label is wrong or says little', () => {
      const files = [
        entry('typo', graph(['a, Z; aZ', 'a, a; aa', 'b, a']), 'pda'),
        entry('new', graph(['ε']), 'pda'),
        entry('letters', graph(['a']), 'moore'),
        // The old version noted the kind that was open before this file.
        entry('misnamed', graph(['a, Z; Z']), 'fa'),
      ];
      localStorage.setItem(OLD_KEY, JSON.stringify(files));
      importOldRecentFiles();
      const kinds = Object.fromEntries(listFiles().map((f) => [f.name, f.kind]));
      expect(kinds).toEqual({ typo: 'pda', new: 'pda', letters: 'moore', misnamed: 'pda' });
      const typo = loadFile(listFiles().find((f) => f.name === 'typo')?.id ?? '')?.doc;
      expect(typo).toMatchObject({
        transitions: [{ labels: [{ read: 'a' }, { read: 'a' }] }],
        notes: [{ text: 'q0 → q0: "b, a"' }],
      });
    });

    it('stay in the old list if they cannot be read', () => {
      const bad = entry('bad', 'junk');
      const unclear = entry('unclear', graph([]), 'regex');
      localStorage.setItem(OLD_KEY, JSON.stringify([entry('good', graph(['a'])), bad, unclear]));
      importOldRecentFiles();
      importOldRecentFiles();
      expect(listFiles().map((f) => f.name)).toEqual(['good']);
      expect(JSON.parse(localStorage.getItem(OLD_KEY) ?? '')).toEqual([bad, unclear]);
    });
  });
});
