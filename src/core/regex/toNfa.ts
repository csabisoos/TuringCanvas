import type { FaDocument, RegexDocument } from '../../types/document';
import { finiteAutomaton, transitionsOf } from '../conversions/prepare';
import { step, type Conversion, type ConversionStep, type Mark } from '../conversions/steps';
import { runBatch } from '../sim/engine';
import type { RegexNode } from './RegexAST';
import { parseRegex, RegexSyntaxError } from './RegexParser';
import { regexText, thompson, type ThompsonPart } from './ThompsonCompiler';

/** The tree, or what is wrong and where; position is an index into the text. */
export function readRegex(
  expression: string,
): { ok: true; ast: RegexNode } | { ok: false; message: string; position: number } {
  try {
    return { ok: true, ast: parseRegex(expression) };
  } catch (error) {
    if (!(error instanceof RegexSyntaxError)) throw error;
    return { ok: false, message: error.message, position: error.position };
  }
}

const id = (state: number): string => `q${state.toString()}`;

/** ε is '' in documents, but an escaped ε is a letter. */
const readOf = (parts: ThompsonPart[]): { from: string; to: string; read: string }[] =>
  parts.flatMap(({ node, moves }) =>
    moves.map(({ from, to, read }) => ({
      from: id(from),
      to: id(to),
      read: node.type === 'literal' ? read : '',
    })),
  );

function automaton(ast: RegexNode, name: string): { parts: ThompsonPart[]; result: FaDocument } {
  const { parts, positions } = thompson(ast);
  const { end } = parts[parts.length - 1];
  const states = positions.map(({ x, y }, i) => ({
    id: id(i),
    name: id(i),
    x,
    y,
    initial: i === 0,
    accepting: i === end,
  }));
  return { parts, result: finiteAutomaton(name, states, readOf(parts)) };
}

/** The letters of an expression, sorted; null if it has a mistake. */
export function alphabetOf(expression: string): string[] | null {
  const read = readRegex(expression);
  if (!read.ok) return null;
  const letters = thompson(read.ast).parts.flatMap(({ node }) =>
    node.type === 'literal' ? [node.value] : [],
  );
  return [...new Set(letters)].sort();
}

/** Whether each word belongs to the language; '' is ε. */
export function matches(
  expression: string,
  words: string[],
): { ok: true; results: boolean[] } | { ok: false; message: string; position: number } {
  const read = readRegex(expression);
  if (!read.ok) return read;
  const { result } = automaton(read.ast, '');
  return { ok: true, results: runBatch(result, words).map((r) => r.outcome === 'accepted') };
}

/** Longer parts are cut in the explanations. */
const SHOWN = 60;

/** Thompson's construction, one part of the expression in each step. */
export function regexToNfa(doc: RegexDocument): Conversion {
  const read = readRegex(doc.expression);
  if (!read.ok) return { ok: false, reason: read.message };
  const { parts, result } = automaton(read.ast, `${doc.name} as NFA`);
  for (const { node } of parts) {
    if (node.type === 'literal' && /[,;/|\sελ]/.test(node.value)) {
      return {
        ok: false,
        reason: `The letter ${node.value.trim() || '“space”'} has another meaning in the labels of a drawing, so the editor cannot show this automaton.`,
      };
    }
  }

  const stepAt = (index: number): ConversionStep => {
    const { node, start, end, inner, moves } = parts[index];
    const known = parts.slice(0, index + 1);
    const shown = new Set(
      known.flatMap((p) => [p.start, p.end, ...p.moves.flatMap((m) => [m.from, m.to])]).map(id),
    );
    const text = regexText(node);
    const ending =
      index === parts.length - 1
        ? ` That is all: the automaton starts in q0 and accepts in ${id(end)}.`
        : '';
    return step(
      `${text.length > SHOWN ? `${text.slice(0, SHOWN)}…` : text}: ${explain(node, id(start), id(end), inner)}${ending}`,
      {
        result: {
          ...result,
          states: result.states.filter((s) => shown.has(s.id)),
          transitions: transitionsOf(readOf(known)),
        },
        resultMarks: new Map<string, Mark>([
          [id(start), 'active'],
          [id(end), 'next'],
          ...moves.map((m): [string, Mark] => [JSON.stringify([id(m.from), id(m.to)]), 'used']),
        ]),
      },
    );
  };
  return { ok: true, source: doc, steps: parts.map((_, i) => () => stepAt(i)), result };
}

function explain(
  node: RegexNode,
  start: string,
  end: string,
  inner: ThompsonPart['inner'],
): string {
  switch (node.type) {
    case 'literal':
    case 'epsilon':
      return `one transition from ${start} to ${end} reads ${regexText(node)}.`;
    case 'empty_set':
      return `no transition leads from ${start} to ${end}, so nothing is accepted here.`;
    case 'concat':
      return 'the end of each part is the start of the next, so nothing is added.';
    case 'union':
      return `${start} leads with ε to the start of each part, and the end of each part leads with ε to ${end}.`;
    case 'star':
    case 'plus':
      return `${start} leads with ε ${node.type === 'star' ? `past the part to ${end}, for zero times, or ` : ''}into it. From its end ${id(inner?.end ?? 0)}, ε leads back to ${id(inner?.start ?? 0)} for one more time, or on to ${end}.`;
  }
}
