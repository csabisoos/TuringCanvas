import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { dropOldBlankFiles, importOldRecentFiles } from './store/library';
import { applyTheme, useSettings } from './store/settingsStore';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Root element not found. Ensure index.html has <div id="root">.');
}

applyTheme(useSettings.getState().theme);
importOldRecentFiles();
dropOldBlankFiles();

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
