import { expect, it } from 'vitest';
import { ageOf } from '../age';

const now = new Date(2026, 9, 20, 12, 0).getTime();
const MINUTE = 60_000;

it.each([
  [0, 'just now'],
  [59_000, 'just now'],
  [MINUTE, '1 minute ago'],
  [10 * MINUTE, '10 minutes ago'],
  [90 * MINUTE, '1 hour ago'],
  [11 * 60 * MINUTE, '11 hours ago'],
  [13 * 60 * MINUTE, 'yesterday'],
  [35 * 60 * MINUTE, 'yesterday'],
  [37 * 60 * MINUTE, 'on 18 October'],
  [365 * 24 * 60 * MINUTE, 'on 20 October 2025'],
  // Another clock or tab may be ahead.
  [-5 * MINUTE, 'just now'],
])('%d ms before now is %s', (age, text) => {
  expect(ageOf(now - age, now)).toBe(text);
});
