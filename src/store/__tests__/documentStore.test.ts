import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addNote, addState, createDocument, moveItems, renameState } from '../../core/model/edit';
import type { GraphDocument, TcDocument } from '../../types/document';
import {
  closeDocument,
  discardEdits,
  edit,
  editGraph,
  openDocument,
  redo,
  saveNow,
  undo,
  useDocumentStore,
} from '../documentStore';
import { listFiles, loadFile, saveFile } from '../library';

const state = (): ReturnType<typeof useDocumentStore.getState> => useDocumentStore.getState();

function graph(): GraphDocument {
  const { doc } = state();
  if (!doc || doc.kind === 'grammar' || doc.kind === 'regex') throw new Error('no graph open');
  return doc;
}
const names = (): string[] => graph().states.map((s) => s.name);
const add = (): void => {
  editGraph((doc) => addState(doc, { x: 0, y: 0 }).doc);
};
const rename = (doc: TcDocument, name: string): TcDocument => ({ ...doc, name });

describe('document store', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ now: 1000 });
    openDocument(createDocument('fa', { name: 'homework' }), null);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    closeDocument();
    vi.useRealTimers();
  });

  describe('history', () => {
    it('starts empty', () => {
      expect(state()).toMatchObject({ past: [], future: [], saveState: 'saved' });
      undo();
      redo();
      expect(names()).toEqual([]);
    });

    it('goes back and forth through several edits', () => {
      add();
      add();
      const [q0] = graph().states;
      editGraph((doc) => renameState(doc, q0.id, 'even'));
      undo();
      expect(names()).toEqual(['q0', 'q1']);
      undo();
      expect(names()).toEqual(['q0']);
      redo();
      redo();
      expect(names()).toEqual(['even', 'q1']);
      expect(state().future).toEqual([]);
    });

    it('forgets the undone edits when something new happens', () => {
      add();
      add();
      undo();
      editGraph((doc) => addNote(doc, { x: 0, y: 0 }, 'new').doc);
      redo();
      expect(names()).toEqual(['q0']);
      expect(graph().notes).toHaveLength(1);
    });

    it('ignores edits that change nothing', () => {
      add();
      undo();
      const { past, future } = state();
      edit((doc) => doc);
      expect(state().past).toBe(past);
      expect(state().future).toBe(future);
    });

    it('keeps 100 steps', () => {
      for (let i = 0; i < 120; i++) add();
      expect(state().past).toHaveLength(100);
      for (let i = 0; i < 120; i++) undo();
      expect(names()).toHaveLength(20);
    });

    it('joins consecutive edits with the same key', () => {
      add();
      const [q0] = graph().states;
      const move = (x: number, merge: string): void => {
        editGraph((doc) => moveItems(doc, new Map([[q0.id, { x, y: 0 }]])), { merge });
      };
      move(1, 'first drag');
      move(2, 'first drag');
      move(3, 'second drag');
      expect(state().past).toHaveLength(3);
      undo();
      expect(graph().states[0].x).toBe(2);
      undo();
      expect(graph().states[0].x).toBe(0);
      move(5, 'second drag');
      expect(state().past).toHaveLength(2);
    });

    it('does not reach back into a file opened before', () => {
      add();
      openDocument(createDocument('fa', { name: 'other' }), null);
      undo();
      expect(state().doc?.name).toBe('other');
      expect(
        listFiles()
          .map((f) => f.name)
          .sort(),
      ).toEqual(['homework', 'other']);
    });

    it('leaves grammars alone when a drawing is edited', () => {
      openDocument(createDocument('grammar'), null);
      add();
      expect(state().past).toEqual([]);
    });
  });

  describe('saving', () => {
    it('saves half a second after the last edit', () => {
      add();
      expect(state().saveState).toBe('saving');
      vi.advanceTimersByTime(400);
      add();
      vi.advanceTimersByTime(400);
      expect((loadFile(graph().id)?.doc as GraphDocument).states).toEqual([]);
      vi.advanceTimersByTime(100);
      expect(state().saveState).toBe('saved');
      expect(loadFile(graph().id)?.doc).toEqual(graph());
    });

    it('saves what undo brings back', () => {
      add();
      saveNow();
      undo();
      vi.advanceTimersByTime(500);
      expect(loadFile(graph().id)?.doc).toEqual(graph());
      expect(names()).toEqual([]);
    });

    it('saves at once when the file is closed or the page goes away', () => {
      add();
      window.dispatchEvent(new Event('pagehide'));
      expect(listFiles()).toHaveLength(1);
      const { id } = graph();
      add();
      closeDocument();
      expect(state().doc).toBeNull();
      expect((loadFile(id)?.doc as GraphDocument).states).toHaveLength(2);
    });

    it('stores an empty file for its address, and marks it blank while it has no name', () => {
      const untitled = createDocument('fa');
      openDocument(untitled, null);
      const blank = (): string[] => listFiles().flatMap((f) => (f.isBlank ? [f.name] : []));
      expect(loadFile(untitled.id)?.doc).toEqual(untitled);
      expect(listFiles()).toHaveLength(2);
      expect(blank()).toEqual(['Untitled']);
      add();
      saveNow();
      expect(blank()).toEqual([]);
    });

    it('stores an opened or converted drawing without waiting for an edit', () => {
      const doc = addState(createDocument('fa', { name: 'opened' }) as GraphDocument, {
        x: 0,
        y: 0,
      });
      openDocument(doc.doc, null);
      expect(listFiles().map((f) => f.name)).toContain('opened');
      expect(state()).toMatchObject({ saveState: 'saved', past: [] });
    });

    it('asks before the page closes only if the drawing is not saved', () => {
      const leave = (): boolean =>
        window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
      add();
      expect(leave()).toBe(true);
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new DOMException('full', 'QuotaExceededError');
      });
      add();
      expect(leave()).toBe(false);
    });

    it('keeps the drawing if the browser cannot store it, and tries again', () => {
      const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new DOMException('full', 'QuotaExceededError');
      });
      add();
      vi.advanceTimersByTime(500);
      expect(state().saveState).toBe('failed');
      expect(names()).toEqual(['q0']);
      expect(closeDocument()).toBe(false);
      expect(openDocument(createDocument('pda'), null)).toBe(false);
      expect(names()).toEqual(['q0']);
      full.mockRestore();
      saveNow();
      expect(state().saveState).toBe('saved');
      expect(listFiles()).toHaveLength(1);
    });

    it('does not lose an edit that nobody tried to save yet', () => {
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new DOMException('full', 'QuotaExceededError');
      });
      add();
      expect(state().saveState).toBe('saving');
      expect(openDocument(createDocument('pda'), null)).toBe(false);
      expect(names()).toEqual(['q0']);
      discardEdits();
      expect(openDocument(createDocument('pda'), null)).toBe(true);
      expect(graph().kind).toBe('pda');
    });

    it('goes on with a copy if another tab changed the file', () => {
      add();
      saveNow();
      const original = graph();
      const { loadedAt } = state();
      saveFile(rename(original, 'theirs'), loadedAt);

      add();
      vi.advanceTimersByTime(500);
      expect(state().doc).toMatchObject({ name: 'homework (copy)' });
      expect(state().savedAsCopy).toBe(true);
      expect(graph().id).not.toBe(original.id);

      // Undo must not lead back to the file of the other tab.
      undo();
      vi.advanceTimersByTime(500);
      expect(names()).toEqual(['q0']);
      expect(loadFile(original.id)?.doc.name).toBe('theirs');
      expect(
        listFiles()
          .map((f) => f.name)
          .sort(),
      ).toEqual(['homework (copy)', 'theirs']);
    });
  });
});
