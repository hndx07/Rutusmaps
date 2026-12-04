import { useCallback, useEffect, useState } from 'react';
import { hasToken, setToken, setOnExpire, get, post } from './api';
import { AuthScreen, Forgot, Resend, Verify, Reset } from './Auth';
import { Dashboard, Plans, Orders, Invoices } from './Account';

// Portal pelanggan di /portal/*. Terpisah dari panel admin (/admin/): token, endpoint, dan tabel berbeda.
const PUBLIC = ['/portal/login', '/portal/register', '/portal/lupa', '/portal/kirim-ulang', '/portal/verify', '/portal/reset'];
const NAV: [string, string][] = [['/portal', 'Ringkasan'], ['/portal/paket', 'Paket'], ['/portal/pesanan', 'Pesanan'], ['/portal/tagihan', 'Tagihan']];
const norm = (p: string) => p.replace(/\/+$/, '') || '/portal';

export default function Portal() {
  const [path, setPath] = useState(() => norm(location.pathname)), [authed, setAuthed] = useState(hasToken()), [name, setName] = useState('');
  useEffect(() => { document.title = 'Portal Pelanggan | RUtusdev'; const m = document.createElement('meta'); m.name = 'robots'; m.content = 'noindex, nofollow'; document.head.appendChild(m); return () => { m.remove(); }; }, []);
  const go = useCallback((p: string) => { history.pushState(null, '', p); setPath(norm(p)); window.scrollTo(0, 0); }, []);
  useEffect(() => { const f = () => setPath(norm(location.pathname)); addEventListener('popstate', f); return () => removeEventListener('popstate', f); }, []);
  useEffect(() => { setOnExpire(() => { setAuthed(false); setName(''); history.replaceState(null, '', '/portal/login'); setPath('/portal/login'); }); }, []);
  useEffect(() => { if (authed) get<{ name: string }>('me').then(m => setName(m.name)).catch(() => {}); }, [authed]);

  const logout = async () => { try { await post('logout', {}); } catch { /* sesi sudah berakhir */ } setToken(''); setAuthed(false); setName(''); go('/portal/login'); };
  // Setelah masuk, kembali ke halaman yang tadinya dituju (mis. /portal/paket dari katalog).
  const onAuthed = () => { setAuthed(true); go(PUBLIC.includes(path) ? '/portal' : path); };
  const isPublic = PUBLIC.includes(path);

  let body;
  if (path === '/portal/verify') body = <Verify go={go} />;
  else if (path === '/portal/reset') body = <Reset go={go} />;
  else if (!authed || isPublic) {
    body = path === '/portal/lupa' ? <Forgot go={go} /> : path === '/portal/kirim-ulang' ? <Resend go={go} /> : <AuthScreen mode={path === '/portal/register' ? 'register' : 'login'} go={go} onAuthed={onAuthed} />;
  } else body = path === '/portal/paket' ? <Plans go={go} /> : path === '/portal/pesanan' ? <Orders go={go} /> : path === '/portal/tagihan' ? <Invoices name={name || 'pelanggan'} /> : <Dashboard name={name || 'pelanggan'} go={go} />;

  return (
    <div className="pt">
      <header className="pt-top">
        <a href="/" className="pt-logo"><img src="/logo-mark.svg" alt="" width="32" height="22" />RUtusdev</a>
        {authed && !isPublic && <nav aria-label="Portal">{NAV.map(([p, l]) => <a key={p} href={p} className={path === p ? 'on' : ''} aria-current={path === p ? 'page' : undefined} onClick={e => { e.preventDefault(); go(p); }}>{l}</a>)}</nav>}
        {authed && !isPublic && <button className="pt-out" onClick={logout}>Keluar</button>}
      </header>
      <main className="pt-main">{body}</main>
    </div>
  );
}
