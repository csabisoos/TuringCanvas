import { useState, useRef, useEffect, useCallback, type ReactElement } from 'react';
import { BaseEdge, EdgeLabelRenderer, useInternalNode, type EdgeProps } from '@xyflow/react';
import { edgeGeometry, type Point } from '../../core/model/edgeGeometry';
import { useAutomataStore } from '../../store/useAutomataStore';

/** Half of the 56 px circle that StateNode draws. */
const STATE_RADIUS = 28;

function useCentre(nodeId: string): Point | null {
  const node = useInternalNode(nodeId);
  if (!node) return null;
  const { x, y } = node.internals.positionAbsolute;
  return { x: x + STATE_RADIUS, y: y + STATE_RADIUS };
}

// ── Isolated input component ─────────────────────────────────────────────────
// Rendered as a completely separate component so its local state (draft text)
// is never affected by re-renders of the parent EdgeWrapper. The input manages
// its own value and only calls onCommit / onCancel when editing is done.

interface EdgeInputProps {
  initialValue: string;
  onCommit: (value: string) => void;
  onCancel: () => void;
}

function EdgeInput({ initialValue, onCommit, onCancel }: EdgeInputProps): ReactElement {
  const [draft, setDraft] = useState(initialValue);
  const inputRef = useRef<HTMLInputElement>(null);
  // Track whether commit has been called so onBlur doesn't double-fire.
  const committedRef = useRef(false);

  // At once, not in a later frame: a late select() would let the next key replace
  // text the user meant to keep.
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.focus();
    el.select();
  }, []);

  const handleCommit = useCallback(() => {
    if (committedRef.current) return;
    committedRef.current = true;
    onCommit(draft);
  }, [draft, onCommit]);

  const handleBlur = useCallback(() => {
    // Defer slightly so that a click on the canvas doesn't race with commit
    // when the user clicks away — the blur always fires before the pane click.
    handleCommit();
  }, [handleCommit]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        handleCommit();
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        committedRef.current = true; // suppress blur→commit
        onCancel();
      }
    },
    [handleCommit, onCancel],
  );

  return (
    <input
      ref={inputRef}
      value={draft}
      onChange={(e) => {
        setDraft(e.target.value);
      }}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      onMouseDown={(e) => {
        e.stopPropagation();
      }}
      onPointerDown={(e) => {
        e.stopPropagation();
      }}
      onTouchStart={(e) => {
        e.stopPropagation();
      }}
      onClick={(e) => {
        e.stopPropagation();
      }}
      className="min-w-24 max-w-48 text-center text-xs bg-indigo-950 border border-indigo-400 text-indigo-100 outline-none rounded px-2 py-0.5 focus:ring-1 focus:ring-indigo-400"
    />
  );
}

// ── Main edge component ───────────────────────────────────────────────────────

export function EditableEdge({
  id,
  source,
  target,
  style,
  markerEnd,
}: EdgeProps): ReactElement | null {
  // Read symbols directly from the store by edge id.
  const storeSymbols = useAutomataStore((s) => s.edges.find((e) => e.id === id)?.symbols ?? ['ε']);
  const sourceName = useAutomataStore((s) => s.nodes.find((n) => n.id === source)?.label ?? '');
  const targetName = useAutomataStore((s) => s.nodes.find((n) => n.id === target)?.label ?? '');
  const updateEdgeSymbols = useAutomataStore((s) => s.updateEdgeSymbols);

  const [isEditing, setIsEditing] = useState(false);

  const hasOpposite = useAutomataStore(
    (s) => source !== target && s.edges.some((e) => e.source === target && e.target === source),
  );
  const sourceCentre = useCentre(source);
  const targetCentre = useCentre(target);

  const handleCommit = useCallback(
    (rawValue: string) => {
      let symbols: string[];
      if (rawValue.includes(';')) {
        // PDA/TM transitions: separate multiple rules by newline or pipe
        const lines = rawValue
          .split(/[\n|]/)
          .map((s) => s.trim())
          .filter(Boolean);
        symbols = lines.length > 0 ? lines : [rawValue.trim()];
      } else {
        symbols = rawValue
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
      }
      const finalSymbols = symbols.length > 0 ? symbols : ['ε'];
      updateEdgeSymbols(id, finalSymbols);
      setIsEditing(false);
    },
    [id, updateEdgeSymbols],
  );

  const handleCancel = useCallback(() => {
    setIsEditing(false);
  }, []);

  const handleLabelClick = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    setIsEditing(true);
  }, []);

  const displayLabel = storeSymbols.some((s) => s.includes(';'))
    ? storeSymbols.join(' | ')
    : storeSymbols.join(', ');

  if (!sourceCentre || !targetCentre) return null;
  const geometry = edgeGeometry(sourceCentre, targetCentre, {
    radius: STATE_RADIUS,
    bend: hasOpposite ? 26 : 0,
    // Estimate for the 12 px label font plus the label's padding.
    labelHalfWidth: displayLabel.length * 3.5 + 8,
    labelLines: 1,
    lineHeight: 16,
    arrow: 0,
  });

  return (
    <>
      <BaseEdge path={geometry.path} markerEnd={markerEnd} style={style} />
      <EdgeLabelRenderer>
        <div
          style={{
            position: 'absolute',
            transform: `translate(-50%, -50%) translate(${geometry.label.x.toString()}px, ${geometry.label.y.toString()}px)`,
            // REQUIRED: without pointerEvents: 'all', clicks fall through to
            // the canvas pan/zoom handler and never reach the label or input.
            pointerEvents: 'all',
          }}
          className="nodrag nopan"
          // Stop ALL pointer events from bubbling out of this wrapper so that
          // React Flow's pane handlers (selection box, pan) never interfere.
          onMouseDown={(e) => {
            e.stopPropagation();
          }}
          onPointerDown={(e) => {
            e.stopPropagation();
          }}
          onTouchStart={(e) => {
            e.stopPropagation();
          }}
        >
          {isEditing ? (
            <EdgeInput
              initialValue={displayLabel}
              onCommit={handleCommit}
              onCancel={handleCancel}
            />
          ) : (
            <button
              type="button"
              aria-label={`Transition ${sourceName} to ${targetName} on ${displayLabel}`}
              onClick={handleLabelClick}
              className="cursor-pointer bg-indigo-950/85 text-indigo-100 text-xs px-2 py-0.5 rounded border border-transparent hover:border-indigo-400 transition-colors select-none"
            >
              {displayLabel}
            </button>
          )}
        </div>
      </EdgeLabelRenderer>
    </>
  );
}
