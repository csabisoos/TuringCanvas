import { useEffect, useMemo, useRef, type ReactElement } from 'react';
import type { ParseTreeNode } from '../../core/grammar/LRParser';

const LEVEL = 80;
const GAP = 26;
const CHARACTER = 12;
/** More than this cannot be read, and takes long to draw. */
const MAX_NODES = 1500;

interface Placed {
  id: string;
  label: string;
  x: number;
  y: number;
  isLeaf: boolean;
  parent: { x: number; y: number } | null;
}

const widthOf = (label: string): number => Math.max(1, Array.from(label).length) * CHARACTER + GAP;

/** Leaves side by side, every other node over the middle of its children. null: too large. */
function layout(roots: ParseTreeNode[]): { nodes: Placed[]; width: number; height: number } | null {
  let count = 0;
  const pending = [...roots];
  for (let node = pending.pop(); node; node = pending.pop()) {
    if (++count > MAX_NODES) return null;
    pending.push(...node.children);
  }
  const nodes: Placed[] = [];
  let right = 0;
  let deepest = 0;
  const place = (node: ParseTreeNode, depth: number): Placed => {
    const y = depth * LEVEL + 20;
    deepest = Math.max(deepest, y);
    const start = right;
    const children = node.children.map((child) => place(child, depth + 1));
    const width = widthOf(node.label);
    // A name wider than everything below it needs the room itself.
    const spare = width - (right - start);
    if (spare > 0) {
      right += spare;
      for (const n of children.length > 0 ? nodes.filter((p) => p.x >= start) : []) {
        n.x += spare / 2;
      }
    }
    const x =
      children.length > 0
        ? (children[0].x + children[children.length - 1].x) / 2
        : start + width / 2;
    const placed: Placed = {
      id: node.id,
      label: node.label,
      x,
      y,
      isLeaf: children.length === 0,
      parent: null,
    };
    for (const child of children) child.parent = placed;
    nodes.push(placed);
    return placed;
  };
  for (const root of roots) place(root, 0);
  return { nodes, width: right, height: deepest + 24 };
}

/** The tree in brackets, for those who cannot see it. */
function inWords(node: ParseTreeNode): string {
  return node.children.length === 0
    ? node.label
    : `${node.label} (${node.children.map(inWords).join(' ')})`;
}

export function ParseTree({
  roots,
  current,
}: {
  roots: ParseTreeNode[];
  current: string | null;
}): ReactElement {
  const drawing = useMemo(() => layout(roots), [roots]);
  const box = useRef<HTMLDivElement>(null);
  const node = drawing?.nodes.find((n) => n.id === current);
  const [x, y] = [node?.x, node?.y];
  useEffect(() => {
    const { current: view } = box;
    if (!view || x === undefined || y === undefined) return;
    view.scrollTo({ left: x - view.clientWidth / 2, top: y - view.clientHeight / 2 });
  }, [x, y]);
  if (!drawing) {
    return (
      <p className="text-soft">
        The tree has more than {MAX_NODES.toLocaleString('en-US')} nodes and is not drawn.
      </p>
    );
  }
  const { nodes, width, height } = drawing;
  return (
    <div
      ref={box}
      tabIndex={0}
      role="group"
      aria-label="Parse tree, scrolls"
      className="max-h-[52vh] overflow-auto"
    >
      <svg
        role="img"
        aria-label={`Parse tree: ${roots.map(inWords).join(', ')}`}
        width={width}
        height={height}
        className="mx-auto block font-math"
      >
        {nodes.map(
          (n) =>
            n.parent && (
              <line
                key={n.id}
                x1={n.parent.x}
                y1={n.parent.y + 15}
                x2={n.x}
                y2={n.y - 17}
                className="stroke-ink stroke-[1.5]"
              />
            ),
        )}
        {nodes.map((n) => (
          <g key={n.id}>
            {n.id === current && (
              <rect
                x={n.x - widthOf(n.label) / 2 + 2}
                y={n.y - 18}
                width={widthOf(n.label) - 4}
                height={36}
                className="fill-none stroke-spot stroke-[2.5]"
              />
            )}
            <text
              x={n.x}
              y={n.y + 7}
              textAnchor="middle"
              data-leaf={n.isLeaf || undefined}
              className="fill-ink text-[23px]"
            >
              {n.label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
