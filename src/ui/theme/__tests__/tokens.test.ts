import { expect, it } from 'vitest';
import css from '../tokens.css?raw';

function tokens(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  expect(start, selector).toBeGreaterThanOrEqual(0);
  const block = css.slice(start, css.indexOf('}', start));
  return Object.fromEntries(
    [...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})\b/gi)].map((m) => [m[1], m[2]]),
  );
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (light + 0.05) / (dark + 0.05);
}

const TEXT = [
  ...['ink', 'soft', 'spot', 'ok', 'no', 'warn'].flatMap((c) => [
    [c, 'paper'],
    [c, 'margin'],
  ]),
  ['on-spot', 'spot'],
  ['ink', 'wash'],
  ...['ok', 'no', 'warn'].flatMap((c) => [
    [c, `${c}-wash`],
    ['ink', `${c}-wash`],
  ]),
];
const BORDERS = [
  ['edge', 'paper'],
  ['edge', 'margin'],
];

it('every text pair meets 4.5 to 1 and every border 3 to 1 in both themes', () => {
  const light = tokens(':root');
  const dark = tokens(":root[data-theme='dark']");
  expect(Object.keys(dark).sort()).toEqual(Object.keys(light).sort());
  for (const theme of [light, dark]) {
    for (const [pairs, least] of [
      [TEXT, 4.5],
      [BORDERS, 3],
    ] as const) {
      for (const [front, back] of pairs) {
        expect(contrast(theme[front], theme[back]), `${front} on ${back}`).toBeGreaterThanOrEqual(
          least,
        );
      }
    }
  }
});
