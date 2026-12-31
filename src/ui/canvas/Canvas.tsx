import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactElement,
  type ReactNode,
} from 'react';
import {
  applyNodeChanges,
  Background,
  BackgroundVariant,
  getViewportForBounds,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  useStore,
  useStoreApi,
  useViewport,
  ViewportPortal,
  type NodeChange,
  type Viewport,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import type { LayoutAlgorithm } from '../../core/layout/graphLayout';
import { addNote, addState, arrange, moveItems } from '../../core/model/edit';
import { drawingBounds, STATE_RADIUS, transitionLayout } from '../../core/model/notation';
import { edit, editGraph, useDocumentStore } from '../../store/documentStore';
import {
  isGraph,
  select,
  setTool,
  startEditing,
  startTransition,
  useSessionStore,
} from '../../store/sessionStore';
import { useSettings } from '../../store/settingsStore';
import type { GraphDocument, Point } from '../../types/document';
import { Button } from '../components/Button';
import { Menu, type MenuItem } from '../components/Menu';
import { EmptyCanvas } from '../editor/EmptyCanvas';
import { LabelPopover } from '../editor/LabelPopover';
import { StatePopover } from '../editor/StatePopover';
import { useEditorKeys } from '../shell/shortcuts';
import { connectStep, type ConnectEvent } from './connect';
import { nameOfState } from './names';
import { NoteNode, type NoteNodeType } from './NoteNode';
import { StateNode, type StateNodeType } from './StateNode';
import { TransitionEdge } from './TransitionEdge';
import { TransitionShape, type TransitionMark } from './TransitionShape';
import type { StateMark } from './StateShape';

type CanvasNode = StateNodeType | NoteNodeType;
/** What a run marks. */
export interface Marks {
  states: ReadonlyMap<string, StateMark>;
  transitions: ReadonlyMap<string, TransitionMark>;
}
const NO_MARKS: Marks = { states: new Map(), transitions: new Map() };

const NO_SELECTION: ReadonlySet<string> = new Set();

const NODE_TYPES = { state: StateNode, note: NoteNode };
const MULTI_KEYS = ['Shift', 'Meta', 'Control'];
const SIZE = 2 * STATE_RADIUS;
const ZOOM = { min: 0.2, max: 2.5 };
/** Room for the tools above the drawing. */
const PADDING = { top: '84px', right: '32px', bottom: '72px', left: '32px' } as const;

/** Where the user left each file, until the page closes. */
const viewports = new Map<string, Viewport>();

interface Props {
  /** While a machine runs. */
  readOnly: boolean;
  marks?: Marks;
  /** What floats over the drawing. */
  children?: ReactNode;
}

export function Canvas(props: Props): ReactElement | null {
  const doc = useDocumentStore((s) => (isGraph(s.doc) ? s.doc : null));
  const openCount = useDocumentStore((s) => s.openCount);
  const isPresenting = useSessionStore((s) => s.presenting);
  if (!doc) return null;
  return (
    <ReactFlowProvider key={`${openCount.toString()} ${isPresenting.toString()}`}>
      <Drawing doc={doc} isPresenting={isPresenting} {...props} />
    </ReactFlowProvider>
  );
}

function Drawing({
  doc,
  readOnly,
  isPresenting,
  marks = NO_MARKS,
  children,
}: Props & { doc: GraphDocument; isPresenting: boolean }): ReactElement {
  const flow = useReactFlow();
  const tool = useSessionStore((s) => s.tool);
  // A run marks states of its own.
  const selection = useSessionStore((s) => (readOnly ? NO_SELECTION : s.selection));
  const showGrid = useSettings((s) => s.showGrid);
  const [isDragging, setIsDragging] = useState(false);
  const isConnecting = !readOnly && tool === 'transition';

  // Positions while dragging live here and reach the document when the pointer is released.
  const [nodes, setNodes] = useState(() => toNodes([], doc, selection, marks));
  const [source, setSource] = useState({ doc, selection, marks });
  if (source.doc !== doc || source.selection !== selection || source.marks !== marks) {
    setSource({ doc, selection, marks });
    setNodes(toNodes(nodes, doc, selection, marks));
  }

  const onNodesChange = useCallback((changes: NodeChange<CanvasNode>[]) => {
    setNodes((all) => applyNodeChanges(changes, all));
    const selected = changes.filter((c) => c.type === 'select');
    if (selected.length === 0) return;
    const next = new Set(useSessionStore.getState().selection);
    for (const change of selected) {
      if (change.selected) next.add(change.id);
      else next.delete(change.id);
    }
    select(next);
  }, []);

  const drop = useCallback((moved: CanvasNode[]) => {
    setIsDragging(false);
    const at = new Map(
      moved.map(({ id, position: { x, y } }) => [id, { x: Math.round(x), y: Math.round(y) }]),
    );
    editGraph((d) => moveItems(d, at));
  }, []);

  /** Adds what the tool draws. */
  const place = useCallback((at: Point) => {
    const { doc: current } = useDocumentStore.getState();
    if (!isGraph(current)) return;
    const isNote = useSessionStore.getState().tool === 'note';
    const { doc: next, id } = isNote ? addNote(current, at) : addState(current, at);
    // The text typed into a new note belongs to the same step for undo.
    edit(() => next, { merge: isNote ? `note ${id}` : undefined });
    select([id]);
    if (!isNote) return;
    startEditing(id, 'note');
    setTool('select');
  }, []);
  const placeAtPointer = (event: { clientX: number; clientY: number }): void => {
    const { x, y } = flow.screenToFlowPosition({ x: event.clientX, y: event.clientY });
    place({ x: Math.round(x), y: Math.round(y) });
  };
  const placeHere = usePlaceHere(place);
  useEditorKeys(!readOnly, placeHere);
  const connecting = useConnecting(isConnecting);

  return (
    <div
      className="relative min-h-[45%] flex-1"
      {...connecting}
      onDoubleClick={(event) => {
        if (readOnly || tool !== 'select' || !isPane(event.target)) return;
        placeAtPointer(event);
      }}
    >
      <ReactFlow
        tabIndex={0}
        role="group"
        aria-label="Drawing"
        data-canvas
        className="focus-visible:-outline-offset-3"
        nodes={nodes}
        nodeTypes={NODE_TYPES}
        nodeOrigin={[0.5, 0.5]}
        onNodesChange={onNodesChange}
        nodesConnectable={false}
        nodesFocusable={false}
        attributionPosition="bottom-left"
        nodesDraggable={!readOnly && !isConnecting}
        elementsSelectable={!readOnly && !isConnecting}
        disableKeyboardA11y
        deleteKeyCode={null}
        panActivationKeyCode={null}
        multiSelectionKeyCode={MULTI_KEYS}
        nodeDragThreshold={3}
        paneClickDistance={4}
        nodeClickDistance={4}
        zoomOnDoubleClick={false}
        minZoom={ZOOM.min}
        maxZoom={ZOOM.max}
        onNodeDragStart={(event, node) => {
          setIsDragging(true);
          if (!event.shiftKey && !event.metaKey && !event.ctrlKey) keepOnlyNodes(node.id);
        }}
        onNodeDragStop={(_, __, moved) => {
          drop(moved);
        }}
        onSelectionDragStart={() => {
          setIsDragging(true);
        }}
        onSelectionDragStop={(_, moved) => {
          drop(moved);
        }}
        onNodeClick={(event, node) => {
          if (readOnly || isConnecting) return;
          if (!event.shiftKey && !event.metaKey && !event.ctrlKey) select([node.id]);
        }}
        onNodeDoubleClick={(_, node) => {
          if (readOnly || isConnecting) return;
          startEditing(node.id, node.type === 'note' ? 'note' : 'name');
        }}
        onPaneClick={(event) => {
          if (readOnly || isConnecting) return;
          if (tool === 'select') select([]);
          else if (event.detail < 2) placeAtPointer(event);
        }}
        onViewportChange={(viewport) => {
          if (!isPresenting) viewports.set(doc.id, viewport);
        }}
      >
        <FirstView id={doc.id} isPresenting={isPresenting} />
        {readOnly && <KeepInView doc={doc} marks={marks} />}
        {showGrid && (
          <Background variant={BackgroundVariant.Dots} gap={20} size={1.5} color="var(--edge)" />
        )}
        <Transitions doc={doc} nodes={nodes} marks={marks} readOnly={readOnly} />
        <PendingLine doc={doc} />
        {!isPresenting && <ZoomBox canArrange={!readOnly && doc.states.length > 1} />}
        {!readOnly && doc.states.length + doc.notes.length === 0 && (
          <EmptyCanvas addState={placeHere} />
        )}
        {!readOnly && !isDragging && (
          <>
            <StatePopover doc={doc} />
            <LabelPopover doc={doc} />
          </>
        )}
        {children}
      </ReactFlow>
      <Target doc={doc} />
    </div>
  );
}

const isPane = (target: EventTarget): boolean =>
  target instanceof Element && target.classList.contains('react-flow__pane');

/** React Flow knows nothing of the transitions, so they are deselected here. */
function keepOnlyNodes(draggedId: string): void {
  const { selection } = useSessionStore.getState();
  if (!selection.has(draggedId)) select([draggedId]);
}

/** Keeps the objects of nodes that did not change, so that these are not drawn again. */
function toNodes(
  before: CanvasNode[],
  doc: GraphDocument,
  selection: ReadonlySet<string>,
  marks: Marks,
): CanvasNode[] {
  const known = new Map(before.map((node) => [node.id, node]));
  const states = doc.states.map((item): CanvasNode => {
    const old = known.get(item.id);
    const selected = selection.has(item.id);
    const mark = marks.states.get(item.id) ?? 'none';
    if (
      old?.type === 'state' &&
      old.data.item === item &&
      old.data.mark === mark &&
      old.selected === selected &&
      old.position.x === item.x &&
      old.position.y === item.y
    ) {
      return old;
    }
    return {
      id: item.id,
      type: 'state',
      className: 'nopan',
      position: { x: item.x, y: item.y },
      width: SIZE,
      height: SIZE,
      measured: { width: SIZE, height: SIZE },
      selected,
      data: { item, kind: doc.kind, mark },
    };
  });
  const notes = doc.notes.map((item): CanvasNode => {
    const old = known.get(item.id);
    const selected = selection.has(item.id);
    if (
      old?.type === 'note' &&
      old.data.item === item &&
      old.selected === selected &&
      old.position.x === item.x &&
      old.position.y === item.y
    ) {
      return old;
    }
    return {
      id: item.id,
      type: 'note',
      className: 'nopan',
      origin: [0, 0],
      position: { x: item.x, y: item.y },
      // A note grows with its text; React Flow hides it if its last size is lost.
      measured: old?.measured,
      selected,
      data: { item },
    };
  });
  return [...states, ...notes];
}

// ── Drawing transitions ──────────────────────────────────────────────────────

/**
 * Drawn here and not as edges of React Flow: they need no handles, and in the page they come
 * after the states, which is the order of the Tab key.
 */
function Transitions({
  doc,
  nodes,
  marks,
  readOnly,
}: {
  doc: GraphDocument;
  nodes: CanvasNode[];
  marks: Marks;
  readOnly: boolean;
}): ReactElement {
  const selection = useSessionStore((s) => (readOnly ? NO_SELECTION : s.selection));
  const at = useMemo(() => new Map(nodes.map((node) => [node.id, node.position])), [nodes]);
  const idAt = (target: EventTarget): string | undefined =>
    target instanceof Element
      ? target.closest<SVGElement>('[data-transition-id]')?.dataset.transitionId
      : undefined;
  return (
    <ViewportPortal>
      <svg
        className="absolute -z-1 size-px overflow-visible"
        onClick={(event) => {
          const id = idAt(event.target);
          if (readOnly || id === undefined) return;
          const isAdding = event.shiftKey || event.metaKey || event.ctrlKey;
          select(isAdding ? [...selection, id] : [id]);
        }}
        onDoubleClick={(event) => {
          const id = idAt(event.target);
          if (!readOnly && id !== undefined) startEditing(id, 'label');
        }}
      >
        {doc.transitions.map((transition) => {
          const from = at.get(transition.from);
          const to = at.get(transition.to);
          if (!from || !to) return null;
          return (
            <TransitionEdge
              key={transition.id}
              doc={doc}
              transition={transition}
              fromX={from.x}
              fromY={from.y}
              toX={to.x}
              toY={to.y}
              mark={marks.transitions.get(transition.id) ?? 'none'}
              selected={selection.has(transition.id)}
            />
          );
        })}
      </svg>
    </ViewportPortal>
  );
}

/** The state under the pointer. A finger keeps its first target, so the page is asked. */
function stateAt(event: { clientX: number; clientY: number }): string | null {
  return (
    document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-state-id]')
      ?.dataset.stateId ?? null
  );
}

