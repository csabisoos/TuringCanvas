import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { CompareAutomataModal } from '../../components/conversions/CompareAutomataModal';
import { DfaMinimizationModal } from '../../components/conversions/DfaMinimizationModal';
import { NfaToDfaModal } from '../../components/conversions/NfaToDfaModal';
import { StateEliminationModal } from '../../components/conversions/StateEliminationModal';
import { TransducerConversionModal } from '../../components/conversions/TransducerConversionModal';
import { ExportLatexModal } from '../../components/io/ExportLatexModal';
import { useDocumentStore } from '../../store/documentStore';
import { isGraph, useSessionStore, type RunState } from '../../store/sessionStore';
import { Canvas, type Marks } from '../canvas/Canvas';
import { Button } from '../components/Button';
import { ComputationTree } from '../run/ComputationTree';
import { ResultBar } from '../run/ResultBar';
import { RunControls } from '../run/RunControls';
import { RunMargin } from '../run/RunMargin';
import { TestMany } from '../run/TestMany';
import { Examples } from '../start/Examples';
import { DefinitionPanel } from './DefinitionPanel';
import { Margin } from './Margin';
import { RunBar } from './RunBar';
import { ToolPalette } from './ToolPalette';

const closeDialog = (): void => {
  useSessionStore.setState({ dialog: null });
};

export function EditorScreen(): ReactElement | null {
  const doc = useDocumentStore((s) => (isGraph(s.doc) ? s.doc : null));
  const run = useSessionStore((s) => s.run);
  const isPresenting = useSessionStore((s) => s.presenting);
  const dialog = useSessionStore((s) => s.dialog);
  const marks = useMemo(() => marksOf(run), [run]);
  if (!doc) return null;
  return (
    <div className="relative flex min-h-0 flex-1">
      {isPresenting ? (
        <PresentationBar>
          <DefinitionPanel doc={doc} readOnly />
        </PresentationBar>
      ) : (
        <Margin label={run ? 'Computation' : 'Definition'}>
          {run ? <RunMargin doc={doc} /> : <DefinitionPanel doc={doc} />}
        </Margin>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <Canvas readOnly={run !== null} marks={marks}>
          {!run && <ToolPalette />}
        </Canvas>
        <ResultBar doc={doc} />
        {run ? <RunControls doc={doc} isBig={isPresenting} /> : <RunBar doc={doc} />}
      </div>
      {dialog === 'tests' && <TestMany doc={doc} onClose={closeDialog} />}
      {dialog === 'examples' && <Examples onClose={closeDialog} />}
      {dialog === 'tree' && <ComputationTree doc={doc} />}
      {/* The windows of the old interface, until Milestones 7 and 10 replace them. */}
      <div className="contents text-gray-100">
        <ExportLatexModal />
        <NfaToDfaModal />
        <DfaMinimizationModal />
        <StateEliminationModal />
        <CompareAutomataModal />
        <TransducerConversionModal isOpen={dialog === 'transducer'} onClose={closeDialog} />
      </div>
    </div>
  );
}

function marksOf(run: RunState | null): Marks | undefined {
  if (!run) return undefined;
  const { simulation, shown } = run;
  return {
    states: new Map(
      simulation.steps()[shown].configurations.map((c) => [c.stateId, 'active' as const]),
    ),
    transitions: new Map(simulation.movesAfter(shown).map((id) => [id, 'next' as const])),
  };
}

const leave = (): void => {
  useSessionStore.setState({ presenting: false });
};

/** No header and no margin: the drawing, the tape and the steps fill the screen. */
function PresentationBar({ children }: { children: ReactElement }): ReactElement {
  const [showsDefinition, setShowsDefinition] = useState(false);
  useEffect(() => {
    // Not every browser allows it; the view works without.
    document.documentElement.requestFullscreen().catch(() => undefined);
    const onChange = (): void => {
      if (!document.fullscreenElement) leave();
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') leave();
    };
    document.addEventListener('fullscreenchange', onChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      window.removeEventListener('keydown', onKeyDown);
      if (document.fullscreenElement) void document.exitFullscreen();
    };
  }, []);
  return (
    <>
      <div className="absolute top-5 right-6 z-20 flex flex-wrap justify-end gap-2.5 [&>*]:bg-paper">
        <Button
          variant="outline"
          aria-expanded={showsDefinition}
          onClick={() => {
            setShowsDefinition(!showsDefinition);
          }}
        >
          {showsDefinition ? 'Hide definition' : 'Show definition'}
        </Button>
        <Button variant="outline" icon="close" onClick={leave}>
          Leave presentation view
        </Button>
      </div>
      {showsDefinition && (
        <aside
          aria-label="Definition"
          className="w-[376px] flex-none overflow-y-auto bg-margin px-7 pt-7 pb-5 max-[699px]:absolute max-[699px]:inset-y-0 max-[699px]:z-10"
        >
          {children}
        </aside>
      )}
    </>
  );
}
