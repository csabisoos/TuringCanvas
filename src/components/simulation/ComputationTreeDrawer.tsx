import { useState, useMemo, type ReactElement } from 'react';
import { useAutomataStore } from '../../store/useAutomataStore';
import { createSimulation, runToEnd } from '../../core/sim/engine';
import { computationTree, type TreeNode } from '../../core/sim/tree';
import type { Simulation } from '../../core/sim/types';
import { useDocumentStore } from '../../store/documentStore';
import { runnable } from '../../store/sessionStore';

interface TreeCardProps {
  node: TreeNode;
  sim: Simulation;
  nameOf: (stateId: string) => string;
  onSelectNode: (stateId: string) => void;
}

function TreeCard({ node, sim, nameOf, onSelectNode }: TreeCardProps): ReactElement {
  const [collapsed, setCollapsed] = useState(false);
  const { id, stateId, position, tapes } = node.configuration;
  const rest = Array.from(sim.input).slice(position).join('');

  const isLast = sim.steps()[sim.steps().length - 1].configurations.some((c) => c.id === id);
  const fate = sim.fate(id);
  const status = fate === 'accepts' ? 'accept' : fate === 'stuck' ? 'reject' : 'active';
  const statusBg =
    status === 'accept'
      ? 'border-emerald-600 bg-emerald-950/60 text-emerald-200'
      : status === 'reject'
        ? 'border-rose-700 bg-rose-950/40 text-rose-300'
        : 'border-amber-600 bg-amber-950/40 text-amber-200';
  const statusBadge = {
    accepts: '✓ Accept',
    stuck: '✕ Dead end',
    merged: 'Continues like another branch',
    continues: node.children.length === 0 && !isLast ? 'Next steps not drawn' : '',
  }[fate];

  return (
    <div className="flex flex-col items-center">
      {/* Node Card */}
      <div
        onClick={() => {
          onSelectNode(stateId);
        }}
        className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border shadow-sm cursor-pointer hover:brightness-125 transition-all text-xs ${statusBg}`}
      >
        <span className="font-bold text-white">{nameOf(stateId)}</span>
        {!tapes && <span className="font-mono text-gray-400 text-[11px]">[{rest || 'ε'}]</span>}
        {statusBadge && (
          <span className="text-[10px] font-semibold px-1 rounded bg-black/30">{statusBadge}</span>
        )}
        {node.children.length > 0 && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              setCollapsed(!collapsed);
            }}
            className="ml-1 text-[10px] text-gray-400 hover:text-white px-1"
          >
            {collapsed ? `+${String(node.children.length)}` : '−'}
          </button>
        )}
      </div>

      {/* Children branches */}
      {!collapsed && node.children.length > 0 && (
        <div className="flex flex-col items-center mt-2">
          <div className="w-px h-3 bg-gray-700" />
          <div className="flex gap-4 pt-1 border-t border-gray-800">
            {node.children.map((child) => (
              <TreeCard
                key={child.configuration.id}
                node={child}
                sim={sim}
                nameOf={nameOf}
                onSelectNode={onSelectNode}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function ComputationTreeDrawer(): ReactElement | null {
  const isTreeModalOpen = useAutomataStore((s) => s.isTreeModalOpen);
  const setTreeModalOpen = useAutomataStore((s) => s.setTreeModalOpen);
  const doc = useDocumentStore((s) => s.doc);
  const setActiveNodeIds = useAutomataStore((s) => s.setActiveNodeIds);

  const [inputStr, setInputStr] = useState('ab');

  const result = useMemo(() => {
    if (!isTreeModalOpen || !doc) return null;
    const machine = runnable();
    if (typeof machine === 'string') return machine;
    // shortcut: 200 configurations are drawn, until Milestone 6 has a tree that can be moved
    const sim = createSimulation(machine, inputStr, { maxConfigurations: 5000 });
    const { reason: why, outcome } = runToEnd(sim);
    // These kinds always end; only this window stops them.
    const reason =
      outcome === 'limit' && machine.kind !== 'pda' && machine.kind !== 'tm'
        ? 'Only the first 5,000 configurations were explored.'
        : why;
    return { sim, reason, ...computationTree(sim.steps(), 200) };
  }, [isTreeModalOpen, doc, inputStr]);
  const names = new Map(
    doc && 'states' in doc ? doc.states.map((s) => [s.id, s.name] as const) : [],
  );

  if (!isTreeModalOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="bg-gray-900 border border-gray-800 rounded-2xl shadow-2xl w-full max-w-5xl h-[80vh] flex flex-col overflow-hidden text-gray-100">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-800 flex items-center justify-between bg-gray-950/60">
          <div className="flex items-center gap-3">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <span>Nondeterministic Computation Tree</span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-indigo-900/50 text-indigo-400 border border-indigo-700 font-normal">
                Branching Paths
              </span>
            </h2>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 bg-gray-950 px-3 py-1 rounded-lg border border-gray-800 text-xs">
              <span className="text-gray-400">Test String:</span>
              <input
                type="text"
                value={inputStr}
                onChange={(e) => {
                  setInputStr(e.target.value);
                }}
                placeholder="Enter string (e.g. ab)"
                className="bg-transparent text-indigo-300 font-mono focus:outline-none w-28"
              />
            </div>
            <button
              onClick={() => {
                setTreeModalOpen(false);
              }}
              className="text-gray-400 hover:text-white px-2 py-1 text-sm cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>

        <p className="px-6 py-2 bg-gray-950/80 border-b border-gray-800 text-xs text-gray-200">
          {typeof result === 'string' ? result : result?.reason}
          {result !== null &&
            typeof result !== 'string' &&
            result.total > 200 &&
            ` Showing the first 200 of ${result.total.toLocaleString('en-US')} configurations.`}
        </p>

        {/* Tree Render Canvas */}
        <div className="flex-1 overflow-auto p-8 bg-gray-950 flex justify-center items-start">
          {result !== null && typeof result !== 'string' && (
            <TreeCard
              node={result.root}
              sim={result.sim}
              nameOf={(id) => names.get(id) ?? ''}
              onSelectNode={(stateId) => {
                setActiveNodeIds([stateId]);
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
}
