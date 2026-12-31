import type { Configuration, SimStep } from './types';

export interface TreeNode {
  configuration: Configuration;
  children: TreeNode[];
}

/** The branches of a run with at most `limit` configurations, the earliest ones. */
export function computationTree(
  steps: readonly SimStep[],
  limit = 200,
): { root: TreeNode; total: number } {
  const root: TreeNode = { configuration: steps[0].configurations[0], children: [] };
  const nodes = new Map([[root.configuration.id, root]]);
  let total = 0;
  for (const { configurations } of steps) {
    total += configurations.length;
    for (const configuration of configurations) {
      if (nodes.size >= limit) break;
      const parent = nodes.get(configuration.parentId ?? -1);
      if (!parent) continue;
      const node = { configuration, children: [] };
      nodes.set(configuration.id, node);
      parent.children.push(node);
    }
  }
  return { root, total };
}
