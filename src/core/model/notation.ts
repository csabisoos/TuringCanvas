/** How a machine is drawn: shared by the canvas, the dialogs and the export. */
import type {
  AnyLabel,
  DocTransition,
  GraphDocument,
  GraphKind,
  Point,
} from '../../types/document';
import { edgeGeometry, type EdgeGeometry } from './edgeGeometry';
import { formatLabel } from './labels';

export const STATE_RADIUS = 32;
/** Distance of the inner circle of an accepting state. */
export const INNER = 5;
/** Length of the arrow that marks the initial state. */
export const INITIAL_ARROW = 46;
export const BEND = 26;
export const LINE_HEIGHT = 22;
export const ARROW = 11;

const NAME_INSIDE = 5;
const NAME_BELOW = 18;
const LABELS_SHOWN = 4;

/** 'q12' is written as q with the index 12. */
export function nameParts(name: string): { base: string; index: string | null } {
  const [, base, index] = /^(\p{L}+)(\d+)$/u.exec(name) ?? [null, name, null];
  return { base, index };
}

/** Long names stand below the circle. */
export function placeName(name: string): { text: string; below: boolean } {
  const letters = Array.from(name);
  return {
    text: letters.length > NAME_BELOW ? `${letters.slice(0, NAME_BELOW).join('')}…` : name,
    below: letters.length > NAME_INSIDE,
  };
}

/** `hidden` labels are only counted in the drawing. */
export function labelLines(
  kind: GraphKind,
  labels: readonly AnyLabel[],
): { lines: string[]; hidden: number } {
  const all = labels.map((label) => formatLabel(kind, label));
  if (kind === 'pda' || kind === 'tm') return { lines: all, hidden: 0 };
  const hidden = Math.max(all.length - LABELS_SHOWN, 0);
  const shown = all.slice(0, LABELS_SHOWN);
  return {
    lines: [[...shown, ...(hidden > 0 ? [`+${hidden.toString()}`] : [])].join(', ')],
    hidden,
  };
}

/** Estimated width in px of a label or name, which are written in 21 px. */
export function measureText(text: string): number {
  return Array.from(text).length * 9.5;
}

export interface TransitionLayout extends EdgeGeometry {
  lines: string[];
  hidden: number;
}

export function transitionLayout(
  doc: GraphDocument,
  transition: DocTransition,
  position: (stateId: string) => Point,
): TransitionLayout {
  const { from, to, labels } = transition;
  const text = labelLines(doc.kind, labels);
  const hasOpposite =
    from !== to && doc.transitions.some((other) => other.from === to && other.to === from);
  const geometry = edgeGeometry(position(from), position(to), {
    radius: STATE_RADIUS,
    bend: hasOpposite ? BEND : 0,
    labelHalfWidth: Math.max(0, ...text.lines.map(measureText)) / 2,
    labelLines: text.lines.length,
    lineHeight: LINE_HEIGHT,
    arrow: ARROW,
  });
  return { ...geometry, ...text };
}

/** The rectangle that holds everything but the notes. */
export function drawingBounds(doc: GraphDocument): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  const MARGIN = 12;
  const at = new Map(doc.states.map((s) => [s.id, s]));
  const xs: number[] = [];
  const ys: number[] = [];
  const add = (centre: Point, halfWidth: number, halfHeight: number): void => {
    xs.push(centre.x - halfWidth, centre.x + halfWidth);
    ys.push(centre.y - halfHeight, centre.y + halfHeight);
  };
  for (const state of doc.states) {
    add(state, STATE_RADIUS, STATE_RADIUS);
    if (state.initial) xs.push(state.x - STATE_RADIUS - INITIAL_ARROW);
    const { text, below } = placeName(state.name);
    if (below)
      add({ x: state.x, y: state.y + STATE_RADIUS + LINE_HEIGHT }, measureText(text) / 2, 12);
  }
  for (const transition of doc.transitions) {
    const { label, lines } = transitionLayout(
      doc,
      transition,
      (id) => at.get(id) ?? { x: 0, y: 0 },
    );
    add(label, Math.max(0, ...lines.map(measureText)) / 2, (lines.length * LINE_HEIGHT) / 2);
  }
  if (xs.length === 0) return { x: 0, y: 0, width: 1, height: 1 };
  const [x, y] = [Math.min(...xs) - MARGIN, Math.min(...ys) - MARGIN];
  return { x, y, width: Math.max(...xs) + MARGIN - x, height: Math.max(...ys) + MARGIN - y };
}

/** Joins the parts of an SVG path or transformation: svg('M', 0, 5, 'H', 9). */
export function svg(...parts: (string | number)[]): string {
  return parts.join(' ');
}
