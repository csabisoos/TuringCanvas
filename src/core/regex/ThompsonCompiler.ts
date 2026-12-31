import type { AutomataEdge, AutomataNode } from '../../types/ui';
import { escapeLiteral } from '../regexFormatter';
import type { RegexNode } from './RegexAST';

/** One part of the expression and what it adds to the automaton. States are numbers. */
export interface ThompsonPart {
  node: RegexNode;
  start: number;
  end: number;
  /** For a repetition: the ends of the repeated part. */
  inner: { start: number; end: number } | null;
  moves: { from: number; to: number; read: string }[];
}

interface Size {
  width: number;
  up: number;
  down: number;
}

const LETTER = 150;
const EPSILON = 110;
const ROW = 70;

/** The parts of `abc` or `a|b|c`; the parser nests them to the left. */
function operands(node: RegexNode): RegexNode[] {
  const parts: RegexNode[] = [];
  let rest = node;
  while ((rest.type === 'concat' || rest.type === 'union') && rest.type === node.type) {
    parts.push(rest.right);
    rest = rest.left;
  }
  return [...parts, rest].reverse();
}

/** The height of an arc over `width` that misses the states next to its ends. */
function arc(width: number): number {
  const along = EPSILON / width;
  return 76 / (4 * along * (1 - along)) + 30;
}

/**
 * Thompson's construction. The start of a part has no way in and its end no way out, so the end
 * of one part can be the start of the next. The parts come in the order in which they are built.
 */
export function thompson(ast: RegexNode): {
  parts: ThompsonPart[];
  positions: { x: number; y: number }[];
} {
  const parts: ThompsonPart[] = [];
  const positions = [{ x: 100, y: 240 }];
  const sizes = new Map<RegexNode, Size>();

  const measure = (node: RegexNode): Size => {
    const known = sizes.get(node);
    if (known) return known;
    let size = { width: LETTER, up: ROW, down: ROW };
    if (node.type === 'concat' || node.type === 'union') {
      const all = operands(node).map(measure);
      const sum = (key: keyof Size): number => all.reduce((n, s) => n + s[key], 0);
      const most = (key: keyof Size): number => all.reduce((n, s) => Math.max(n, s[key]), 0);
      const half = (sum('up') + sum('down')) / 2;
      size =
        node.type === 'concat'
          ? { width: sum('width'), up: most('up'), down: most('down') }
          : { width: most('width') + 2 * EPSILON, up: half, down: half };
    } else if (node.type === 'star' || node.type === 'plus') {
      const { width, up, down } = measure(node.child);
      const whole = width + 2 * EPSILON;
      // Between two rows there is room for the way back; around one letter it hardly bends.
      const back = node.child.type === 'union' || width === LETTER ? 0 : arc(width);
      size = { width: whole, up: up + arc(whole), down: down + back };
    }
    sizes.set(node, size);
    return size;
  };

  const addState = (x: number, y: number): number =>
    positions.push({ x: Math.round(x), y: Math.round(y) }) - 1;

  const build = (node: RegexNode, start: number): number => {
    const { x, y } = positions[start];
    const { width, up } = measure(node);
    const part = (
      end: number,
      moves: ThompsonPart['moves'],
      inner: ThompsonPart['inner'] = null,
    ): number => {
      parts.push({ node, start, end, inner, moves });
      return end;
    };
    switch (node.type) {
      case 'literal':
      case 'epsilon': {
        const read = node.type === 'literal' ? node.value : 'ε';
        const end = addState(x + width, y);
        return part(end, [{ from: start, to: end, read }]);
      }
      case 'empty_set':
        return part(addState(x + width, y), []);
      case 'concat':
        return part(
          operands(node).reduce((from, next) => build(next, from), start),
          [],
        );
      case 'union': {
        let top = y - up;
        const ends = operands(node).map((option) => {
          const size = measure(option);
          const from = addState(x + EPSILON, top + size.up);
          top += size.up + size.down;
          return { from, to: build(option, from) };
        });
        const end = addState(x + width, y);
        return part(
          end,
          ends.flatMap(({ from, to }) => [
            { from: start, to: from, read: 'ε' },
            { from: to, to: end, read: 'ε' },
          ]),
        );
      }
      case 'star':
      case 'plus': {
        const from = addState(x + EPSILON, y);
        const to = build(node.child, from);
        const end = addState(x + width, y);
        const moves = [
          { from: start, to: from, read: 'ε' },
          { from: to, to: from, read: 'ε' },
          { from: to, to: end, read: 'ε' },
        ];
        if (node.type === 'star') moves.push({ from: start, to: end, read: 'ε' });
        return part(end, moves, { start: from, end: to });
      }
    }
  };
  build(ast, 0);
  return { parts, positions };
}

/** The expression as text, with only the brackets it needs. */
export function regexText(node: RegexNode): string {
  const inBrackets = (child: RegexNode, types: RegexNode['type'][]): string =>
    types.includes(child.type) ? `(${regexText(child)})` : regexText(child);
  switch (node.type) {
    case 'literal':
      return escapeLiteral(node.value);
    case 'epsilon':
      return 'ε';
    case 'empty_set':
      return '∅';
    case 'union':
      return operands(node).map(regexText).join('|');
    case 'concat':
      return operands(node)
        .map((part) => inBrackets(part, ['union']))
        .join('');
    case 'star':
    case 'plus':
      return `${inBrackets(node.child, ['union', 'concat'])}${node.type === 'star' ? '*' : '⁺'}`;
  }
}

/** For the older algorithms, with the names of the states as ids. */
export function compileRegex(ast: RegexNode): { nodes: AutomataNode[]; edges: AutomataEdge[] } {
  const { parts, positions } = thompson(ast);
  const id = (state: number): string => `q${state.toString()}`;
  const { end } = parts[parts.length - 1];
  const nodes = positions.map((position, i) => ({
    id: id(i),
    label: id(i),
    position,
    isInitial: i === 0,
    isAccepting: i === end,
  }));
  const edges = new Map<string, AutomataEdge>();
  for (const { from, to, read } of parts.flatMap((part) => part.moves)) {
    const key = `${id(from)}->${id(to)}`;
    const edge = edges.get(key) ?? { id: key, source: id(from), target: id(to), symbols: [] };
    if (!edge.symbols.includes(read)) edge.symbols.push(read);
    edges.set(key, edge);
  }
  return { nodes, edges: [...edges.values()] };
}
