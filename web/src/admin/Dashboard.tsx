import { api } from './api';
import { T } from './meta';
import { useLoad, Status } from './ui';
import { Icon } from './icons';
import { Kpis, useStats } from './Analytics';
import { StorageMeter } from './Views';
import { bytes } from './util';
import type { Can, Row } from './types';

const n = (o: Record<string, number> | undefined, k: string) => o?.[k] || 0;
const NAME: Record<string, string> = { places: 'Tempat', place_history: 'Dokumentasi', articles: 'Artikel' };

export default function Dashboard({ can, onNav }: { can: Can; onNav: (k: string) => void }) {
  const ov = useLoad(() => api<Row>('overview'), []);
  const st = useStats(30), ms = useLoad(() => api<Row>('media/stats'), []);
  if (!ov.data) return <><h1>Dashboard</h1><Status err={ov.err} loading /></>;
  const o = ov.data;
  const cards: [string, string, Record<string, number>, string][] = [['Tempat', 'places', o.places, 'pin'], ['Dokumentasi tahunan', 'place_history', o.history, 'cal'], ['Artikel', 'articles', o.articles, 'doc']];
  return (<>
    <div className="ph"><div><h1>Dashboard Jendela Maps</h1><p className="dim">Ringkasan konten dan jangkauan situs. Angka statistik berasal dari kunjungan nyata (bukan contoh).</p></div>
      <div className="qa">{can('jm', 'w') && <button onClick={() => onNav('places')}><Icon n="plus" s={14} />Tambah Tempat</button>}{can('jm', 'w') && <button className="dk" onClick={() => onNav('place_history')}><Icon n="plus" s={14} />Catat Perubahan</button>}</div></div>
    <div className="kpis">{cards.map(([l, k, c, ic]) => (
      <button key={k} className="kpi" style={{ textAlign: 'left' }} onClick={() => onNav(k)}><div className="kh"><small>{l}</small><span className="chip green"><Icon n={ic} /></span></div>
        <b>{n(c, 'published') - (k === 'articles' ? o.scheduled || 0 : 0)}</b><span>terbit · {k === 'articles' && o.scheduled ? `${o.scheduled} terjadwal · ` : ''}{n(c, 'draft')} draf · {n(c, 'review')} review · {n(c, 'archived')} arsip</span></button>))}
      <div className="kpi"><div className="kh"><small>Media</small><span className="chip blue"><Icon n="image" /></span></div><b>{o.media}</b><span>berkas foto</span></div></div>
    {ms.data && <section className="box" style={{ marginBottom: 18 }}><h3><Icon n="image" />Penyimpanan media</h3><StorageMeter st={ms.data} />
      <p className="dim">{ms.data.unused.count} gambar tidak terpakai ({bytes(ms.data.unused.bytes)}) · {ms.data.heavy.count} belum dioptimalkan · {ms.data.dup.files} duplikat · <a href="#media" onClick={e => { e.preventDefault(); onNav('media'); }}>Kelola media →</a></p></section>}
    {can('jm_stats', 'r') && <><h2 style={{ margin: '18px 0 8px' }}>Statistik 30 hari terakhir</h2><Status err={st.err} loading={!st.data} />{st.data && <Kpis d={st.data} />}
      <p><a href="#analytics" onClick={e => { e.preventDefault(); onNav('analytics'); }}>Lihat statistik lengkap →</a></p></>}
    <section className="box"><h3><Icon n="alert" />Menunggu review {o.pending.length ? `(${o.pending.length})` : ''}</h3>
      {o.pending.length ? o.pending.map((p: Row) => <div className="row" key={p.id}><div><b>{p.title}</b><small>{NAME[p.kind] || p.kind} · diperbarui {String(p.updated_at).slice(0, 10)}</small></div>
        <div><button className="g" onClick={() => onNav(p.kind)}>Buka {T[p.kind]?.label}</button></div></div>) : <p className="dim">Tidak ada konten yang menunggu review.</p>}</section>
  </>);
}
