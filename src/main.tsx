import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(<App />);

// PWA: registra o service worker (cache offline) só em produção e em
// contexto seguro. O caminho respeita a base do GitHub Pages.
if (
  import.meta.env.PROD &&
  'serviceWorker' in navigator &&
  (window.location.protocol === 'https:' || window.location.hostname === 'localhost')
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`)
      .catch(() => {
        // Sem service worker o site continua funcionando online.
      });
  });
}
