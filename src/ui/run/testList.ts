import type { DocTest } from '../../types/document';

/** One input per line; after a tab or two spaces `accept` or `reject`. An empty line tests ε. */
export function parseTestList(text: string): { input: string; expected: DocTest['expected'] }[] {
  if (text.trim() === '') return [];
  return text
    .replace(/\s+$/, '')
    .split(/\r?\n/)
    .map((line) => {
      const [, start, word] = /^(.*?)(?:\t\s*|\s{2,})(accept|reject)\s*$/i.exec(line) ?? [];
      const input = (word ? start : line).trim();
      return {
        input: /^[ελ]$/.test(input) ? '' : input,
        expected: word ? (word.toLowerCase() as 'accept' | 'reject') : null,
      };
    });
}
