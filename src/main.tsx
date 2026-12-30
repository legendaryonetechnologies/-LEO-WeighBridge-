import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { useWeighBridgeStore } from './store/useWeighBridgeStore';

// Hydrate initial light/dark theme immediately before render
const initialTheme = useWeighBridgeStore.getState().db.settings.theme;
document.documentElement.classList.toggle('dark', initialTheme === 'dark');

// Register optional app-shell service worker for offline capability
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Ignore registration failures in restricted environments
    });
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
