import { useEffect, type ReactElement } from 'react';
import { useDocumentStore } from './store/documentStore';
import { useAutomataStore } from './store/useAutomataStore';
import { Dashboard } from './components/views/Dashboard';
import { EditorView } from './components/views/EditorView';
import { GrammarEditorView } from './components/views/GrammarEditorView';
import { HelpView } from './components/views/HelpView';
import { PumpingGameView } from './components/views/PumpingGameView';
import { RegexEditorView } from './components/views/RegexEditorView';
import { SettingsView } from './components/views/SettingsView';
import { NoticeArea } from './ui/components/Notice';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { followAddress } from './ui/files';
import { KindQuestion } from './ui/KindQuestion';
import { Header } from './ui/shell/Header';
import { formatRoute, useRoute, type Route } from './ui/shell/route';
import { Shell } from './ui/shell/Shell';

function App(): ReactElement {
  const route = useRoute();
  const address = formatRoute(route);
  const isRunning = useAutomataStore((s) => s.editorMode === 'simulate');

  useEffect(() => {
    followAddress();
    window.addEventListener('hashchange', followAddress);
    return () => {
      window.removeEventListener('hashchange', followAddress);
    };
  }, []);

  const mode =
    route.view === 'file'
      ? isRunning
        ? 'running'
        : 'editing'
      : route.view === 'start'
        ? 'start'
        : 'plain';
  return (
    <>
      <Shell header={<Header key={address} mode={mode} />}>
        <ErrorBoundary resetKey={address}>
          <View route={route} />
        </ErrorBoundary>
      </Shell>
      <NoticeArea />
      <KindQuestion />
    </>
  );
}

function View({ route }: { route: Route }): ReactElement | null {
  const kind = useDocumentStore((s) =>
    route.view === 'file' && s.doc?.id === route.id ? s.doc.kind : null,
  );
  switch (route.view) {
    case 'settings':
      return <SettingsView />;
    case 'help':
      return <HelpView />;
    case 'start':
      return old(<Dashboard />);
    case 'pumping':
      return old(<PumpingGameView key={route.family} family={route.family} />);
    case 'file':
      if (kind === null) return null; // It opens, or the address changes.
      if (kind === 'grammar') return old(<GrammarEditorView />);
      if (kind === 'regex') return old(<RegexEditorView />);
      return old(<EditorView />);
  }
}

/** Views that keep their dark look until their own milestone replaces them. */
function old(view: ReactElement): ReactElement {
  return (
    <div className="flex min-h-full flex-none basis-full flex-col bg-gray-950 text-gray-100 [&>*]:min-h-0">
      {view}
    </div>
  );
}

export default App;