function useConnecting(isOn: boolean): {
  onPointerDownCapture?: (event: ReactPointerEvent) => void;
  onMouseDownCapture?: (event: ReactMouseEvent) => void;
} {
  const { screenToFlowPosition } = useReactFlow();
  const step = useCallback((event: ConnectEvent) => {
    const { connecting } = useSessionStore.getState();
    const { next, connect } = connectStep(connecting, event);
    if (connect) startTransition(connect.from, connect.to);
    else if (next !== connecting) useSessionStore.setState({ connecting: next });
  }, []);
  const send = useCallback(
    (type: 'down' | 'move' | 'up', event: { clientX: number; clientY: number }) => {
      step({
        type,
        stateId: stateAt(event),
        at: screenToFlowPosition({ x: event.clientX, y: event.clientY }),
      });
    },
    [screenToFlowPosition, step],
  );
  useEffect(() => {
    if (!isOn) return;
    const onMove = (event: PointerEvent): void => {
      if (useSessionStore.getState().connecting) send('move', event);
    };
    const onUp = (event: PointerEvent): void => {
      if (useSessionStore.getState().connecting) send('up', event);
    };
    const onCancel = (): void => {
      step({ type: 'cancel' });
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    return (): void => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };
  }, [isOn, send, step]);
  if (!isOn) return {};
  const isControl = (target: EventTarget): boolean =>
    target instanceof Element && target.closest('button, input, textarea') !== null;
  return {
    onPointerDownCapture: (event): void => {
      // A second finger makes it a pinch.
      if (!event.isPrimary) step({ type: 'cancel' });
      else if (event.button === 0 && !isControl(event.target)) send('down', event);
    },
    // Otherwise the state would take the focus from the label field that has just opened.
    onMouseDownCapture: (event): void => {
      if (stateAt(event) !== null && !isControl(event.target)) event.preventDefault();
    },
  };
}

