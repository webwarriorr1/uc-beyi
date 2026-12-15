import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

// Detect iOS Home Screen standalone PWA reliably even when iOS reports env(safe-area-inset-top)=0
if (
  typeof window !== 'undefined' &&
  ((window.navigator as unknown as { standalone?: boolean }).standalone === true ||
    window.matchMedia('(display-mode: standalone)').matches)
) {
  document.documentElement.classList.add('ios-standalone');
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
