// Globe hero Jendela Maps (beranda SSR). Memakai WorldWalk.tsx yang sama dengan hero RUtusdev (palet Edge),
// dipasang ke <div id="jm-globe"> di dalam .hero, lalu dihubungkan ke efek scroll: teks naik & memudar,
// globe paralaks, dan sudut bawah hero berubah dari bulat ke kotak lewat .corners.
// Halaman tetap utuh tanpa JavaScript (hanya latar gradasi, tanpa globe). Keluar sebagai /jm-globe.js (nama tetap).
import { onScrollFrame, clamp, reducedMotion } from './scroll';

const slot = document.getElementById('jm-globe');
const hero = slot?.closest<HTMLElement>('.hero') ?? null;

if (slot && hero) {
  // Lazy: React + globe (WorldWalk) diunduh sebagai chunk terpisah setelah peramban senggang, sehingga teks hero (LCP)
  // dan gambar di atas lipatan tidak bersaing dengan JavaScript globe. Latar gradasi hero sudah tampil sebagai kerangka.
  const mount = () => {
    Promise.all([import('react'), import('react-dom/client'), import('./WorldWalk')])
      .then(([React, { createRoot }, { default: WorldWalk }]) => { createRoot(slot).render(React.createElement(WorldWalk, { clouds: false, labels: false })); })
      .catch(() => { /* tanpa globe: hero tetap terbaca */ });
  };
  const ric = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
  if (ric) ric(mount, { timeout: 1500 }); else setTimeout(mount, 300);

  // Tinggi hero ditentukan isi teks (font web bisa mengubahnya setelah globe dihitung): minta WorldWalk mengukur ulang.
  let rz = 0;
  const ro = new ResizeObserver(() => { if (!rz) rz = requestAnimationFrame(() => { rz = 0; dispatchEvent(new Event('resize')); }); });
  ro.observe(hero);

  if (!reducedMotion()) {
    const body = hero.querySelector<HTMLElement>('.hero-in');
    const corners = hero.querySelector<HTMLElement>('.corners');
    let globe: HTMLElement | null = null, H = hero.offsetHeight, lastHp = -1;
    const ro2 = new ResizeObserver(() => { H = hero.offsetHeight; });
    ro2.observe(hero);
    onScrollFrame(y => {
      const hp = clamp(y / (H * 0.55));
      if (hp === 1 && lastHp === 1) return undefined;   // hero sudah di luar layar: tidak perlu digambar ulang
      lastHp = hp;
      const cs = clamp(1 - y / (H * 0.4));
      return () => {
        globe ||= slot.querySelector<HTMLElement>('.ww');
        if (body) { body.style.transform = `translate3d(0,${(-hp * 80).toFixed(1)}px,0) scale(${(1 - hp * 0.06).toFixed(3)})`; body.style.opacity = String(clamp(1 - hp * 1.25)); }
        if (globe) globe.style.transform = `translate3d(0,${(hp * 70).toFixed(1)}px,0)`;
        corners?.style.setProperty('--s', String(cs));
      };
    });
  }
}