/** The transition being drawn, or the one that waits for its label. */
function PendingLine({ doc }: { doc: GraphDocument }): ReactElement | null {
  const connecting = useSessionStore((s) => s.connecting);
  const newTransition = useSessionStore((s) => s.newTransition);
  const position = (id: string): Point => doc.states.find((s) => s.id === id) ?? { x: 0, y: 0 };
  let ends = newTransition;
  if (connecting && connecting.over !== null && connecting.phase !== 'pressed') {
    ends = { from: connecting.from, to: connecting.over };
  }
  if (!ends && !connecting) return null;
  let line: ReactElement | null = null;
  if (ends) {
    const layout = transitionLayout(doc, { id: '', ...ends, labels: [] }, position);
    line = <TransitionShape layout={{ ...layout, lines: [] }} mark="used" />;
  } else if (connecting && connecting.phase !== 'pressed') {
    const { x, y } = position(connecting.from);
    const { at } = connecting;
    const length = Math.hypot(at.x - x, at.y - y);
    if (length > STATE_RADIUS) {
      const start = {
        x: x + ((at.x - x) / length) * STATE_RADIUS,
        y: y + ((at.y - y) / length) * STATE_RADIUS,
      };
      line = (
        <line x1={start.x} y1={start.y} x2={at.x} y2={at.y} className="stroke-spot stroke-[1.75]" />
      );
    }
  }
  return (
    <ViewportPortal>
      <svg className="pointer-events-none absolute -z-1 size-px overflow-visible [stroke-dasharray:6_6]">
        {line}
      </svg>
    </ViewportPortal>
  );
}

