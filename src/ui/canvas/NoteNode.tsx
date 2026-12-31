import { memo, useState, type ReactElement } from 'react';
import type { Node, NodeProps } from '@xyflow/react';
import { removeItems, setNoteText } from '../../core/model/edit';
import { editGraph } from '../../store/documentStore';
import { stopEditing, useSessionStore } from '../../store/sessionStore';
import type { DocNote } from '../../types/document';
import { useItemRole } from './useItemRole';

export type NoteNodeType = Node<{ item: DocNote }, 'note'>;

export const NoteNode = memo(function NoteNode({
  data: { item },
  selected,
}: NodeProps<NoteNodeType>): ReactElement {
  const isEditing = useSessionStore((s) => s.editing?.id === item.id);
  const role = useItemRole(selected);
  return (
    <div
      {...role}
      aria-label={`Note: ${item.text || 'empty'}`}
      data-item-id={item.id}
      className={`w-56 rounded border bg-paper px-3 py-2 text-[15px] ${selected ? 'border-spot ring-1 ring-spot' : 'border-edge'}`}
    >
      {isEditing ? (
        <NoteField id={item.id} text={item.text} />
      ) : (
        <p className="min-h-5 wrap-anywhere whitespace-pre-wrap">{item.text}</p>
      )}
    </div>
  );
});

/** Every opening of a note is one step for undo; for a new one together with adding it. */
let openings = 0;

function NoteField({ id, text }: { id: string; text: string }): ReactElement {
  const [merge] = useState(() => (text === '' ? `note ${id}` : `text ${(++openings).toString()}`));
  return (
    <textarea
      autoFocus
      aria-label="Note"
      value={text}
      rows={Math.max(2, text.split('\n').length)}
      className="nodrag nowheel nopan block w-full resize-none bg-transparent outline-none"
      onChange={(event) => {
        editGraph((doc) => setNoteText(doc, id, event.target.value), { merge });
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') event.currentTarget.blur();
      }}
      onBlur={() => {
        stopEditing();
        if (text.trim() === '') editGraph((doc) => removeItems(doc, new Set([id])), { merge });
      }}
    />
  );
}
