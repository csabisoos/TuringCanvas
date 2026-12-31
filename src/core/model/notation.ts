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
/** Where more would be needed, the transition stays as it is. */
const MOST_BEND = 180;
export const LINE_HEIGHT = 22;
export const ARROW = 11;

const NAME_INSIDE = 5;
const NAME_BELOW = 18;
const LABELS_SHOWN = 4;
/** In an export, where nothing can be opened to see the others. */
const LABELS_PER_LINE = 8;

/** 'q12' is written as q with the index 12. */
export function nameParts(name: string): { base: string; index: string | null } {
  const [, base, index] = /^(\p{L}+)(\d+)$/u.exec(name) ?? [null, name, null];
  return { base, index };
}

/** Chinese, Japanese and Korean letters and emoji. */
const WIDE =
  /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6\u{1f300}-\u{1faff}]/u;

/** How many usual letters take the same room. */
export const roomOf = (letter: string): number => (WIDE.test(letter) ? 2 : 1);

export const room = (text: string): number =>
  Array.from(text).reduce((sum, letter) => sum + roomOf(letter), 0);

/** Long names stand below the circle. */
export function placeName(name: string): { text: string; below: boolean } {
  const letters = Array.from(name);
  return {
    text: letters.length > NAME_BELOW ? `${letters.slice(0, NAME_BELOW).join('')}…` : name,
    below: room(name) > NAME_INSIDE,
  };
}

/** Labels in lines that are not too long. */
export function chunk(labels: readonly string[]): string[][] {
  const lines: string[][] = [];
  for (let i = 0; i < labels.length; i += LABELS_PER_LINE) {
    lines.push(labels.slice(i, i + LABELS_PER_LINE));
  }
  return lines;
}

/** `hidden` labels are only counted in the drawing. */
export function labelLines(
  kind: GraphKind,
  labels: readonly AnyLabel[],
  showAll = false,
): { lines: string[]; hidden: number } {
  const all = labels.map((label) => formatLabel(kind, label));
  if (kind === 'pda' || kind === 'tm') return { lines: all, hidden: 0 };
  if (showAll) return { lines: chunk(all).map((line) => line.join(', ')), hidden: 0 };
  const hidden = Math.max(all.length - LABELS_SHOWN, 0);
  const shown = all.slice(0, LABELS_SHOWN);
  return {
    lines: [[...shown, ...(hidden > 0 ? [`+${hidden.toString()}`] : [])].join(', ')],
    hidden,
  };
}

/** Estimated width in px of a label or name, which are written in 21 px. */
export function measureText(text: string): number {
  return room(text) * 9.5;
}

export interface TransitionLayout extends EdgeGeometry {
  lines: string[];
  hidden: number;
  bend: number;
}

export function transitionLayout(
  doc: GraphDocument,
  transition: DocTransition,
  position: (stateId: string) => Point,
  showAll = false,
): TransitionLayout {
  const { from, to, labels } = transition;
  const text = labelLines(doc.kind, labels, showAll);
  const hasOpposite =
    from !== to && doc.transitions.some((other) => other.from === to && other.to === from);
  const bend = clearBend(doc, transition, position, hasOpposite ? BEND : 0);
  const geometry = edgeGeometry(position(from), position(to), {
    radius: STATE_RADIUS,
    bend,
    labelHalfWidth: Math.max(0, ...text.lines.map(measureText)) / 2,
    labelLines: text.lines.length,
    lineHeight: LINE_HEIGHT,
    arrow: ARROW,
  });
  return { ...geometry, ...text, bend };
}

/** The smallest bend, from `bend` on, with which the curve misses the states between its ends. */
function clearBend(
  { states }: GraphDocument,
  { from, to }: DocTransition,
  position: (stateId: string) => Point,
  bend: number,
): number {
  const [a, b] = [position(from), position(to)];
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const length = Math.hypot(dx, dy);
  if (length === 0) return bend;
  const between = states
    .filter((s) => s.id !== from && s.id !== to)
    .map(({ x, y }) => ({
      along: ((x - a.x) * dx + (y - a.y) * dy) / length ** 2,
      aside: ((x - a.x) * dy - (y - a.y) * dx) / length,
    }))
    .filter(({ along }) => along > 0 && along < 1);
  const isClear = (by: number, gap: number): boolean =>
    between.every(
      ({ along, aside }) => Math.abs(aside - 4 * by * along * (1 - along)) > STATE_RADIUS + gap,
    );
  if (isClear(bend, 6)) return bend;
  // Once it bends, it also leaves room for the labels of the transitions along its way.
  const most = bend + Math.max(MOST_BEND, length / 5);
  for (let by = bend + 6; by <= most; by += 6) if (isClear(by, 52)) return by;
  return bend;
}

/** The rectangle that holds everything but the notes. */
export function drawingBounds(
  doc: GraphDocument,
  showAll = false,
): {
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
      showAll,
    );
    add(label, Math.max(0, ...lines.map(measureText)) / 2, (lines.length * LINE_HEIGHT) / 2);
  }
  if (xs.length === 0) return { x: 0, y: 0, width: 1, height: 1 };
  const [x, y] = [Math.min(...xs) - MARGIN, Math.min(...ys) - MARGIN];
  return { x, y, width: Math.max(...xs) + MARGIN - x, height: Math.max(...ys) + MARGIN - y };
}

/** An arrowhead that points to the right and ends at 0,0. */
export function arrowHead(): string {
  const [length, half, notch] = [-ARROW * 1.25, ARROW * 0.48, -ARROW * 0.95];
  return svg('M 0 0 L', length, -half, 'L', notch, 0, 'L', length, half, 'z');
}

/** Joins the parts of an SVG path or transformation: svg('M', 0, 5, 'H', 9). */
export function svg(...parts: (string | number)[]): string {
  return parts.join(' ');
}
