import { expect, it } from 'vitest';
import { serializeDocument } from '../core/io/json';
import text from '../../tests/fixtures/json/large.json?raw';
import { largeDocument } from './helpers/large';

it('the large fixture is the generated document of 200 states and 400 transitions', () => {
  const doc = largeDocument();
  expect([doc.states.length, doc.transitions.length]).toEqual([200, 400]);
  expect(JSON.parse(text)).toEqual(JSON.parse(serializeDocument(doc)));
});
