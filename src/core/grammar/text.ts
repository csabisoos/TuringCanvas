import type { GrammarRule } from '../../types/document';
import { ARROW } from './Grammar';

/**
 * One rule per line. Empty lines and comments are left out. A right side that was left empty
 * becomes ε; only a line without an arrow, which is no rule yet, has none.
 * shortcut: such a line lives in "left", until Milestone 8 edits rules in rows
 */
export function rulesFromText(text: string): GrammarRule[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('#') && !line.startsWith('//'))
    .map((line, index) => {
      const arrow = ARROW.exec(line);
      const [left, right] = arrow
        ? [line.slice(0, arrow.index), line.slice(arrow.index + arrow[0].length).trim() || 'ε']
        : [line, ''];
      return { id: `r${index.toString()}`, left: left.trim(), right };
    });
}

export function rulesToText(rules: GrammarRule[]): string {
  return rules.map(({ left, right }) => (right === '' ? left : `${left} -> ${right}`)).join('\n');
}
