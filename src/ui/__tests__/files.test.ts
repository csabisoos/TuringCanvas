import { afterEach, expect, it, vi } from 'vitest';
import { openGraph } from '../../__tests__/helpers/openGraph';
import { addNote } from '../../core/model/edit';
import { discardEdits, editGraph, saveNow, useDocumentStore } from '../../store/documentStore';
import type { AutomataNode } from '../../types/ui';
import { useNotices } from '../components/notices';
import { openConverted } from '../files';

const q0: AutomataNode = {
  id: 'q0',
  label: 'q0',
  position: { x: 0, y: 0 },
  isInitial: true,
  isAccepting: false,
};

afterEach(() => {
  vi.restoreAllMocks();
  discardEdits();
});

it('a refused conversion leaves an unsaved drawing unsaved', () => {
  openGraph('moore', [{ ...q0, mooreOutput: '1' }]);
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('full', 'QuotaExceededError');
  });
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  editGraph((doc) => addNote(doc, { x: 0, y: 0 }, 'mine').doc);
  saveNow();
  const edge = { id: 'e', source: 'q0', target: 'q0', symbols: ['a/;'] };
  expect(openConverted('mealy', [q0], [edge])).toBe(false);
  expect(useDocumentStore.getState().saveState).toBe('failed');
});

it('a conversion does not replace a drawing the user wants to keep', () => {
  openGraph('mealy', [q0]);
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('full', 'QuotaExceededError');
  });
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
  editGraph((doc) => addNote(doc, { x: 0, y: 0 }, 'mine').doc);
  const mine = useDocumentStore.getState().doc;
  expect(openConverted('moore', [q0], [])).toBe(false);
  expect(useDocumentStore.getState().doc).toBe(mine);
  confirm.mockReturnValue(true);
  expect(openConverted('moore', [q0], [])).toBe(true);
  expect(useDocumentStore.getState().doc?.kind).toBe('moore');
});

it('a converted machine whose symbols do not fit into labels is refused with the reason', () => {
  openGraph('fa', [q0]);
  const before = useDocumentStore.getState().doc;
  const edge = { id: 'e', source: 'q0', target: 'q0', symbols: ['a', ','] };
  expect(openConverted('fa', [q0], [edge])).toBe(false);
  expect(useDocumentStore.getState().doc).toBe(before);
  expect(JSON.stringify(useNotices.getState())).toContain('cannot be symbols');
});
