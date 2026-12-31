import { expect, it } from 'vitest';
import { formatRoute, parseRoute, type Route } from '../route';

const ROUTES: [string, Route][] = [
  ['#/', { view: 'start' }],
  ['#/file/3f2a', { view: 'file', id: '3f2a' }],
  ['#/file/a%2Fb%20%C3%A9', { view: 'file', id: 'a/b é' }],
  ['#/pumping/regular', { view: 'pumping', family: 'regular' }],
  ['#/pumping/context-free', { view: 'pumping', family: 'context-free' }],
  ['#/settings', { view: 'settings' }],
  ['#/help', { view: 'help' }],
];

it.each(ROUTES)('%s names one screen, both ways', (hash, route) => {
  expect(parseRoute(hash)).toEqual(route);
  expect(formatRoute(route)).toBe(hash);
});

it.each(['', '#'])('the address without a screen (%j) is the start screen', (hash) => {
  expect(parseRoute(hash)).toEqual({ view: 'start' });
});

it.each([
  '#/file',
  '#/file/',
  '#/file/a/b',
  '#/pumping',
  '#/pumping/other',
  '#/help/x',
  '#x',
  '#/file/%',
])('an unknown address (%s) is no screen', (hash) => {
  expect(parseRoute(hash)).toBeNull();
});