/** Says which state a transition drawn with the keyboard would reach. */
function Target({ doc }: { doc: GraphDocument }): ReactElement {
  const text = useSessionStore(({ connecting }) =>
    connecting?.phase === 'armed' && connecting.over !== null
      ? `Transition from ${nameOfState(doc, connecting.from)} to ${nameOfState(doc, connecting.over)}. Press Enter to add it.`
      : '',
  );
  return (
    <p role="status" className="sr-only">
      {text}
    </p>
  );
}

// ── The view ─────────────────────────────────────────────────────────────────

/** `most`: a small drawing is not made larger than this. */
function useFit(most = 1): () => void {
  const { setViewport } = useReactFlow();
  const store = useStoreApi();
  return useCallback(() => {
    const { doc } = useDocumentStore.getState();
    if (!isGraph(doc)) return;
    const { width, height } = store.getState();
    const notes = doc.notes.map(({ x, y }) => ({ x, y, width: 224, height: 60 }));
    const parts = doc.states.length > 0 ? [drawingBounds(doc), ...notes] : notes;
    if (parts.length === 0) {
      void setViewport({ x: 0, y: 0, zoom: 1 });
      return;
    }
    const x = Math.min(...parts.map((p) => p.x));
    const y = Math.min(...parts.map((p) => p.y));
    const right = Math.max(...parts.map((p) => p.x + p.width));
    const bottom = Math.max(...parts.map((p) => p.y + p.height));
    const bounds = { x, y, width: right - x, height: bottom - y };
    void setViewport(getViewportForBounds(bounds, width, height, ZOOM.min, most, PADDING));
  }, [most, setViewport, store]);
}

