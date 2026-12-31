import type { ReactElement, ComponentType } from 'react';
import { useAutomataStore } from './store/useAutomataStore';
import { Topbar } from './components/ui/Topbar';
import { AppSidebar } from './components/ui/AppSidebar';
import { Dashboard } from './components/views/Dashboard';
import { EditorView } from './components/views/EditorView';
import { SettingsView } from './components/views/SettingsView';
import { HelpView } from './components/views/HelpView';
import { RegexEditorView } from './components/views/RegexEditorView';
import { GrammarEditorView } from './components/views/GrammarEditorView';
import { PumpingGameView } from './components/views/PumpingGameView';
import { LSystemView } from './components/views/LSystemView';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { OpenFileMessages } from './ui/OpenFile';

function App(): ReactElement {
  const contentView = useAutomataStore((s) => s.contentView);

  // Map contentView to the corresponding view component
  const viewComponents: Record<string, ComponentType> = {
    dashboard: Dashboard,
    editor: EditorView,
    settings: SettingsView,
    help: HelpView,
    regex: RegexEditorView,
    grammar: GrammarEditorView,
    pumping: PumpingGameView,
    lsystem: LSystemView,
  };

  const ViewComponent = viewComponents[contentView] ?? viewComponents.dashboard;

  return (
    <div className="h-dvh bg-gray-950 text-gray-100 flex flex-col overflow-hidden">
      {/* ── Top bar ─────────────────────────────────────────────────────── */}
      <Topbar />
      <OpenFileMessages />

      {/* ── Body: sidebar + switchable content area ─────────────────────── */}
      <div className="flex flex-1 min-h-0">
        {/* Persistent sidebar */}
        <AppSidebar />

        <main className="flex-1 min-w-0 min-h-0 flex flex-col overflow-auto">
          {/* Switchable content area based on contentView */}
          <ErrorBoundary resetKey={contentView}>
            <ViewComponent />
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
}

export default App;
