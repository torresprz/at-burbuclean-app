import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { watchSystemTheme } from './lib/theme';
import './styles/global.css';
import { App } from './app/App';

watchSystemTheme();
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
