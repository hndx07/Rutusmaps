// Widget Turnstile untuk formulir masuk/daftar (panel admin & portal). `token` hanya terisi setelah verifikasi lolos,
// jadi tombol kirim cukup dinonaktifkan selama `token` kosong. Server tetap memeriksa token; ini lapisan di browser.
import { useEffect, useRef, useState } from 'react';
import { loadTurnstile } from './turnstile';

type Widget = { render(el: HTMLElement, o: Record<string, unknown>): string; reset(id: string): void; remove(id: string): void };
const widget = () => (window as unknown as { turnstile?: Widget }).turnstile;

export function useCaptcha(key: string, active = true, action?: string) {
  const box = useRef<HTMLDivElement>(null), wid = useRef<string>();
  const [token, setToken] = useState(''), [blocked, setBlocked] = useState(false);
  useEffect(() => {
    if (!key || !active) return;
    void loadTurnstile();
    let tries = 0;
    setBlocked(false);
    const id = setInterval(() => {
      const t = widget(), el = box.current;
      if (t && el) {
        clearInterval(id);
        const clear = () => setToken('');
        wid.current = t.render(el, { sitekey: key, theme: 'light', ...(el.clientWidth > 0 && el.clientWidth < 300 ? { size: 'compact' } : {}), ...(action ? { action } : {}),
          callback: (v: string) => { setBlocked(false); setToken(v); }, 'expired-callback': clear, 'timeout-callback': clear,
          'error-callback': () => { clear(); setBlocked(true); } });
      } else if (++tries > 75) { clearInterval(id); setBlocked(true); } // ±15 detik: skrip diblokir / tidak termuat
    }, 200);
    // Panel tidak aktif / ditutup: widget dibuang dan token lama tidak boleh dipakai lagi.
    return () => { clearInterval(id); if (wid.current) widget()?.remove(wid.current); wid.current = undefined; setToken(''); };
  }, [key, active, action]);
  // Token hanya berlaku sekali: setelah percobaan gagal, minta verifikasi baru.
  const reset = () => { setToken(''); if (wid.current) widget()?.reset(wid.current); };
  return { box, token, blocked, reset };
}
