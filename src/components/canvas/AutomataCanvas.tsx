import { type ComponentType, type ReactElement, useCallback, useMemo, useState } from 'react';
import {
  ReactFlow,
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  MarkerType,
  Panel,
  ConnectionMode,
} from '@xyflow/react';
import type { Node, NodeProps, Edge, NodeChange, NodeTypes, Connection } from '@xyflow/react';
import '@xyflow/react/dist/style.css';

import { useSettings } from '../../store/settingsStore';
import { PENDING_ID, useAutomataStore } from '../../store/useAutomataStore';
import { StateNode } from './StateNode';
import type { StateNodeData } from './StateNode';
import { AnnotationNode } from './AnnotationNode';
import { EditableEdge } from './EditableEdge';

// ── Custom node registry ──────────────────────────────────────────────────────

/** Alias that satisfies React Flow's ComponentType constraint for nodeTypes. */
type AnyNodeProps = NodeProps;

const nodeTypes: NodeTypes = {
  stateNode: StateNode as ComponentType<AnyNodeProps>,
  annotationNode: AnnotationNode as ComponentType<AnyNodeProps>,
};

/** Constant, because a new array on every render would re-register the key handler. */
const DELETE_KEYS = ['Backspace', 'Delete'];

const edgeTypes = {
  editableEdge: EditableEdge,
};

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Maps an `AutomataNode` from the Zustand store to a React Flow `Node`.
 * The `type` field routes React Flow to the `StateNode` renderer.
 */
function toFlowNode(
  node: {
    id: string;
    position: { x: number; y: number };
    label: string;
    isInitial: boolean;
    isAccepting: boolean;
    mooreOutput?: string;
  },
  selected: boolean,
  active: boolean,
): Node<StateNodeData> {
  return {
    id: node.id,
    selected,
    type: 'stateNode',
    position: node.position,
    // RF v12 keeps nodes visibility:hidden until it knows their dimensions.
    // StateNode renders a fixed w-14 h-14 circle (56 × 56 px) — declare
    // those here so hasDimensions is true from the very first render.
    width: 56,
    height: 56,
    // Without this React Flow forgets the handle positions on every change and
    // unmounts all edges for a frame.
    measured: { width: 56, height: 56 },
    data: {
      label: node.label,
      isInitial: node.isInitial,
      isAccepting: node.isAccepting,
      isActive: active,
      mooreOutput: node.mooreOutput,
    },
  };
}

/**
 * Maps an `AutomataEdge` from the Zustand store to a React Flow `Edge`.
 * Edge labels show the transition symbols joined by commas.
 */
function toFlowEdge(
  edge: { id: string; source: string; target: string; symbols: string[] },
  selected: boolean,
): Edge {
  const stroke = selected ? '#ffffff' : '#818cf8'; // indigo-400
  return {
    id: edge.id,
    selected,
    source: edge.source,
    target: edge.target,
    label: edge.symbols.join(', '),
    type: 'editableEdge',
    style: { stroke, strokeWidth: selected ? 3 : 2 },
    labelStyle: { fill: '#e0e7ff', fontSize: 12 }, // indigo-100
    labelBgStyle: { fill: '#1e1b4b', fillOpacity: 0.85 }, // indigo-950
    // Automata transitions are directed — always render an arrowhead at the target.
    markerEnd: { type: MarkerType.ArrowClosed, color: stroke },
  };
}

// ── Component ─────────────────────────────────────────────────────────────────

