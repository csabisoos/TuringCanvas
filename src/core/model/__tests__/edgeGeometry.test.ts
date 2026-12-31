import { describe, expect, it } from 'vitest';
import { edgeGeometry, type Point } from '../edgeGeometry';

const OPTIONS = {
  radius: 32,
  bend: 0,
  labelHalfWidth: 10,
  labelLines: 1,
  lineHeight: 22,
  arrow: 11,
};

const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

/** Points along a path made of one M and one Q or C command. */
function sample(path: string): Point[] {
  const numbers = path.match(/-?\d+(\.\d+)?(e-?\d+)?/g)?.map(Number) ?? [];
  let points: Point[] = [];
  for (let i = 0; i < numbers.length; i += 2) points.push({ x: numbers[i], y: numbers[i + 1] });
  const controls = points;
  const mix = (a: Point, b: Point, t: number): Point => ({
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
  });
  return Array.from({ length: 41 }, (_, i) => {
    points = controls;
    while (points.length > 1) points = points.slice(1).map((p, k) => mix(points[k], p, i / 40));
    return points[0];
  });
}

describe('edgeGeometry', () => {
  it('bends A to B and B to A to different sides', () => {
    const a = { x: 100, y: 100 };
    const b = { x: 300, y: 100 };
    const there = edgeGeometry(a, b, { ...OPTIONS, bend: 26 });
    const back = edgeGeometry(b, a, { ...OPTIONS, bend: 26 });
    expect(distance(there.label, back.label)).toBeGreaterThanOrEqual(60);
    expect(Math.sign(there.label.y - 100)).toBe(-Math.sign(back.label.y - 100));
  });

  it('starts and ends on the circles, with room for the arrowhead', () => {
    const a = { x: 0, y: 0 };
    const b = { x: 200, y: 0 };
    const points = sample(edgeGeometry(a, b, OPTIONS).path);
    expect(distance(points[0], a)).toBeCloseTo(32, 0);
    expect(distance(points[40], b)).toBeCloseTo(32 + 11, 0);
  });

  it('keeps a self-loop above its state', () => {
    const centre = { x: 100, y: 200 };
    const { path, label } = edgeGeometry(centre, centre, OPTIONS);
    expect(label.y).toBeLessThan(200 - 32);
    for (const point of sample(path)) {
      expect(distance(point, centre)).toBeGreaterThanOrEqual(32 - 1);
      expect(point.y).toBeLessThan(200);
    }
  });

  it.each(Array.from({ length: 12 }, (_, i) => i * 30))(
    'keeps the label off a straight line at %i degrees',
    (degrees) => {
      const angle = (degrees * Math.PI) / 180;
      const from = { x: 0, y: 0 };
      const to = { x: 200 * Math.cos(angle), y: 200 * Math.sin(angle) };
      const { label } = edgeGeometry(from, to, { ...OPTIONS, labelHalfWidth: 40 });
      // Distance of the box from the line: distance of its centre minus its extent on the normal.
      const normal = { x: Math.sin(angle), y: -Math.cos(angle) };
      const centreDistance = Math.abs(label.x * normal.x + label.y * normal.y);
      const extent = Math.abs(normal.x) * 40 + Math.abs(normal.y) * 11;
      expect(centreDistance - extent).toBeGreaterThan(0);
    },
  );

  it('moves the label further out when it has several lines', () => {
    const a = { x: 0, y: 0 };
    const b = { x: 200, y: 0 };
    const one = edgeGeometry(a, b, OPTIONS).label.y;
    const three = edgeGeometry(a, b, { ...OPTIONS, labelLines: 3 }).label.y;
    expect(three).toBe(one - 22);
  });

  it.each(Array.from({ length: 12 }, (_, i) => i * 30))(
    'keeps a long label off both states when they are close, at %i degrees',
    (degrees) => {
      const angle = (degrees * Math.PI) / 180;
      const from = { x: 0, y: 0 };
      const to = { x: 100 * Math.cos(angle), y: 100 * Math.sin(angle) };
      const size = { labelHalfWidth: 50, labelLines: 2 };
      const { label } = edgeGeometry(from, to, { ...OPTIONS, ...size });
      for (const state of [from, to]) {
        const dx = Math.max(Math.abs(label.x - state.x) - 50, 0);
        const dy = Math.max(Math.abs(label.y - state.y) - 22, 0);
        expect(Math.hypot(dx, dy)).toBeGreaterThanOrEqual(OPTIONS.radius);
      }
    },
  );

  it('gives finite numbers for states on the same spot', () => {
    for (const bend of [0, 26]) {
      const { path, label } = edgeGeometry({ x: 5, y: 5 }, { x: 5.5, y: 5 }, { ...OPTIONS, bend });
      expect(path).not.toMatch(/NaN|Infinity/);
      expect(Number.isFinite(label.x) && Number.isFinite(label.y)).toBe(true);
    }
  });
});
