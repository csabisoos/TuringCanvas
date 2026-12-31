import { useCallback, useRef, useState, type KeyboardEvent, type ReactElement } from 'react';
import {
  removeItems,
  renameProblem,
  renameState,
  setAccepting,
  setInitial,
  setOutput,
} from '../../core/model/edit';
import { STATE_RADIUS } from '../../core/model/notation';
import { edit, editGraph } from '../../store/documentStore';
import { startEditing, stopEditing, useSessionStore } from '../../store/sessionStore';
import type { DocState, GraphDocument } from '../../types/document';
import { Anchored } from '../canvas/Anchored';
import { allItems, focusItem } from '../canvas/focus';
import { Button } from '../components/Button';
import { Field } from '../components/Field';
import { useOutside } from './useOutside';

const areaOf = ({ x, y }: DocState): { x: number; y: number; width: number; height: number } => ({
  x: x - STATE_RADIUS - 8,
  y: y - STATE_RADIUS - 8,
  width: 2 * STATE_RADIUS + 16,
  height: 2 * STATE_RADIUS + 16,
});

/** What can be done with the one selected state, or the field for its name or output. */
export function StatePopover({ doc }: { doc: GraphDocument }): ReactElement | null {
  const selection = useSessionStore((s) => s.selection);
  const editing = useSessionStore((s) => s.editing);
  const isSelecting = useSessionStore((s) => s.tool === 'select');
  const edited = doc.states.find((s) => s.id === editing?.id);
  if (edited && (editing?.field === 'name' || editing?.field === 'output')) {
    return (
      <StateField key={edited.id + editing.field} doc={doc} state={edited} field={editing.field} />
    );
  }
  const state = doc.states.find((s) => selection.has(s.id));
  if (!isSelecting || editing || selection.size !== 1 || !state) return null;
  return <StateBar key={state.id} doc={doc} state={state} />;
}

function StateBar({ doc, state }: { doc: GraphDocument; state: DocState }): ReactElement {
  const { id, initial, accepting } = state;
  /** The bar is far from its state in the page, so Tab goes there and back by hand. */
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      focusItem(id);
      return;
    }
    if (event.key !== 'Tab') return;
    const buttons = [...event.currentTarget.querySelectorAll('button')];
    const isEnd =
      document.activeElement === (event.shiftKey ? buttons[0] : buttons[buttons.length - 1]);
    if (!isEnd) return;
    const items = allItems();
    const here = items.findIndex((item) => item.dataset.itemId === id);
    const next = event.shiftKey ? items[here] : items[here + 1];
    if (here < 0 || !(next as HTMLElement | undefined)) return;
    event.preventDefault();
    next.focus();
  };
  return (
    <Anchored
      area={areaOf(state)}
      role="toolbar"
      data-state-bar
      aria-label={`State ${state.name}`}
      onKeyDown={onKeyDown}
      className="flex gap-0.5 rounded-md border border-line bg-paper p-1 shadow-float"
    >
      <Button
        onClick={() => {
          startEditing(id, 'name');
        }}
      >
        Rename
      </Button>
      <Button
        variant="tool"
        pressed={initial}
        onClick={() => {
          editGraph((d) => setInitial(d, initial ? null : id));
        }}
      >
        Initial
      </Button>
      {doc.kind !== 'mealy' && doc.kind !== 'moore' && (
        <Button
          variant="tool"
          pressed={accepting}
          onClick={() => {
            editGraph((d) => setAccepting(d, id, !accepting));
          }}
        >
          Accepting
        </Button>
      )}
      {doc.kind === 'moore' && (
        <Button
          onClick={() => {
            startEditing(id, 'output');
          }}
        >
          Output
        </Button>
      )}
      <Button
        icon="trash"
        label="Delete state"
        onClick={() => {
          editGraph((d) => removeItems(d, new Set([id])));
        }}
      />
    </Anchored>
  );
}

function StateField({
  doc,
  state,
  field,
}: {
  doc: GraphDocument;
  state: DocState;
  field: 'name' | 'output';
}): ReactElement {
  const { id, name, output } = state;
  const text = field === 'name' ? name : (output ?? '');
  const [draft, setDraft] = useState(text);
  const ref = useRef<HTMLDivElement>(null);
  const problem = field === 'name' ? renameProblem(doc, id, draft) : null;

  const save = useCallback(() => {
    if (field === 'name') {
      editGraph((d) => renameState(d, id, draft));
      return;
    }
    const next = draft.trim();
    edit((d) => (d.kind === 'moore' ? setOutput(d, id, /^[ελ]$/.test(next) ? '' : next) : d));
  }, [draft, field, id]);
  const leave = useCallback(() => {
    if (draft !== text) save();
    stopEditing();
  }, [draft, save, text]);
  useOutside(ref, leave);

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Enter') {
      if (problem !== null) return;
      save();
    } else if (event.key !== 'Escape') return;
    event.stopPropagation();
    event.preventDefault();
    stopEditing();
    focusItem(id);
  };
  return (
    <Anchored area={areaOf(state)} over>
      <div
        ref={ref}
        onKeyDown={onKeyDown}
        className="relative w-28 text-center [&_input]:px-1 [&_input]:text-center"
      >
        <Field
          label={field === 'name' ? `Name of ${name}` : `Output of ${name}`}
          hideLabel
          math
          autoFocus
          selectOnFocus
          value={draft}
          onChange={setDraft}
        />
        {(problem ?? (field === 'output' ? 'Leave empty for ε.' : null)) && (
          <p
            role={problem ? 'alert' : undefined}
            className={`absolute top-full left-1/2 mt-1 w-max max-w-60 -translate-x-1/2 rounded border border-line bg-paper px-2 py-1 text-sm shadow-float ${problem ? 'text-no' : 'text-soft'}`}
          >
            {problem ?? 'Leave empty for ε.'}
          </p>
        )}
      </div>
    </Anchored>
  );
}