export function AutomataCanvas(): ReactElement {
  const showGrid = useSettings((s) => s.showGrid);
  const storeNodes = useAutomataStore((s) => s.nodes);
  const storeEdges = useAutomataStore((s) => s.edges);
  const pending = useAutomataStore((s) => s.pendingTransition);
  const annotations = useAutomataStore((s) => s.annotations);
  // An opened drawing is shown whole; a new one starts at the origin.
  const [fitsAtStart] = useState(storeNodes.length > 0);
  const activeNodeIds = useAutomataStore((s) => s.activeNodeIds);
  const onNodesChange = useAutomataStore((s) => s.onNodesChange);
  const onEdgesChange = useAutomataStore((s) => s.onEdgesChange);
  const onConnect = useAutomataStore((s) => s.onConnect);
  const editorMode = useAutomataStore((s) => s.editorMode);
  const editorTool = useAutomataStore((s) => s.editorTool);
  const selectedNodeIds = useAutomataStore((s) => s.selectedNodeIds);
  const selectedEdgeIds = useAutomataStore((s) => s.selectedEdgeIds);
  const deleteSelected = useAutomataStore((s) => s.deleteSelected);

  const isSimulating = editorMode === 'simulate';
  // Dragging from a handle only starts a new transition while the "Add Transition"
  // tool is armed — otherwise it would fire accidentally while repositioning states.
  const isConnectToolActive = editorMode === 'edit' && editorTool === 'connect';

  // Wrap onConnect to enforce handle semantics: connection MUST originate from a
  // 'source' handle and terminate at a 'target' handle. This prevents React Flow
  // from inferring direction based on spatial layout (left-to-right bias).
  const handleConnect = useCallback(
    (connection: Connection) => {
      // Only accept connections from explicit source→target handles
      if (connection.sourceHandle !== 'source' || connection.targetHandle !== 'target') {
        return;
      }
      onConnect(connection);
    },
    [onConnect],
  );

  // Delete through the store in one step. React Flow would report a state and its
  // transitions separately, which would take several undos to bring back.
  const handleBeforeDelete = useCallback(
    ({ nodes, edges }: { nodes: Node[]; edges: Edge[] }): Promise<boolean> => {
      deleteSelected(
        nodes.map((n) => n.id),
        edges.map((e) => e.id),
      );
      return Promise.resolve(false);
    },
    [deleteSelected],
  );

  // Notes grow with their text. React Flow hides a node that comes back without the
  // size it reported, so the sizes are kept here.
  const [sizes, setSizes] = useState<Record<string, Node['measured']>>({});
  const handleNodesChange = useCallback(
    (changes: NodeChange[]) => {
      for (const change of changes) {
        if (change.type === 'dimensions' && change.dimensions) {
          const { id, dimensions } = change;
          setSizes((all) => ({ ...all, [id]: dimensions }));
        }
      }
      onNodesChange(changes);
    },
    [onNodesChange],
  );

  const flowNodes = useMemo(() => {
    const selected = new Set(selectedNodeIds);
    const stateNodes = storeNodes.map((n) =>
      toFlowNode(n, selected.has(n.id), activeNodeIds.has(n.id)),
    );
    const annotationNodes: Node[] = annotations.map((ann) => ({
      id: ann.id,
      type: 'annotationNode',
      position: ann.position,
      selected: selected.has(ann.id),
      measured: sizes[ann.id],
      data: {
        text: ann.text,
      },
    }));
    return [...stateNodes, ...annotationNodes];
  }, [storeNodes, activeNodeIds, annotations, selectedNodeIds, sizes]);
  const flowEdges = useMemo(() => {
    const selected = new Set(selectedEdgeIds);
    const all = pending ? [...storeEdges, { id: PENDING_ID, ...pending, symbols: [] }] : storeEdges;
    return all.map((e) => toFlowEdge(e, selected.has(e.id)));
  }, [storeEdges, pending, selectedEdgeIds]);

  return (
    <div className="w-full h-full">
      <ReactFlow
        nodes={flowNodes}
        edges={flowEdges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={handleNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={handleConnect}
        onBeforeDelete={handleBeforeDelete}
        deleteKeyCode={isSimulating ? null : DELETE_KEYS}
        // Disable all graph mutations in simulate mode
        nodesDraggable={!isSimulating}
        nodesConnectable={isConnectToolActive}
        elementsSelectable={!isSimulating}
        defaultViewport={{ x: 0, y: 0, zoom: 1 }}
        fitView={fitsAtStart}
        fitViewOptions={{ maxZoom: 1, padding: 0.2 }}
        proOptions={{ hideAttribution: false }}
        defaultEdgeOptions={{ markerEnd: { type: MarkerType.ArrowClosed } }}
        connectionMode={ConnectionMode.Strict}
      >
        {showGrid && (
          <Background
            variant={BackgroundVariant.Dots}
            gap={20}
            size={1}
            color="#374151" // gray-700
          />
        )}
        <Controls showInteractive={false} />
        <MiniMap
          nodeColor="#4f46e5" // indigo-600
          maskColor="rgba(17,24,39,0.7)"
          style={{ background: '#111827' }} // gray-900
        />
        {isConnectToolActive && (
          <Panel position="top-center" className="mt-4 pointer-events-none">
            <div className="rounded-full bg-emerald-950/90 border border-emerald-700 px-3 py-1 text-xs text-emerald-300 font-medium select-none">
              Connect mode — drag between states to add a transition
            </div>
          </Panel>
        )}
        {storeNodes.length === 0 && (
          <Panel position="top-center" className="mt-20 pointer-events-none">
            <div className="flex flex-col items-center gap-2 text-center select-none">
              <div className="w-16 h-16 rounded-full border-2 border-dashed border-gray-600 flex items-center justify-center">
                <svg
                  width="24"
                  height="24"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#6b7280"
                  strokeWidth="1.5"
                >
                  <circle cx="12" cy="12" r="10" />
                </svg>
              </div>
              <p className="text-sm text-gray-500 font-medium">No states yet</p>
              <p className="text-xs text-gray-600">
                Click <strong className="text-gray-400">Add State</strong> in the sidebar to begin
              </p>
            </div>
          </Panel>
        )}
      </ReactFlow>
    </div>
  );
}
