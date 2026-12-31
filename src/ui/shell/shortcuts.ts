import { useEffect } from 'react';
import { moveItems, removeItems } from '../../core/model/edit';
import { editGraph, useDocumentStore } from '../../store/documentStore';
import {
  isGraph,
  select,
  setTool,
  startEditing,
  startTransition,
  useSessionStore,
  type Tool,
} from '../../store/sessionStore';
import type { GraphDocument } from '../../types/document';

const TOOLS = new Map<string, Tool>([
  ['v', 'select'],
  ['s', 'state'],
  ['t', 'transition'],
  ['n', 'note'],
]);
const ARROWS = new Map([
  ['ArrowLeft', { x: -10, y: 0 }],
  ['ArrowRight', { x: 10, y: 0 }],
  ['ArrowUp', { x: 0, y: -10 }],
  ['ArrowDown', { x: 0, y: 10 }],
]);

/** Keys that belong to a field, a menu or a dialog are not for the drawing. */
export function isForThePage(event: KeyboardEvent): boolean {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return false;
  if (document.querySelector('dialog[open], [aria-modal=true]')) return false;
  const { target } = event;
  return !(
    target instanceof Element &&
    target.closest('input, textarea, select, [contenteditable], [role=menu]')
  );
}

/** The keyboard in the editor. `addHere` places a state or note without a pointer. */
export function useEditorKeys(isOn: boolean, addHere: () => void): void {
  useEffect(() => {
    if (!isOn) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      const { doc } = useDocumentStore.getState();
      if (!isForThePage(event) || !isGraph(doc)) return;
      const target = event.target instanceof Element ? event.target : null;
      const focused = target?.closest<HTMLElement>('[data-item-id]')?.dataset.itemId ?? null;
      const isHandled = useSessionStore.getState().connecting
        ? chooseTarget(event, doc)
        : focused !== null
          ? onItem(event, doc, focused) || onDrawing(event)
          : onDrawing(event) || (!target?.closest('button, a') && place(event, addHere));
      if (isHandled) event.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOn, addHere]);
}

function place(event: KeyboardEvent, addHere: () => void): boolean {
  const { tool } = useSessionStore.getState();
  if (event.key !== 'Enter' || (tool !== 'state' && tool !== 'note')) return false;
  addHere();
  return true;
}

function onItem(event: KeyboardEvent, doc: GraphDocument, id: string): boolean {
  const state = doc.states.find((s) => s.id === id);
  const { selection } = useSessionStore.getState();
  switch (event.key) {
    case 'Enter':
      startEditing(
        id,
        state ? 'name' : doc.transitions.some((t) => t.id === id) ? 'label' : 'note',
      );
      return true;
    case ' ':
      select(event.shiftKey ? [...selection, id] : [id]);
      return true;
    case 'Tab': {
      // The bar of the selected state comes next.
      const bar = document.querySelector<HTMLElement>('[role=toolbar][data-state-bar] button');
      if (event.shiftKey || !state || !selection.has(id) || !bar) return false;
      bar.focus();
      return true;
    }
    case 'Delete':
    case 'Backspace':
      if (selection.has(id)) return false;
      editGraph((d) => removeItems(d, new Set([id])));
      return true;
    case 't':
    case 'T':
      if (!state) return false;
      // The tool too, so that the pointer can finish what the key began.
      useSessionStore.setState({
        tool: 'transition',
        connecting: { from: id, over: id, at: { x: state.x, y: state.y }, phase: 'armed' },
      });
      return true;
    default:
      return false;
  }
}

function onDrawing(event: KeyboardEvent): boolean {
  const { selection, tool } = useSessionStore.getState();
  const wanted = event.key.length === 1 ? TOOLS.get(event.key.toLowerCase()) : undefined;
  if (wanted) {
    setTool(wanted);
    return true;
  }
  const by = ARROWS.get(event.key);
  if (by && selection.size > 0) {
    editGraph(
      (doc) =>
        moveItems(
          doc,
          new Map(
            [...doc.states, ...doc.notes]
              .filter((item) => selection.has(item.id))
              .map(({ id, x, y }) => [id, { x: x + by.x, y: y + by.y }]),
          ),
        ),
      { merge: `move ${[...selection].join(' ')}` },
    );
    return true;
  }
  if (event.key === 'Escape') {
    if (selection.size > 0) select([]);
    else if (tool !== 'select') setTool('select');
    else return false;
    return true;
  }
  if ((event.key === 'Delete' || event.key === 'Backspace') && selection.size > 0) {
    editGraph((doc) => removeItems(doc, selection));
    document.querySelector<HTMLElement>('[data-canvas]')?.focus();
    return true;
  }
  return false;
}

/** While a transition is drawn: Tab and the arrows go through the states, Enter takes one. */
function chooseTarget(event: KeyboardEvent, doc: GraphDocument): boolean {
  const { connecting } = useSessionStore.getState();
  if (!connecting) return false;
  if (event.key === 'Escape') {
    useSessionStore.setState({ connecting: null });
    return true;
  }
  if (event.key === 'Enter') {
    if (connecting.over !== null) {
      setTool('select');
      startTransition(connecting.from, connecting.over);
    }
    return true;
  }
  const isBack =
    event.key === 'ArrowLeft' || event.key === 'ArrowUp' || (event.key === 'Tab' && event.shiftKey);
  if (!isBack && event.key !== 'Tab' && !ARROWS.has(event.key)) return false;
  const count = doc.states.length;
  const now = doc.states.findIndex((s) => s.id === (connecting.over ?? connecting.from));
  const { id, x, y } = doc.states[(now + (isBack ? count - 1 : 1)) % count];
  useSessionStore.setState({
    connecting: { ...connecting, over: id, at: { x, y }, phase: 'armed' },
  });
  return true;
}
