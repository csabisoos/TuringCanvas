import type { GrammarRule } from '../../types/document';
import { ARROW } from './Grammar';

/**
 * One row for each line with a rule. Empty lines, comments and lines without an arrow are left
 * out; `parseGrammar` reports the last. A right side that was left empty becomes ε.
 */
export function rulesFromText(text: string): GrammarRule[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => ARROW.test(line) && !line.startsWith('#') && !line.startsWith('//'))
    .map((line, index) => {
      const [arrow] = ARROW.exec(line) ?? [''];
      const at = line.indexOf(arrow);
      return {
        id: `r${index.toString()}`,
        left: line.slice(0, at).trim(),
        right: line.slice(at + arrow.length).trim() || 'ε',
      };
    });
}

/** Rows without any text are left out. */
export function rulesToText(rules: GrammarRule[]): string {
  return rules
    .filter(({ left, right }) => left.trim() !== '' || right.trim() !== '')
    .map(({ left, right }) => `${left} -> ${right.trim() || 'ε'}`)
    .join('\n');
}
