import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

// Smart iOS standalone top-bar detection:
// - If iOS already draws a native status bar ABOVE the WebView (screen.height - innerHeight >= 35),
//   do NOT add a second 58px black bar!
// - Only pad when the WebView extends full-bleed behind the Dynamic Island (gap < 35).
function syncIosSafeTop() {
  if (typeof window === 'undefined') return;
  const isStandalone =
    (window.navigator as unknown as { standalone?: boolean }).standalone === true ||
    window.matchMedia('(display-mode: standalone)').matches;

  const screenGap = Math.max(0, window.screen.height - window.innerHeight);
  const needsTopCap = isStandalone && window.innerWidth <= 500 && screenGap < 35;

  document.documentElement.classList.toggle('ios-fullbleed-standalone', needsTopCap);
}

syncIosSafeTop();
window.addEventListener('resize', syncIosSafeTop);
window.addEventListener('orientationchange', syncIosSafeTop);

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
