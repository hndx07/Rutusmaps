import { useCallback, useEffect, useState } from 'react';
import { api, signOut, setOnExpire, errMsg } from './api';
import { T, GRP, L } from './meta';
import Crud from './Crud';
import Dashboard from './Dashboard';
import Analytics from './Analytics';
import Security from './Security';
import PromptTool from './PromptTool';
import { Media, Settings } from './Views';
import { Icon, TAB_ICON, NAV_GROUPS } from './icons';
import type { Can, Me } from './types';
import { LogoLoader } from '../Loader';

export default function App() {
  const [me, setMe] = useState<Me | null>(null), [tab, setTab] = useState('ringkasan'), [err, setErr] = useState(''), [drawer, setDrawer] = useState(false), [loading, setLoading] = useState(true);

  const logout = useCallback(() => { signOut(); }, []);
  useEffect(() => { setOnExpire(() => { setMe(null); setErr('Sesi Cloudflare Access tidak aktif. Muat ulang halaman untuk autentikasi ulang.'); }); }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try { setMe(await api<Me>('security/me')); setErr(''); } catch (e) { setMe(null); setErr(errMsg(e)); } finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  if (!me) return <main className="solo">{loading ? <LogoLoader mode="screen" size={120} /> : <><p className="err">{err || 'Akses admin belum terverifikasi.'}</p><button className="g" onClick={() => location.reload()}>Coba lagi / Login ulang</button><button className="g" onClick={logout}>Keluar dari Cloudflare Access</button></>}</main>;

  const can: Can = (g, l) => (me.perm?.[g] || '').includes(l);
  const allowed = (k: string) => T[k]?.adminOnly ? me.role === 'admin' && can('jm', 'r') : k === 'keamanan' ? true : k === 'ringkasan' ? can('jm', 'r') : can(GRP[k], 'r');
  const cur = allowed(tab) ? tab : Object.keys(T).find(allowed) || 'keamanan';
  const t = T[cur];
  const go = (k: string) => { setTab(k); setDrawer(false); window.scrollTo(0, 0); };
  const initials = (me.name || me.email || 'A').split(/[\s@.]+/).filter(Boolean).slice(0, 2).map(x => x[0]).join('').toUpperCase();

  const menu = (
    <>
      {NAV_GROUPS.map(([label, keys]) => {
        const items = keys.filter(k => T[k] && allowed(k));
        return items.length ? (
          <div key={label} className="ng">
            <div className="cap">{label}</div>
            {items.map(k => <button key={k} className={'ni' + (k === cur ? ' on' : '')} onClick={() => go(k)} aria-current={k === cur ? 'page' : undefined}><Icon n={TAB_ICON[k] || 'dash'} /><span>{T[k].label}</span></button>)}
          </div>
        ) : null;
      })}
    </>
  );

  return (
    <div id="app">
      <header className="top">
        <div className="tl">
          <button className="ib menu" onClick={() => setDrawer(!drawer)} aria-label="Menu">{<Icon n={drawer ? 'x' : 'menu'} s={20} />}</button>
          <div className="brand"><img className="logo" src="/logo-mark.svg" alt="" width="30" height="30" /><b>Jendela Maps</b></div>
          <span className="sub">Dashboard Administrator</span>
        </div>
        <div className="tr">
          <a className="soft" href="/" target="_blank" rel="noopener noreferrer"><span>Lihat Situs</span><Icon n="ext" s={14} /></a>
          <div className="who">
            <span className="av">{initials}</span>
            <div><b>{me.name || me.email}</b><small><Icon n="shield" s={12} />{L(me.role)}</small></div>
          </div>
          <button className="ib out" onClick={logout} title="Keluar dari akun" aria-label="Keluar"><Icon n="out" s={18} /></button>
        </div>
      </header>
      <div className="body">
        <aside className="side"><nav>{menu}</nav>
          <div className="foot"><b>Jendela Maps CMS</b><span>Tempat, dokumentasi tahunan, artikel &amp; statistik dalam satu panel.</span></div>
        </aside>
        {drawer && (
          <div className="drawer">
            <div className="shade" onClick={() => setDrawer(false)} />
            <div className="sheet"><nav>{menu}</nav><button className="g wide" onClick={logout}>Keluar Akun</button></div>
          </div>
        )}
        <main>
          <div className="wrap">
            {t.dash ? <Dashboard can={can} onNav={go} />
              : t.security ? <Security me={me} can={can} onChanged={load} onLogout={logout} />
              : t.analytics ? <Analytics />
              : t.media ? <Media can={can} />
              : t.settings ? <Settings can={can} />
              : t.prompt ? <PromptTool />
              : <Crud key={cur} tab={cur} can={can} />}
          </div>
        </main>
      </div>
    </div>
  );
}
