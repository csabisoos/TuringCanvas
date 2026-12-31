import type { Point } from '../../types/document';

export type { Point };

export interface EdgeGeometry {
  /** Ends at the back of the arrowhead. */
  path: string;
  label: Point;
  /** Where the arrowhead touches the circle, and its direction in degrees; 0 is to the right. */
  tip: Point & { angle: number };
}

/** Distance between a line and its label. */
const LABEL_GAP = 20;
/** Height of a self-loop's control points above the circle. */
const LOOP_HEIGHT = 66;
/** Half the angle, in radians, that a self-loop takes on the circle. */
const LOOP_ANGLE = 0.5;

/** from and to are state centres. bend 0 is straight; 26 is used when the opposite transition exists. */
export function edgeGeometry(
  from: Point,
  to: Point,
  options: {
    radius: number;
    bend: number;
    labelHalfWidth: number;
    labelLines: number;
    lineHeight: number;
    arrow: number;
  },
): EdgeGeometry {
  const { radius, bend, labelHalfWidth, labelLines, lineHeight, arrow } = options;
  const extraLines = ((labelLines - 1) * lineHeight) / 2;

  if (from.x === to.x && from.y === to.y) {
    const dx = radius * Math.sin(LOOP_ANGLE);
    const end = { x: from.x + dx, y: from.y - radius * Math.cos(LOOP_ANGLE) };
    const control = { x: from.x + 2.6 * dx, y: from.y - radius - LOOP_HEIGHT };
    const tip = towards(end, control, arrow);
    return {
      path: `M${xy(from.x - dx, end.y)} C${xy(from.x - 2.6 * dx, control.y)} ${xy(control.x, control.y)} ${xy(tip.x, tip.y)}`,
      label: { x: from.x, y: from.y - (radius + 63.5 + extraLines) },
      tip: { ...end, angle: angle(control, end) },
    };
  }

  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const normal =
    length < 1 ? { x: 0, y: -1 } : { x: (to.y - from.y) / length, y: -(to.x - from.x) / length };
  const middle = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  const control = { x: middle.x + normal.x * 2 * bend, y: middle.y + normal.y * 2 * bend };
  const start = towards(from, control, radius);
  const end = towards(to, control, radius + arrow);
  const labelAt = (distance: number): Point => ({
    x: middle.x + normal.x * distance,
    y: middle.y + normal.y * distance,
  });
  const halfHeight = lineHeight / 2 + extraLines;
  const covers = (label: Point, state: Point): boolean =>
    Math.hypot(
      Math.max(Math.abs(label.x - state.x) - labelHalfWidth, 0),
      Math.max(Math.abs(label.y - state.y) - halfHeight, 0),
    ) <
    radius + 4;
  // The middle of the curve: it starts and ends beside the line between the centres.
  const startHeight = (start.x - from.x) * normal.x + (start.y - from.y) * normal.y;
  const height = bend + startHeight / 2;
  let labelDistance = height + LABEL_GAP + extraLines + Math.abs(normal.x) * labelHalfWidth;
  // Between close states there may be no room, so the label moves out past them.
  const furthest = labelDistance + radius + labelHalfWidth + halfHeight;
  while (
    labelDistance < furthest &&
    [from, to].some((state) => covers(labelAt(labelDistance), state))
  ) {
    labelDistance += 4;
  }
  return {
    path: `M${xy(start.x, start.y)} Q${xy(control.x, control.y)} ${xy(end.x, end.y)}`,
    label: labelAt(labelDistance),
    // One pixel off, so that the head does not lie on the line of the circle.
    tip: { ...towards(to, control, radius + 1), angle: angle(control, to) },
  };
}

function angle(from: Point, to: Point): number {
  return (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
}

function towards(point: Point, target: Point, by: number): Point {
  const length = Math.hypot(target.x - point.x, target.y - point.y);
  if (length === 0) return point;
  return {
    x: point.x + ((target.x - point.x) / length) * by,
    y: point.y + ((target.y - point.y) / length) * by,
  };
}

function xy(x: number, y: number): string {
  return `${String(x)} ${String(y)}`;
}
