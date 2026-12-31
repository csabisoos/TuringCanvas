import { afterEach, expect, it, vi } from 'vitest';
import { addNote, createDocument } from '../../core/model/edit';
import {
  discardEdits,
  editGraph,
  openDocument,
  saveNow,
  useDocumentStore,
} from '../../store/documentStore';
import { useNotices } from '../components/notices';
import { openAsNewFile } from '../files';

afterEach(() => {
  vi.restoreAllMocks();
  discardEdits();
});

it('a conversion does not replace a drawing the user wants to keep', () => {
  openDocument(createDocument('mealy'), null);
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('full', 'QuotaExceededError');
  });
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
  editGraph((doc) => addNote(doc, { x: 0, y: 0 }, 'mine').doc);
  saveNow();
  const mine = useDocumentStore.getState().doc;
  openAsNewFile(createDocument('moore'));
  expect(useDocumentStore.getState()).toMatchObject({ doc: mine, saveState: 'failed' });
  expect(JSON.stringify(useNotices.getState())).not.toContain('Opened as a new file');
  confirm.mockReturnValue(true);
  openAsNewFile(createDocument('moore'));
  expect(useDocumentStore.getState().doc?.kind).toBe('moore');
  expect(JSON.stringify(useNotices.getState())).toContain('Opened as a new file');
});
