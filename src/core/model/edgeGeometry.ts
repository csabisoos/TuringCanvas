import type { Point } from '../../types/document';

export type { Point };

export interface EdgeGeometry {
  path: string;
  label: Point;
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
    };
  }

  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const normal =
    length < 1 ? { x: 0, y: -1 } : { x: (to.y - from.y) / length, y: -(to.x - from.x) / length };
  const middle = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  const control = { x: middle.x + normal.x * 2 * bend, y: middle.y + normal.y * 2 * bend };
  const start = towards(from, control, radius);
  const end = towards(to, control, radius + arrow);
  const labelDistance = bend + LABEL_GAP + extraLines + Math.abs(normal.x) * labelHalfWidth;
  return {
    path: `M${xy(start.x, start.y)} Q${xy(control.x, control.y)} ${xy(end.x, end.y)}`,
    label: {
      x: middle.x + normal.x * labelDistance,
      y: middle.y + normal.y * labelDistance,
    },
  };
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
