import { describe, it, expect } from 'vitest';
import {
  applyCircularLayout,
  applyHierarchicalLayout,
  applyForceLayout,
  autoLayout,
} from '../core/layout/graphLayout';
import type { AutomataNode, AutomataEdge } from '../types/ui';
import { rng } from './helpers/random';

describe('Graph Auto-Layout Algorithms', () => {
  const sampleNodes: AutomataNode[] = [
    { id: 'q0', position: { x: 0, y: 0 }, label: 'q0', isInitial: true, isAccepting: false },
    { id: 'q1', position: { x: 0, y: 0 }, label: 'q1', isInitial: false, isAccepting: false },
    { id: 'q2', position: { x: 0, y: 0 }, label: 'q2', isInitial: false, isAccepting: true },
  ];

  const sampleEdges: AutomataEdge[] = [
    { id: 'e0', source: 'q0', target: 'q1', symbols: ['a'] },
    { id: 'e1', source: 'q1', target: 'q2', symbols: ['b'] },
  ];

  describe('applyCircularLayout', () => {
    it('arranges nodes in distinct positions around a circle', () => {
      const positioned = applyCircularLayout(sampleNodes);
      expect(positioned).toHaveLength(3);

      // Verify no two nodes share the exact same position
      const posKeys = new Set(
        positioned.map((n) => `${n.position.x.toFixed(1)},${n.position.y.toFixed(1)}`),
      );
      expect(posKeys.size).toBe(3);
    });

    it('handles empty or single node gracefully', () => {
      expect(applyCircularLayout([])).toEqual([]);
      const single = applyCircularLayout([sampleNodes[0]]);
      expect(single).toHaveLength(1);
    });
  });

  describe('applyHierarchicalLayout', () => {
    it('positions start state before successor states along the X axis', () => {
      const positioned = applyHierarchicalLayout(sampleNodes, sampleEdges);
      const q0 = positioned.find((n) => n.id === 'q0');
      const q1 = positioned.find((n) => n.id === 'q1');
      const q2 = positioned.find((n) => n.id === 'q2');

      expect(q0).toBeDefined();
      expect(q1).toBeDefined();
      expect(q2).toBeDefined();

      if (q0 && q1 && q2) {
        expect(q0.position.x).toBeLessThan(q1.position.x);
        expect(q1.position.x).toBeLessThan(q2.position.x);
      }
    });
  });

  it('leaves room for a loop and its label between the states of a layer', () => {
    const nodes = ['q0', 'q1', 'q2'].map((id) => ({ ...sampleNodes[0], id }));
    const edges = ['q1', 'q2'].map((id) => ({ id, source: 'q0', target: id, symbols: ['a'] }));
    const [, a, b] = applyHierarchicalLayout(nodes, edges);
    // The label of a loop reaches 100 above the centre, a state 24 below its own.
    expect(b.position.y - a.position.y).toBeGreaterThan(130);
  });

  describe('applyForceLayout', () => {
    it('disentangles overlapping nodes via spring forces', () => {
      const overlapping: AutomataNode[] = [
        {
          id: 'q0',
          position: { x: 100, y: 100 },
          label: 'q0',
          isInitial: true,
          isAccepting: false,
        },
        {
          id: 'q1',
          position: { x: 100, y: 100 },
          label: 'q1',
          isInitial: false,
          isAccepting: false,
        },
        {
          id: 'q2',
          position: { x: 100, y: 100 },
          label: 'q2',
          isInitial: false,
          isAccepting: true,
        },
      ];
      const positioned = applyForceLayout(overlapping, sampleEdges, 30);
      expect(positioned).toHaveLength(3);

      const posKeys = new Set(
        positioned.map((n) => `${n.position.x.toFixed(0)},${n.position.y.toFixed(0)}`),
      );
      expect(posKeys.size).toBe(3);
    });
  });

  describe('spring layout', () => {
    const closest = (nodes: AutomataNode[]): number => {
      let distance = Infinity;
      nodes.forEach((a, i) => {
        for (const b of nodes.slice(i + 1)) {
          const gap = Math.hypot(a.position.x - b.position.x, a.position.y - b.position.y);
          distance = Math.min(distance, gap);
        }
      });
      return distance;
    };

    const randomGraph = (
      size: number,
      seed: number,
    ): { nodes: AutomataNode[]; edges: AutomataEdge[] } => {
      const next = rng(seed);
      const any = (): string => `s${String(Math.floor(next() * size))}`;
      return {
        nodes: Array.from({ length: size }, (_, i) => ({
          ...sampleNodes[1],
          id: `s${String(i)}`,
          position: { x: next() * 800, y: next() * 500 },
        })),
        edges: Array.from({ length: size * 2 }, (_, i) => ({
          id: `e${String(i)}`,
          source: any(),
          target: any(),
          symbols: ['a'],
        })),
      };
    };

    it('spring layout puts no two states closer than 90 px at 30 and 60 states', () => {
      for (const size of [2, 30, 60]) {
        for (let seed = 1; seed <= 5; seed++) {
          const { nodes, edges } = randomGraph(size, seed);
          expect(closest(applyForceLayout(nodes, edges))).toBeGreaterThanOrEqual(90);
          const onOneSpot = nodes.map((n) => ({ ...n, position: { x: 0, y: 0 } }));
          expect(closest(applyForceLayout(onOneSpot, edges))).toBeGreaterThanOrEqual(90);
        }
      }
    });

    it('gives the same result twice', () => {
      const { nodes, edges } = randomGraph(30, 1);
      expect(applyForceLayout(nodes, edges)).toEqual(applyForceLayout(nodes, edges));
    });
  });

  it('puts q10 after q2 on the circle', () => {
    const nodes = Array.from({ length: 11 }, (_, i) => ({
      ...sampleNodes[1],
      id: `s${String(10 - i)}`,
      isInitial: false,
    }));
    expect(applyCircularLayout(nodes).map((n) => n.id)[2]).toBe('s2');
  });

  describe('autoLayout unified dispatcher', () => {
    it('delegates to selected algorithm correctly', () => {
      const circ = autoLayout(sampleNodes, sampleEdges, 'circular');
      expect(circ).toHaveLength(3);
      const hier = autoLayout(sampleNodes, sampleEdges, 'hierarchical');
      expect(hier).toHaveLength(3);
      const force = autoLayout(sampleNodes, sampleEdges, 'force');
      expect(force).toHaveLength(3);
    });
  });
});
