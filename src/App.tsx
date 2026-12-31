import { Suspense, useEffect, useRef, type ReactElement, type ReactNode } from 'react';
import { useDocumentStore } from './store/documentStore';
import { useSessionStore } from './store/sessionStore';
import { Dialog } from './ui/components/Dialog';
import { NoticeArea } from './ui/components/Notice';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { followAddress } from './ui/files';
import { FileDrop } from './ui/FileDrop';
import { ShortcutsDialog } from './ui/help/ShortcutsDialog';
import { KindQuestion } from './ui/KindQuestion';
import {
  Conversions,
  EditorScreen,
  GrammarScreen,
  HelpScreen,
  loadAllScreens,
  PumpingScreen,
  RegexScreen,
  SettingsScreen,
} from './ui/screens';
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
    return (): void => {
      window.removeEventListener('hashchange', followAddress);
    };
  }, []);

  // After the first screen is complete.
  useEffect(() => {
    if (document.readyState === 'complete') loadAllScreens();
    else window.addEventListener('load', loadAllScreens, { once: true });
  }, []);

  useAnnouncedScreen(route, isRunning);

  const mode =
    route.view === 'file'
      ? isRunning
        ? 'running'
        : 'editing'
      : route.view === 'start'
        ? 'start'
        : 'plain';
  const title =
    route.view === 'pumping'
      ? `Pumping lemma, ${route.family === 'regular' ? 'Regular' : 'Context-free'} languages`
      : undefined;
  return (
    <>
      <Shell header={isPresenting ? null : <Header key={address} mode={mode} title={title} />}>
        <ErrorBoundary resetKey={address}>
          {/* With the key the last screen is gone at once, and its focus with it. */}
          <Suspense key={address} fallback={<Loading />}>
            <View route={route} />
          </Suspense>
        </ErrorBoundary>
        {route.view === 'file' && <ConversionWindow key={address} />}
      </Shell>
      <FileDrop />
      <NoticeArea />
      <KindQuestion />
      <ShortcutsDialog />
    </>
  );
}

const OTHER_WINDOWS = ['tests', 'examples', 'tree', 'shortcuts', 'latex'];

const closeWindow = (): void => {
  useSessionStore.setState({ dialog: null });
};

const inWindow = (content: ReactNode): ReactElement => (
  <Dialog title="Conversion" onClose={closeWindow}>
    {content}
  </Dialog>
);

/** Apart from the screen, which goes on if the conversions cannot be loaded. */
function ConversionWindow(): ReactElement | null {
  const dialog = useSessionStore((s) => s.dialog);
  if (dialog === null || OTHER_WINDOWS.includes(dialog)) return null;
  return (
    <ErrorBoundary resetKey={dialog} frame={inWindow}>
      <Suspense fallback={inWindow(<Loading />)}>
        <Conversions />
      </Suspense>
    </ErrorBoundary>
  );
}

function Loading(): ReactElement {
  return (
    <p role="status" className="m-auto p-6 text-soft">
      Loading…
    </p>
  );
}

const TITLES = { settings: 'Settings, ', help: 'Help, ', pumping: 'Pumping lemma, ', start: '' };

/** A change of the screen shows in the title, and the keyboard goes on in the new screen. */
function useAnnouncedScreen(route: Route, isRunning: boolean): void {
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
  // Stopping a run takes its buttons away.
  const wasRunning = useRef(isRunning);
  useEffect(() => {
    const hasStopped = wasRunning.current && !isRunning;
    wasRunning.current = isRunning;
    if (hasStopped && document.activeElement === document.body) {
      document.querySelector('main')?.focus();
    }
  }, [isRunning]);
}

function View({ route }: { route: Route }): ReactElement | null {
  const kind = useDocumentStore((s) =>
    route.view === 'file' && s.doc?.id === route.id ? s.doc.kind : null,
  );
  switch (route.view) {
    case 'settings':
      return <SettingsScreen />;
    case 'help':
      return <HelpScreen />;
    case 'start':
      return <StartScreen />;
    case 'pumping':
      return <PumpingScreen key={route.family} family={route.family} />;
    case 'file':
      if (kind === null) return null; // It opens, or the address changes.
      if (kind === 'grammar') return <GrammarScreen />;
      if (kind === 'regex') return <RegexScreen />;
      return <EditorScreen />;
  }
}

export default App;
