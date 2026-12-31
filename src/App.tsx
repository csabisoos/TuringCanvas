import { useEffect, useRef, type ReactElement } from 'react';
import { useDocumentStore } from './store/documentStore';
import { useSessionStore } from './store/sessionStore';
import { GrammarEditorView } from './components/views/GrammarEditorView';
import { HelpView } from './components/views/HelpView';
import { PumpingGameView } from './components/views/PumpingGameView';
import { RegexEditorView } from './components/views/RegexEditorView';
import { SettingsView } from './components/views/SettingsView';
import { NoticeArea } from './ui/components/Notice';
import { Conversions } from './ui/conversions/Conversions';
import { EditorScreen } from './ui/editor/EditorScreen';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { followAddress } from './ui/files';
import { FileDrop } from './ui/FileDrop';
import { KindQuestion } from './ui/KindQuestion';
import { Header } from './ui/shell/Header';
import { formatRoute, useRoute, type Route } from './ui/shell/route';
import { Shell } from './ui/shell/Shell';
import { StartScreen } from './ui/start/StartScreen';

function App(): ReactElement {
  const route = useRoute();
  const address = formatRoute(route);
  const isRunning = useSessionStore((s) => s.run !== null);
  const isPresenting = useSessionStore((s) => s.presenting);

  useEffect(() => {
    followAddress();
    window.addEventListener('hashchange', followAddress);
    return () => {
      window.removeEventListener('hashchange', followAddress);
    };
  }, []);

  useAnnouncedScreen(route);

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
      <Shell header={isPresenting ? null : <Header key={address} mode={mode} />}>
        <ErrorBoundary resetKey={address}>
          <View route={route} />
        </ErrorBoundary>
      </Shell>
      <FileDrop />
      <NoticeArea />
      <KindQuestion />
      {route.view === 'file' && <Conversions key={address} />}
    </>
  );
}

const TITLES = { settings: 'Settings, ', help: 'Help, ', pumping: 'Pumping lemma, ', start: '' };

/** A change of the screen shows in the title, and the keyboard goes on in the new screen. */
function useAnnouncedScreen(route: Route): void {
  const address = formatRoute(route);
  const fileName = useDocumentStore((s) => s.doc?.name ?? 'TuringCanvas');
  const title =
    route.view === 'file' ? `${fileName}, TuringCanvas` : `${TITLES[route.view]}TuringCanvas`;
  useEffect(() => {
    document.title = title;
  }, [title]);
  const shown = useRef(address);
  useEffect(() => {
    if (shown.current === address) return;
    shown.current = address;
    if (document.activeElement === document.body) document.querySelector('main')?.focus();
  }, [address]);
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
      return <StartScreen />;
    case 'pumping':
      return old(<PumpingGameView key={route.family} family={route.family} />);
    case 'file':
      if (kind === null) return null; // It opens, or the address changes.
      if (kind === 'grammar') return old(<GrammarEditorView />);
      if (kind === 'regex') return old(<RegexEditorView />);
      return <EditorScreen />;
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
