import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { importOldRecentFiles } from './store/library';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Root element not found. Ensure index.html has <div id="root">.');
}

importOldRecentFiles();

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
