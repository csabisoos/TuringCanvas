import { useCallback, useRef, useState, type KeyboardEvent, type ReactElement } from 'react';
import { connect, setLabels } from '../../core/model/edit';
import { formatLabels, labelHint, parseLabels } from '../../core/model/labels';
import { LINE_HEIGHT, STATE_RADIUS, transitionLayout } from '../../core/model/notation';
import { editGraph } from '../../store/documentStore';
import { select, stopEditing, useSessionStore } from '../../store/sessionStore';
import type { GraphDocument, GraphKind, Point } from '../../types/document';
import { Anchored } from '../canvas/Anchored';
import { focusItem } from '../canvas/focus';
import { nameOfState } from '../canvas/names';
import { Field } from '../components/Field';
import { StateName } from '../components/MathText';
import { useOutside } from './useOutside';

const TITLES: Record<GraphKind, string> = {
  fa: 'Read',
  moore: 'Read',
  pda: 'Read, pop; push',
  tm: 'Read; write, move',
  mealy: 'Input/output',
};

/** The label field of the transition being edited, or of a new one. */
export function LabelPopover({ doc }: { doc: GraphDocument }): ReactElement | null {
  const editing = useSessionStore((s) => (s.editing?.field === 'label' ? s.editing.id : null));
  const added = useSessionStore((s) => s.newTransition);
  const existing = doc.transitions.find((t) => t.id === editing);
  if (existing) {
    const text = formatLabels(doc.kind, existing.labels);
    return <Popover key={existing.id} doc={doc} {...existing} text={text} />;
  }
  if (!added) return null;
  return <Popover key={`${added.from} ${added.to}`} doc={doc} {...added} id="" text="" />;
}

function Popover({
  doc,
  id,
  from,
  to,
  text,
}: {
  doc: GraphDocument;
  /** '' for a new transition. */
  id: string;
  from: string;
  to: string;
  text: string;
}): ReactElement {
  const [draft, setDraft] = useState(text);
  const [hasTried, setHasTried] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { kind } = doc;
  const tapes = doc.kind === 'tm' ? doc.tapes : 1;
  const result = parseLabels(kind, draft, tapes);

  /** True if the text could be read. Then it is in the document. */
  const save = useCallback((): boolean => {
    const parsed = parseLabels(kind, draft, tapes);
    if (!parsed.ok) return false;
    let savedId = id;
    editGraph((current) => {
      if (id !== '') return setLabels(current, id, parsed.labels);
      const connected = connect(current, from, to, parsed.labels);
      savedId = connected.id;
      return connected.doc;
    });
    select([savedId]);
    return true;
  }, [draft, from, id, kind, tapes, to]);

  /** An empty label is ε, but only Enter says that it is meant. */
  const leave = useCallback(() => {
    if (draft !== text) save();
    stopEditing();
  }, [draft, save, text]);
  useOutside(ref, leave);

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (!save()) {
        setHasTried(true);
        return;
      }
    } else if (event.key !== 'Escape') return;
    event.stopPropagation();
    stopEditing();
    focusItem([...useSessionStore.getState().selection][0] ?? from);
  };

  return (
    <Anchored
      area={areaOf(doc, from, to)}
      className="w-[290px] max-w-[calc(100%-16px)] rounded-md border-[1.5px] border-spot bg-paper px-4 py-3.5 shadow-float"
    >
      <div ref={ref} onKeyDown={onKeyDown}>
        <Field
          label={
            <b>
              {TITLES[kind]} on <StateName name={nameOfState(doc, from)} /> to{' '}
              <StateName name={nameOfState(doc, to)} />
            </b>
          }
          math
          autoFocus
          selectOnFocus
          multiline={kind === 'pda' || kind === 'tm'}
          rows={Math.min(6, Math.max(2, draft.split('\n').length))}
          value={draft}
          onChange={setDraft}
          error={hasTried && !result.ok ? result.error : null}
          hint={hasTried && !result.ok ? undefined : labelHint(kind, tapes)}
        />
      </div>
    </Anchored>
  );
}

/** What the popover must not cover: the label, the line and both states. */
function areaOf(
  doc: GraphDocument,
  from: string,
  to: string,
): { x: number; y: number; width: number; height: number } {
  const at = (id: string): Point => doc.states.find((s) => s.id === id) ?? { x: 0, y: 0 };
  const drawn = doc.transitions.find((t) => t.from === from && t.to === to);
  const { label, lines } = transitionLayout(doc, drawn ?? { id: '', from, to, labels: [] }, at);
  const half = (lines.length * LINE_HEIGHT) / 2;
  const [a, b] = [at(from), at(to)];
  const top = Math.min(a.y - STATE_RADIUS, b.y - STATE_RADIUS, label.y - half);
  const bottom = Math.max(a.y + STATE_RADIUS, b.y + STATE_RADIUS, label.y + half);
  return { x: label.x, y: top, width: 0, height: bottom - top };
}
