import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import WorldWalk from './WorldWalk';

const host = document.querySelector<HTMLElement>('[data-jm-globe]');
if (host) createRoot(host).render(<StrictMode><WorldWalk /></StrictMode>);
