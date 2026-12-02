import { useState } from 'react';
import { api } from './api';
import { useLoad, Status } from './ui';
import type { Row } from './types';

export type Stats = {
  range: number; from: string; to: string;
  current: Sum; previous: Sum; series: { date: string; visitors: number; sessions: number; page_views: number }[];
  devices: Row[]; sources: Row[]; countries: Row[]; top_pages: Row[]; top_places: Row[]; top_articles: Row[];
};
type Sum = { visitors: number; sessions: number; page_views: number; avg_duration_s: number; bounce_rate: number };
const nf = (n: number) => n.toLocaleString('id-ID');
const dur = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`);
// Persentase perubahan dibanding periode sebelumnya; null bila periode sebelumnya kosong (tidak ada dasar perbandingan).
const pct = (c: number, p: number) => (p > 0 ? Math.round(((c - p) / p) * 1000) / 10 : null);
const Delta = ({ c, p, invert }: { c: number; p: number; invert?: boolean }) => {
  const d = pct(c, p); if (d === null) return <span className="dim">tanpa pembanding</span>;
  const good = invert ? d <= 0 : d >= 0;
  return <span className={good ? 'up' : 'dnw'}>{d >= 0 ? '↑' : '↓'} {Math.abs(d)}% vs periode lalu</span>;
};
const COL: Record<string, string> = { desktop: '#0b5d33', mobile: '#0e9f5a', tablet: '#9be0b9', direct: '#0b5d33', search: '#0e9f5a', referral: '#9be0b9', social: '#f59e0b' };
const LBL: Record<string, string> = { desktop: 'Desktop', mobile: 'Mobile', tablet: 'Tablet', direct: 'Langsung', search: 'Pencarian', referral: 'Rujukan', social: 'Sosial media' };

function Line({ s }: { s: Stats['series'] }) {
  const W = 600, H = 180, mx = Math.max(1, ...s.map(x => Math.max(x.visitors, x.page_views))), x = (i: number) => (s.length > 1 ? (i / (s.length - 1)) * W : W / 2), y = (v: number) => H - 10 - (v / mx) * (H - 24);
  const pl = (k: 'visitors' | 'page_views', c: string) => <polyline stroke={c} points={s.map((r, i) => `${x(i).toFixed(1)},${y(r[k]).toFixed(1)}`).join(' ')} />;
  return (<>
    <svg className="lc" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Grafik tren pengunjung dan page view per hari">
      {[0, .5, 1].map(t => <line key={t} x1="0" x2={W} y1={y(mx * t)} y2={y(mx * t)} stroke="#e5e0da" strokeDasharray="3 4" />)}
      {pl('page_views', '#9be0b9')}{pl('visitors', '#0b5d33')}
    </svg>
    <div className="lg"><span><i style={{ background: '#0b5d33' }} />Pengunjung</span><span><i style={{ background: '#9be0b9' }} />Page view</span><span>{s[0]?.date} – {s[s.length - 1]?.date} · puncak {nf(mx)}</span></div></>);
}
function Donut({ rows, title }: { rows: Row[]; title: string }) {
  const tot = rows.reduce((a, r) => a + r.n, 0); let acc = 0;
  const grad = rows.map(r => { const a = (acc / tot) * 100; acc += r.n; return `${COL[r.k] || '#cbd5d0'} ${a}% ${(acc / tot) * 100}%`; }).join(',');
  return (<section className="box"><h3>{title}</h3>{tot ? <div className="dn"><div className="ring" style={{ background: `conic-gradient(${grad})` }} role="img" aria-label={title} />
    <div>{rows.map(r => <div key={r.k}><i style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 3, marginRight: 6, background: COL[r.k] || '#cbd5d0' }} />{LBL[r.k] || r.k} <b>{Math.round((100 * r.n) / tot)}%</b> <small className="dim">({nf(r.n)})</small></div>)}</div></div> : <p className="dim">Belum ada data.</p>}</section>);
}

export function useStats(range: number) { return useLoad(() => api<Stats>(`analytics?range=${range}`), [range]); }

export function Kpis({ d }: { d: Stats }) {
  const c = d.current, p = d.previous;
  const k: [string, string, JSX.Element][] = [
    ['Total pengunjung', nf(c.visitors), <Delta c={c.visitors} p={p.visitors} />], ['Total page view', nf(c.page_views), <Delta c={c.page_views} p={p.page_views} />],
    ['Sesi', nf(c.sessions), <Delta c={c.sessions} p={p.sessions} />], ['Rata-rata durasi', c.sessions ? dur(c.avg_duration_s) : '–', <Delta c={c.avg_duration_s} p={p.avg_duration_s} />],
    ['Bounce rate', c.sessions ? `${c.bounce_rate}%` : '–', <Delta c={c.bounce_rate} p={p.bounce_rate} invert />]];
  return <div className="kpis">{k.map(([l, v, dl]) => <div className="kpi" key={l}><div className="kh"><small>{l}</small></div><b>{v}</b>{dl}</div>)}</div>;
}

export default function Analytics() {
  const [range, setRange] = useState(30);
  const { data: d, err } = useStats(range);
  return (<>
    <h1>Statistik Pengunjung</h1>
    <div className="rng" role="group" aria-label="Rentang tanggal">{[7, 30, 90].map(n => <button key={n} className={n === range ? 'on' : ''} onClick={() => setRange(n)}>{n} hari</button>)}</div>
    <Status err={err} loading={!d} />
    {d && <>
      <Kpis d={d} />
      <section className="box"><h3>Tren harian</h3><Line s={d.series} /></section>
      <div className="cols">
        <Donut title="Perangkat (page view)" rows={d.devices} />
        <Donut title="Sumber trafik (sesi)" rows={d.sources} />
      </div>
      <section className="box"><h3>10 halaman teratas</h3>{d.top_pages.length ? <table className="tb"><thead><tr><th>Halaman</th><th>Page view</th><th>Pengunjung</th><th>Periode lalu</th></tr></thead><tbody>
        {d.top_pages.map(r => <tr key={r.path}><td>{r.path}</td><td>{nf(r.views)}</td><td>{nf(r.visitors)}</td><td>{r.prev_views ? <Delta c={r.views} p={r.prev_views} /> : <span className="dim">baru</span>}</td></tr>)}</tbody></table> : <p className="dim">Belum ada data.</p>}</section>
      <div className="cols">
        <section className="box"><h3>Tempat terpopuler</h3>{d.top_places.length ? d.top_places.map(r => <div className="row" key={r.path}><div><a href={r.path} target="_blank" rel="noopener noreferrer">{r.title}</a></div><small>{nf(r.views)} view</small></div>) : <p className="dim">Belum ada data.</p>}</section>
        <section className="box"><h3>Artikel terpopuler</h3>{d.top_articles.length ? d.top_articles.map(r => <div className="row" key={r.path}><div><a href={r.path} target="_blank" rel="noopener noreferrer">{r.title}</a></div><small>{nf(r.views)} view</small></div>) : <p className="dim">Belum ada data.</p>}</section>
      </div>
      <section className="box"><h3>Wilayah pengunjung (negara, agregat)</h3>{d.countries.length ? d.countries.map(r => <div className="hb" key={r.k}><span>{r.k}</span><i style={{ width: `${Math.max(4, (100 * r.n) / d.countries[0].n)}%` }} /><b>{nf(r.n)}</b></div>) : <p className="dim">Belum ada data.</p>}</section>
      <section className="box"><h3>Definisi &amp; keterbatasan</h3><ul className="dim">
        <li><b>Pengunjung</b>: ID acak first-party yang unik per hari; pada rentang beberapa hari dijumlahkan per hari (orang yang kembali dihitung lagi). Estimasi, bukan jumlah orang.</li>
        <li><b>Sesi</b>: rangkaian kunjungan dengan jeda &lt; 30 menit. <b>Bounce</b>: sesi dengan 1 page view. <b>Durasi</b>: waktu tab terlihat yang dilaporkan browser saat halaman ditinggalkan; bisa kurang dari sebenarnya.</li>
        <li>Tidak menyimpan IP mentah atau fingerprint; bot disaring lewat User-Agent; pengunjung dengan Do Not Track / Global Privacy Control tidak dihitung. Angka bounce tidak setara dengan penyedia analytics lain.</li>
        <li>Data hanya dari kunjungan nyata ke halaman publik sejak pengumpul aktif; tidak ada angka contoh. Agregat disimpan sesuai retensi (bawaan 400 hari).</li></ul></section>
    </>}
  </>);
}
