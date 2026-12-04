import { useEffect, useRef, useState, type ReactNode } from 'react';
import './auth-card.css';

export type AuthMode = 'login' | 'register';

// Kartu Masuk / Daftar: dua panel form + satu panel biru (warna sama dengan form Kontak) berlogo RUtusdev yang bergeser (pola SPMB).
// Hanya presentasi; seluruh logika ada di Auth.tsx. Gaya & animasi ada di auth-card.css.
// Panel yang tidak aktif dibuat `inert` lewat properti DOM (React 18 belum menangani atribut inert), jadi tidak bisa difokus/dibaca pembaca layar.
function Pane({ name, active, children }: { name: AuthMode; active: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = ref.current as (HTMLDivElement & { inert?: boolean }) | null; if (el) el.inert = !active; }, [active]);
  return (
    <div ref={ref} className="pa-pane" data-pane={name} data-active={active ? 'true' : 'false'} aria-hidden={!active}>
      <div className="pa-pane__inner"><div className="pa-pane__body">{children}</div></div>
    </div>
  );
}

export function AuthCard({ mode, onModeChange, loginPane, registerPane }: { mode: AuthMode; onModeChange: (m: AuthMode) => void; loginPane: ReactNode; registerPane: ReactNode }) {
  const isLogin = mode === 'login';
  const first = useRef(true);
  const [animating, setAnimating] = useState(false);

  // Layer GPU hanya selama animasi (dilepas saat diam agar teks tetap tajam).
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    setAnimating(true);
    const t = window.setTimeout(() => setAnimating(false), 1300);
    return () => window.clearTimeout(t);
  }, [mode]);

  return (
    <div className="pa-card" data-mode={mode} data-animating={animating ? 'true' : 'false'}>
      <Pane name="register" active={!isLogin}>{registerPane}</Pane>
      <div className="pa-main">
        <aside className="pa-overlay">
          {/* Tampil saat mode Masuk: ajakan mendaftar */}
          <div className="pa-msg" data-to="register" aria-hidden={!isLogin}>
            <img src="/logo-mark-light.svg" alt="" width="58" height="40" />
            <h3>Belum punya akun?</h3>
            <p>Daftar untuk memesan paket dan memantau tagihan.</p>
            <button type="button" className="pa-msg__btn" tabIndex={isLogin ? 0 : -1} onClick={() => onModeChange('register')}>Daftar sekarang</button>
          </div>
          {/* Tampil saat mode Daftar: ajakan masuk */}
          <div className="pa-msg" data-to="login" aria-hidden={isLogin}>
            <img src="/logo-mark-light.svg" alt="" width="58" height="40" />
            <h3>Sudah punya akun?</h3>
            <p>Masuk untuk melihat pesanan dan tagihan Anda.</p>
            <button type="button" className="pa-msg__btn" tabIndex={isLogin ? -1 : 0} onClick={() => onModeChange('login')}>Masuk</button>
          </div>
        </aside>
        <Pane name="login" active={isLogin}>{loginPane}</Pane>
      </div>
    </div>
  );
}
