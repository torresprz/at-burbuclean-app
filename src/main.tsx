import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { watchGlobalErrors } from './lib/errorReport';
import { registerServiceWorker } from './lib/push';
import { watchSystemTheme } from './lib/theme';
import './styles/global.css';
import { App } from './app/App';

watchSystemTheme();
watchGlobalErrors();
registerServiceWorker();

// Tras un deploy, una app que ya estaba abierta pide archivos de pantallas que ya no existen.
// Se recarga una vez para tomar la versión nueva (si vuelve a fallar enseguida, lo muestra ErrorBoundary).
window.addEventListener('vite:preloadError', (event) => {
  const last = Number(sessionStorage.getItem('chunk-reload-at') ?? 0);
  if (Date.now() - last < 10_000) return;
  event.preventDefault();
  sessionStorage.setItem('chunk-reload-at', String(Date.now()));
  location.reload();
});
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
