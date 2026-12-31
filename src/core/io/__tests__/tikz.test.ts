import { expect, it } from 'vitest';
import { machine as atOnePlace } from '../../../__tests__/helpers/machine';
import type { GraphDocument } from '../../../types/document';
import { documentToTikz, escapeTex } from '../tikz';

const machine = (...args: Parameters<typeof atOnePlace>): GraphDocument => {
  const doc = atOnePlace(...args);
  return { ...doc, states: doc.states.map((s, i) => ({ ...s, x: 200 * i })) };
};
const rename = (doc: GraphDocument, ...names: string[]): GraphDocument => ({
  ...doc,
  states: doc.states.map((s, i) => ({ ...s, name: names[i] ?? s.name })),
});
/** Without escaped characters and comments. */
const plain = (tex: string): string => tex.replace(/^%.*$/gm, '').replace(/\\[\\{}$&#%_]/g, '');

it('escapes every character that has a meaning in TeX', () => {
  expect(escapeTex('a{b}$&#%_')).toBe('a\\{b\\}\\$\\&\\#\\%\\_');
  expect(escapeTex('\\^~<>|')).toBe(
    '\\textbackslash{}\\textasciicircum{}\\textasciitilde{}\\textless{}\\textgreater{}\\textbar{}',
  );
});

it('names that look alike are different nodes', () => {
  const tex = documentToTikz(rename(machine('fa', '>q0 *q1', ['q0 q1 a']), 'q-1', 'q_1'));
  expect(tex).toMatch(/\\node\[state, initial\] \(s0\) at \(0\.00, .*\{q-1\}/);
  expect(tex).toMatch(/\\node\[state, accepting\] \(s1\) at .*\{q\\_1\}/);
  expect(tex).toContain('(s0) edge node {$a$} (s1)');
});

it('indexes, ε, □, loops and opposite transitions', () => {
  const fa = documentToTikz(machine('fa', '>q0 *q1', ['q0 q0 ε', 'q0 q1 a, b', 'q1 q0 a']));
  expect(fa).toContain('{$q_{0}$}');
  expect(fa).toContain('(s0) edge [loop above] node {$\\varepsilon$} (s0)');
  expect(fa).toMatch(/\(s0\) edge \[bend left=\d+\] node \{\$a, b\$\} \(s1\)/);
  expect(documentToTikz(machine('tm', '>*q0', ['q0 q0 □; 1, R']))).toContain('$\\square; 1, R$');
  expect(documentToTikz(machine('pda', '>*q0', ['q0 q0 a, Z; aZ | b, a; ε']))).toContain(
    '{$a, Z; aZ$ \\\\{} $b, a; \\varepsilon$}',
  );
});

it('y grows upwards and 60 px are 1 cm', () => {
  const doc = machine('fa', '>q0 q1', []);
  const tex = documentToTikz({
    ...doc,
    states: doc.states.map((s, i) => ({ ...s, x: -30 + 120 * i, y: 60 * i })),
  });
  expect(tex).toContain('(s0) at (0.00, 0.00)');
  expect(tex).toContain('(s1) at (2.00, -1.00)');
});

it('a Moore state shows its output, a note its text', () => {
  const moore = machine('moore', '>q0', []);
  const tex = documentToTikz({
    ...moore,
    states: moore.states.map((s) => ({ ...s, output: '%' })),
    notes: [{ id: 'n', x: 0, y: 200, text: '[50 %]\n[x]' }],
  });
  expect(tex).toContain('state with output');
  expect(tex).toContain('{$q_{0}$ \\nodepart{lower} $\\%$}');
  expect(tex).toContain('{[50 \\%] \\\\{} [x]}');
});

it('is balanced and uses only nodes it defines, whatever the names', () => {
  const names = ['a}b', '\\end{x}', '$%&', 'q_{1}^2', '~#', 'állapot', '状態'];
  const doc = machine('fa', names.map((_, i) => `q${i.toString()}`).join(' '), [
    'q0 q1 {, }, \\, $',
    'q1 q2 %, #, _, ^, ~',
    'q5 q6 á',
  ]);
  const tex = documentToTikz(rename(doc, ...names));
  let depth = 0;
  for (const c of plain(tex)) {
    depth += c === '{' ? 1 : c === '}' ? -1 : 0;
    expect(depth).toBeGreaterThanOrEqual(0);
  }
  expect(depth).toBe(0);
  const defined = new Set([...tex.matchAll(/\\node\[[^(]*\((s\d+)\)/g)].map((m) => m[1]));
  const used = [...tex.matchAll(/^ {4}\((s\d+)\) edge.*\((s\d+)\)/gm)].flatMap((m) => [m[1], m[2]]);
  expect(defined.size).toBe(names.length);
  expect(used).toHaveLength(6);
  for (const node of used) expect(defined).toContain(node);
  expect(tex).toContain('XeLaTeX');
});

it('names the packages, and leaves out the path without transitions', () => {
  const tex = documentToTikz(machine('fa', '>q0', []));
  expect(tex.split('\n')[0]).toBe('% \\usepackage{amsmath,amssymb,tikz}');
  expect(tex).toContain('% \\usetikzlibrary{automata,positioning,arrows.meta}');
  expect(tex).not.toContain('\\path');
  expect(tex).not.toContain('XeLaTeX');
});
