import { expect, it } from 'vitest';
import type { GrammarRule } from '../../../types/document';
import { rulesFromText, rulesToText } from '../text';

it('reads one rule from each line and writes it back', () => {
  const rules = rulesFromText('S -> aSb | ε\n\n  A → a\n# a comment\nB ::= b');
  expect(rules.map(({ left, right }) => [left, right])).toEqual([
    ['S', 'aSb | ε'],
    ['A', 'a'],
    ['B', 'b'],
  ]);
  expect(new Set(rules.map((rule) => rule.id)).size).toBe(3);
  expect(rulesToText(rules)).toBe('S -> aSb | ε\nA -> a\nB -> b');
});

it('writes an empty right side as ε', () => {
  expect(rulesToText(rulesFromText('S ->\nA -> '))).toBe('S -> ε\nA -> ε');
});

it('leaves out lines without an arrow, which are reported before', () => {
  expect(rulesToText(rulesFromText('S -> a\nhello'))).toBe('S -> a');
});

it('writes a rule for every row with a left side', () => {
  const row = (left: string, right: string): GrammarRule => ({ id: left, left, right });
  expect(rulesToText([row('S', 'a'), row('A', ''), row('', '')])).toBe('S -> a\nA -> ε');
});