/** The view of the last time, or the whole drawing at 100 % or less. */
function FirstView({ id, isPresenting }: { id: string; isPresenting: boolean }): null {
  const { setViewport, viewportInitialized } = useReactFlow();
  const fit = useFit(isPresenting ? 1.7 : 1);
  const isDone = useRef(false);
  useEffect(() => {
    if (!viewportInitialized || isDone.current) return;
    isDone.current = true;
    const last = isPresenting ? undefined : viewports.get(id);
    if (last) void setViewport(last);
    else fit();
  }, [id, isPresenting, fit, setViewport, viewportInitialized]);
  return null;
}

/** When the result or more tapes take room from the drawing, the active states stay in view. */
function KeepInView({ doc, marks }: { doc: GraphDocument; marks: Marks }): null {
  const { getViewport } = useReactFlow();
  const height = useStore((s) => s.height);
  const width = useStore((s) => s.width);
  const fit = useFit();
  const active = useRef<Point[]>([]);
  useEffect(() => {
    active.current = doc.states.filter((s) => marks.states.has(s.id));
  }, [doc, marks]);
  useEffect(() => {
    const { x, y, zoom } = getViewport();
    const margin = STATE_RADIUS * zoom;
    const isInside = (at: number, size: number): boolean => at >= margin && at <= size - margin;
    if (height === 0) return;
    if (
      !active.current.every(
        (s) => isInside(s.x * zoom + x, width) && isInside(s.y * zoom + y, height),
      )
    ) {
      fit();
    }
  }, [fit, getViewport, height, width]);
  return null;
}

/** Puts something into the middle of the view, or right of what is there already. */
function usePlaceHere(place: (at: Point) => void): () => void {
  const { screenToFlowPosition } = useReactFlow();
  const store = useStoreApi();
  return useCallback(() => {
    const { doc } = useDocumentStore.getState();
    const frame = store.getState().domNode?.getBoundingClientRect();
    if (!isGraph(doc) || !frame) return;
    const { x, y } = screenToFlowPosition({
      x: frame.x + frame.width / 2,
      y: frame.y + frame.height / 2,
    });
    const at = { x: Math.round(x), y: Math.round(y) };
    while (doc.states.some((s) => Math.hypot(s.x - at.x, s.y - at.y) < 3 * STATE_RADIUS)) {
      at.x += 160;
    }
    place(at);
  }, [place, screenToFlowPosition, store]);
}

function ZoomBox({ canArrange }: { canArrange: boolean }): ReactElement {
  const { zoomIn, zoomOut, zoomTo } = useReactFlow();
  const { zoom } = useViewport();
  const fit = useFit();
  const arrangeAs = (label: string, algorithm: LayoutAlgorithm): MenuItem => ({
    label,
    onSelect: (): void => {
      editGraph((d) => arrange(d, algorithm));
      fit();
    },
  });
  return (
    <div className="absolute top-5 right-6 z-5 flex gap-0.5 rounded-md border border-line bg-paper p-1 max-[1279px]:top-auto max-[1279px]:right-4 max-[1279px]:bottom-3">
      {canArrange && (
        <Menu
          label="Arrange"
          className="max-[1279px]:top-auto max-[1279px]:bottom-full max-[1279px]:mb-1"
          items={[
            arrangeAs('Circle', 'circular'),
            arrangeAs('Layers', 'hierarchical'),
            arrangeAs('Spring', 'force'),
          ]}
        />
      )}
      <Button icon="minus" label="Zoom out" onClick={() => void zoomOut()} />
      <Button
        title="Zoom to 100%"
        className="min-w-16 max-[699px]:hidden"
        onClick={() => void zoomTo(1)}
      >
        {Math.round(zoom * 100)}%
      </Button>
      <Button icon="plus" label="Zoom in" onClick={() => void zoomIn()} />
      <Button icon="fit" label="Fit to screen" onClick={fit} />
    </div>
  );
}
