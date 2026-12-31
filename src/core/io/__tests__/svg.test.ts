import { expect, it } from 'vitest';
import type { GraphDocument, GraphKind } from '../../../types/document';
import { machine as atOnePlace } from '../../../__tests__/helpers/machine';
import { documentToSvg, escapeXml } from '../svg';

const machine = (...args: Parameters<typeof atOnePlace>): GraphDocument => {
  const doc = atOnePlace(...args);
  return { ...doc, states: doc.states.map((s, i) => ({ ...s, x: 200 * i })) };
};
const parse = (doc: GraphDocument): SVGSVGElement => {
  const xml = new DOMParser().parseFromString(documentToSvg(doc), 'image/svg+xml');
  expect(xml.querySelector('parsererror')).toBeNull();
  return xml.documentElement as unknown as SVGSVGElement;
};
const named = (kind: GraphKind, name: string): GraphDocument => {
  const doc = machine(kind, '>q0 *q1', ['q0 q1 a']);
  return { ...doc, states: doc.states.map((s, i) => (i === 0 ? { ...s, name } : s)) };
};

it('escapes what XML reserves and drops what it does not allow', () => {
  expect(escapeXml(`a<b&c">'`)).toBe('a&lt;b&amp;c&quot;&gt;&#39;');
  expect(escapeXml('a\u0000\u0007b')).toBe('ab');
});

it('names with < & " # and other scripts stay readable', () => {
  for (const name of ['a<b&c"', '#_\\', 'állapot', '状態', 'x\u0001y']) {
    expect(parse(named('fa', name)).textContent).toContain(name.replace('\u0001', ''));
  }
});

it('an accepting state has two circles, and the initial one an arrow', () => {
  const svg = parse(machine('fa', '>q0 *q1', []));
  const [q0, q1] = svg.querySelectorAll('[data-state]');
  expect(q0.querySelectorAll('circle')).toHaveLength(1);
  expect(q0.querySelectorAll('path')).toHaveLength(2);
  expect(q1.querySelectorAll('circle')).toHaveLength(2);
  expect(q1.querySelectorAll('path')).toHaveLength(0);
});

it('labels are written as in the drawing, all of them', () => {
  expect(parse(machine('pda', '>*q0', ['q0 q0 a, Z; aZ'])).textContent).toContain('a, Z; aZ');
  const text = parse(machine('fa', '>q0', ['q0 q0 a, b, c, d, e, f'])).textContent;
  expect(text).toContain('a, b, c, d, e, f');
  expect(text).not.toContain('+');
  expect(
    parse({
      ...machine('moore', '>q0', []),
      states: [{ id: 's', name: '>q0', x: 0, y: 0, initial: true, accepting: false, output: '1' }],
    }).textContent,
  ).toContain('1');
});

it('the view box holds everything, also at negative places', () => {
  const doc = machine('fa', '>q0 *a_long_name_of_a_state', ['q0 q0 a, b']);
  const moved = {
    ...doc,
    states: doc.states.map((s) => ({ ...s, x: s.x - 5000, y: s.y - 3000 })),
    notes: [{ id: 'n', x: -5600, y: -2000, text: `${'word '.repeat(30)}\nend` }],
  };
  const svg = parse(moved);
  const [x, y, width, height] = (svg.getAttribute('viewBox') ?? '').split(' ').map(Number);
  for (const { x: cx, y: cy } of moved.states) {
    expect(cx - 32).toBeGreaterThan(x);
    expect(cx + 32).toBeLessThan(x + width);
    expect(cy - 32).toBeGreaterThan(y);
    expect(cy + 32).toBeLessThan(y + height);
  }
  const box = svg.querySelector('[data-note] rect');
  const at = (name: string): number => Number(box?.getAttribute(name));
  expect(at('x')).toBeGreaterThan(x);
  expect(at('y') + at('height')).toBeLessThan(y + height);
  const last = [...svg.querySelectorAll('[data-note] tspan')].pop();
  expect(last?.textContent).toBe('end');
  expect(Number(last?.getAttribute('y'))).toBeLessThan(at('y') + at('height'));
});

it('one state and no state give a picture with a size', () => {
  for (const states of ['>q0', '']) {
    const svg = parse({ ...machine('fa', '>q0', []), ...(states === '' ? { states: [] } : {}) });
    expect(Number(svg.getAttribute('width'))).toBeGreaterThan(40);
  }
});

it('the background is white', () => {
  expect(
    parse(machine('fa', '>q0', []))
      .querySelector('rect')
      ?.getAttribute('fill'),
  ).toBe('#ffffff');
});

it('breaks a note in a wide script earlier', () => {
  const doc = {
    ...machine('fa', 'q0', []),
    notes: [{ id: 'n', x: 0, y: 0, text: '状'.repeat(30) }],
  };
  const lines = [...parse(doc).querySelectorAll('[data-note] tspan')].map((t) => t.textContent);
  expect(lines.map((line) => line?.length)).toEqual([12, 12, 6]);
});
