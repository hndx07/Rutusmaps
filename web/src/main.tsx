import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { LogoLoader } from './Loader';
// Portal pelanggan dimuat terpisah (lazy) agar tidak menambah ukuran bundel halaman publik.
const Portal = lazy(() => import('./portal/Portal'));
const isPortal = /^\/portal(\/|$)/.test(location.pathname);
import './tailwind.css';

// Cloudflare Web Analytics (tanpa cookie). Aktif hanya bila VITE_CF_BEACON_TOKEN diisi (32 karakter hex).
const beacon = import.meta.env.VITE_CF_BEACON_TOKEN as string | undefined;
if (beacon && /^[a-f0-9]{32}$/i.test(beacon)) {
  const s = document.createElement('script');
  s.defer = true; s.src = 'https://static.cloudflareinsights.com/beacon.min.js';
  s.setAttribute('data-cf-beacon', JSON.stringify({ token: beacon }));
  document.head.appendChild(s);
}

createRoot(document.getElementById('root')!).render(<StrictMode>{isPortal ? <Suspense fallback={<LogoLoader mode="screen" size={120} />}><Portal /></Suspense> : <App />}</StrictMode>);
