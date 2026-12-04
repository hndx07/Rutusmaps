import { useEffect, type RefObject } from 'react';

// Geser mendatar dengan mouse, jari, atau pena pada daftar yang bisa di-scroll (Karya, Artikel).
// Kuncinya: CSS memberi daftar `touch-action: pan-y`, jadi gerak VERTIKAL selalu menggulir halaman oleh browser (tidak pernah "tertahan" di daftar),
// sedangkan gerak MENDATAR ditangani di sini: ikut jari/kursor, lalu meluncur dan berhenti tepat di kartu terdekat.
// Klik/tap biasa tetap membuka tautan; klik yang didahului seretan dibatalkan.
export function useDragScroll(ref: RefObject<HTMLElement | null>, deps: unknown[] = []) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let down = false, moved = false, sx = 0, sl = 0, id = -1, lx = 0, lt = 0, v = 0, done = 0;
    const max = () => Math.max(0, el.scrollWidth - el.clientWidth);
    const snapTarget = (proj: number) => {
      const pad = parseFloat(getComputedStyle(el).scrollPaddingLeft) || 0, er = el.getBoundingClientRect();
      let best = Math.min(max(), Math.max(0, proj)), bd = Infinity;
      for (const k of Array.from(el.children) as HTMLElement[]) {
        const x = Math.min(max(), Math.max(0, k.getBoundingClientRect().left - er.left + el.scrollLeft - pad)), d = Math.abs(x - proj);
        if (d < bd) { bd = d; best = x; }
      }
      return best;
    };
    const onDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      clearTimeout(done);
      down = true; moved = false; sx = lx = e.clientX; sl = el.scrollLeft; id = e.pointerId; lt = performance.now(); v = 0;
    };
    const onMove = (e: PointerEvent) => {
      if (!down) return;
      const dx = e.clientX - sx;
      if (!moved && Math.abs(dx) > 6) {
        moved = true; el.classList.add('dragging');
        try { el.setPointerCapture(id); } catch { /* abaikan */ }
      }
      if (!moved) return;
      const now = performance.now(), dt = Math.max(1, now - lt);
      v = v * 0.6 + ((e.clientX - lx) / dt) * 0.4; lx = e.clientX; lt = now;     // px/ms, dihaluskan
      el.scrollLeft = sl - dx;
      if (e.cancelable) e.preventDefault();
    };
    const end = () => {
      if (!down) return;
      down = false;
      if (!moved) return;
      try { el.releasePointerCapture(id); } catch { /* abaikan */ }
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const proj = el.scrollLeft - (performance.now() - lt < 80 ? v * 240 : 0);  // luncur sedikit searah gerakan terakhir
      el.scrollTo({ left: snapTarget(proj), behavior: reduce ? 'auto' : 'smooth' });
      done = window.setTimeout(() => el.classList.remove('dragging'), reduce ? 0 : 520);
    };
    const onClick = (e: MouseEvent) => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } };
    const noDrag = (e: DragEvent) => e.preventDefault();
    el.addEventListener('pointerdown', onDown); el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    el.addEventListener('click', onClick, true); el.addEventListener('dragstart', noDrag);
    return () => {
      clearTimeout(done); el.classList.remove('dragging');
      el.removeEventListener('pointerdown', onDown); el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', end); el.removeEventListener('pointercancel', end);
      el.removeEventListener('click', onClick, true); el.removeEventListener('dragstart', noDrag);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
