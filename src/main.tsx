import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

// Smart iOS standalone top-bar detection for iOS 18 & iOS 26 Liquid Glass:
// - If WebView runs full-bleed behind Dynamic Island (gap < 35): pad full 54px dark cap.
// - If iOS draws its native top bar above the WebView (gap >= 35): iOS 26 still bleeds a ~16px
//   frosted blur feather downward from the top edge -> pad a sleek 18px seamless #14110f cap
//   so the blur falls ONLY on #14110f (zero visible blur!) without a giant double black bar.
function syncIosSafeTop() {
  if (typeof window === 'undefined') return;
  const isStandalone =
    (window.navigator as unknown as { standalone?: boolean }).standalone === true ||
    window.matchMedia('(display-mode: standalone)').matches;

  const isMobile = window.innerWidth <= 500;
  const screenGap = Math.max(0, window.screen.height - window.innerHeight);

  document.documentElement.classList.toggle(
    'ios-fullbleed-standalone',
    isStandalone && isMobile && screenGap < 35
  );
  document.documentElement.classList.toggle(
    'ios-inset-standalone',
    isStandalone && isMobile && screenGap >= 35
  );
}

syncIosSafeTop();
window.addEventListener('resize', syncIosSafeTop);
window.addEventListener('orientationchange', syncIosSafeTop);

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// Smoothly fade out the native-style startup splash screen once React has painted
requestAnimationFrame(() => {
  const splash = document.getElementById('sancak-splash');
  if (!splash) return;
  window.setTimeout(() => {
    splash.classList.add('fade-out');
    window.setTimeout(() => splash.remove(), 500);
  }, 550);
});
