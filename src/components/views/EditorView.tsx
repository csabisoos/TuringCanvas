import type { ReactNode } from 'react';
import { useDocumentStore } from '../../store/documentStore';
import { useAutomataStore } from '../../store/useAutomataStore';

import { ReactFlowProvider } from '@xyflow/react';
import { Sidebar } from '../ui/Sidebar';
import { ValidationBadge } from '../ui/ValidationBadge';
import { AutomataCanvas } from '../canvas/AutomataCanvas';
import { FastRunModal } from '../simulation/FastRunModal';
import { BatchTestModal } from '../simulation/BatchTestModal';
import { ExportLatexModal } from '../io/ExportLatexModal';
import { NfaToDfaModal } from '../conversions/NfaToDfaModal';
import { DfaMinimizationModal } from '../conversions/DfaMinimizationModal';
import { StateEliminationModal } from '../conversions/StateEliminationModal';
import { CompareAutomataModal } from '../conversions/CompareAutomataModal';
import { ComputationTreeDrawer } from '../simulation/ComputationTreeDrawer';

export function EditorView(): ReactNode {
  const openCount = useDocumentStore((s) => s.openCount);
  const editorMode = useAutomataStore((s) => s.editorMode);
  const setEditorMode = useAutomataStore((s) => s.setEditorMode);

  return (
    <ReactFlowProvider key={openCount}>
      <div className="flex flex-1 min-h-0">
        <Sidebar />

        <div className="flex-1 min-w-0 flex flex-col">
          <div className="flex-1 min-h-0">
            <AutomataCanvas />
          </div>
          <FastRunModal />
          <BatchTestModal />
          <ComputationTreeDrawer />
          <ExportLatexModal />
          <NfaToDfaModal />
          <DfaMinimizationModal />
          <StateEliminationModal />
          <CompareAutomataModal />

          {/* Mode toggle at bottom of canvas area */}
          <div className="border-t border-gray-800 bg-gray-900 p-3 flex items-center justify-end gap-3">
            <ValidationBadge />
            <button
              type="button"
              onClick={() => {
                setEditorMode(editorMode === 'edit' ? 'simulate' : 'edit');
              }}
              className="px-4 py-1.5 rounded-md text-sm font-medium transition-colors duration-150"
            >
              {editorMode === 'edit' ? 'Switch to Simulate' : 'Switch to Edit'}
            </button>
          </div>
        </div>
      </div>
    </ReactFlowProvider>
  );
}
