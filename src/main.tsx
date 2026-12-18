import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import ErrorBoundary from './components/ErrorBoundary.tsx';
import './index.css';

// Auto-reload (with loop guard + cache-bust) on Vite chunk fetch failures after a new deploy
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  const key = 'seprisa_preload_reload_at';
  const last = Number(sessionStorage.getItem(key) || '0');
  if (Date.now() - last > 15_000) {
    sessionStorage.setItem(key, String(Date.now()));
    console.warn('Vite preload error detected, reloading with cache-bust...', event);
    const url = new URL(window.location.href);
    url.searchParams.set('_cb', String(Date.now()));
    window.location.replace(url.toString());
  } else {
    console.error('Vite preload error persisted after reload; skipping auto-reload loop.', event);
  }
});

// Register custom Web Push Service Worker if supported
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
  });
}

const rootElement = document.getElementById('root');
if (rootElement) {
  try {
    createRoot(rootElement).render(
      <StrictMode>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      </StrictMode>,
    );
  } catch (err) {
    console.error('Error mounting React app:', err);
  }
}

// Ensure splash screen is hidden
if (typeof (window as any).__hideSplash === 'function') {
  (window as any).__hideSplash();
} else {
  const splash = document.getElementById('splash');
  if (splash) {
    splash.style.opacity = '0';
    splash.style.pointerEvents = 'none';
    setTimeout(() => splash.remove(), 400);
  }
}

