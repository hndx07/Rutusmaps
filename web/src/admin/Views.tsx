import { useState, type FormEvent } from 'react';
import { api, upload, errMsg, type Page } from './api';
import { L, STAGES, rp } from './meta';
import { Pager, useLoad, Status } from './ui';
import { bytes } from './util';
import type { Can, Row } from './types';

export function Pipeline({ can }: { can: Can }) {
  const { data, err, reload } = useLoad(() => Promise.all([api<Row[]>('deals'), api<Row[]>('organizations'), api<Row[]>('invoices')]), []);
  const [e2, setE2] = useState('');
  if (!data) return <><h1>Pipeline</h1><Status err={err} loading /></>;
  const [ds, orgs, invs] = data;
  const piutang = invs.filter(i => ['terkirim', 'dibayar_sebagian'].includes(i.status)).reduce((a, i) => a + ((i.items || []) as Row[]).reduce((b, x) => b + x.qty * x.price, 0) - Number(i.paid_amount || 0), 0);
  const on: Record<string, string> = Object.fromEntries(orgs.map(o => [o.id, o.name]));
  const sum = (f: (d: Row) => boolean) => ds.filter(f).reduce((a, d) => a + Number(d.value || 0), 0);
  const move = async (id: string, stage: string) => { setE2(''); try { await api('deals/' + id, { method: 'PATCH', json: { stage } }); } catch (x) { setE2(errMsg(x)); } reload(); };
  return (
    <>
      <h1>Pipeline</h1>
      <p style={{ color: 'var(--dim)' }}>Nilai pipeline aktif: <b style={{ color: 'var(--txt)' }}>{rp(sum(d => !['menang', 'kalah'].includes(d.stage)))}</b> · Menang: <b style={{ color: '#047857' }}>{rp(sum(d => d.stage === 'menang'))}</b> · Piutang invoice: <b style={{ color: '#b45309' }}>{rp(piutang)}</b></p>
      <p style={{ color: 'var(--dim)' }}>Tambah peluang di tab <b>Peluang</b>, atau ubah prospek menjadi peluang di tab <b>Prospek</b>. Pindahkan tahap lewat menu di tiap kartu.</p>
      <p className="err">{e2}</p>
      <div className="kan">{STAGES.map(st => { const c = ds.filter(d => d.stage === st); return (
        <section key={st}><h3>{L(st)} <small>{c.length}</small></h3>
          {c.map(d => (
            <div className="k" key={d.id}><b>{d.title}</b><small>{on[d.organization_id] || ''} {d.value ? rp(d.value) : ''}</small>
              <select value={st} disabled={!can('crm', 'w')} onChange={e => move(d.id, e.target.value)}>{STAGES.map(x => <option key={x} value={x}>{L(x)}</option>)}</select></div>))}
        </section>); })}</div>
    </>
  );
}

export function StorageMeter({ st }: { st: Row }) {
  const pct = Math.min(100, (st.bytes / st.quota) * 100);
  return (<div className="meter-wrap"><div className="meter" role="img" aria-label={`Penyimpanan terpakai ${pct.toFixed(1)}%`}><i style={{ width: Math.max(pct, st.bytes ? 1 : 0) + '%', background: pct > 80 ? 'var(--rose)' : undefined }} /></div>
    <p className="dim"><b>{bytes(st.bytes)}</b> dari {bytes(st.quota)} kuota gratis R2 ({pct.toFixed(1)}%) · {st.count} berkas</p></div>);
}

const TABS: [string, string][] = [['all', 'Semua'], ['unused', 'Tidak terpakai'], ['dup', 'Duplikat']];
export function Media({ can }: { can: Can }) {
  const [page, setPage] = useState(1), [tab, setTab] = useState('all'), [msg, setMsg] = useState(''), [info, setInfo] = useState(''), [busy, setBusy] = useState('');
  const { data, err, reload } = useLoad(() => api<Page<Row>>(`media?page=${page}&filter=${tab}`), [page, tab]);
  const stats = useLoad(() => api<Row>('media/stats'), []);
  const refresh = () => { reload(); stats.reload(); };
  const st = stats.data;
  const add = async (files: File[]) => {
    setMsg(''); setInfo(''); setBusy('up'); const notes: string[] = []; let dup = 0;
    try {
      for (const f of files) {
        const r = await upload(f);
        if (r.duplicate) dup++; else if (r.final_size < r.original_size * 0.9) notes.push(`${bytes(r.original_size)} → ${bytes(r.final_size)}`);
      }
      setPage(1); setTab('all');
      setInfo([files.length - dup ? `${files.length - dup} gambar diunggah${notes.length ? ' (dikecilkan: ' + notes.slice(0, 3).join(', ') + (notes.length > 3 ? ', …' : '') + ')' : ''}.` : '', dup ? `${dup} gambar sudah ada (duplikat), memakai berkas yang lama.` : ''].filter(Boolean).join(' '));
    } catch (x) { setMsg(errMsg(x)); } finally { setBusy(''); refresh(); }
  };
  const del = async (id: string) => {
    if (!confirm('Hapus gambar ini dari penyimpanan?')) return; setMsg(''); setInfo('');
    try { await api('media/' + id, { method: 'DELETE' }); }
    catch (x) {
      const m = errMsg(x);
      if (/^Masih dipakai di/.test(m)) { if (confirm(`${m}\n\nJika dihapus, gambar di tempat itu akan rusak. Tetap hapus?`)) { try { await api(`media/${id}?force=1`, { method: 'DELETE' }); } catch (y) { setMsg(errMsg(y)); } } }
      else setMsg(errMsg(x));
    }
    refresh();
  };
  const purge = async () => {
    if (!st || !confirm(`Hapus ${st.unused.eligible} gambar yang tidak dipakai di mana pun (${bytes(st.unused.eligible_bytes)})? Gambar yang diunggah kurang dari 24 jam lalu dilewati. Tindakan ini tidak bisa dibatalkan.`)) return;
    setMsg(''); setInfo(''); setBusy('purge'); let n = 0, freed = 0;
    try { for (let i = 0; i < 50; i++) { const r = await api<Row>('media/purge', { method: 'POST', json: {} }); n += r.deleted; freed += r.freed; if (!r.deleted || !r.remaining) break; } setInfo(`${n} gambar dihapus, ruang kembali ${bytes(freed)}.`); }
    catch (x) { setMsg(errMsg(x)); } finally { setBusy(''); refresh(); }
  };
  const optimize = async () => {
    if (!confirm('Kecilkan gambar lama (maks 1.920 px) dan hitung hash untuk deteksi duplikat? Kunci dan tautan gambar tidak berubah. Proses berjalan bertahap; biarkan halaman ini terbuka.')) return;
    setMsg(''); setInfo(''); setBusy('opt'); let n = 0, saved = 0, failed = 0;
    try {
      for (let i = 0; i < 400; i++) {
        const r = await api<Row>('media/optimize', { method: 'POST', json: {} }); n += r.processed; saved += r.saved; failed += r.failed;
        setInfo(`Memproses… ${n} berkas, hemat ${bytes(saved)}, sisa ${r.remaining}.`);
        if (!r.remaining || !r.processed) break;
      }
      setInfo(`Selesai: ${n} berkas diproses, hemat ${bytes(saved)}${failed ? `, ${failed} gagal/hilang` : ''}.`);
    } catch (x) { setMsg(errMsg(x)); } finally { setBusy(''); refresh(); }
  };
  const admin = can('jm', 'd');
  return (
    <>
      <h1>Media</h1>
      {st && <section className="box" style={{ marginBottom: 16 }}>
        <StorageMeter st={st} />
        <p className="dim">
          {st.unused.count} tidak terpakai ({bytes(st.unused.bytes)}) · {st.dup.files} duplikat ({bytes(st.dup.bytes)}) · {st.heavy.count} belum dioptimalkan ({bytes(st.heavy.bytes)})
          {!st.can_optimize && ' · binding IMAGES belum aktif, pengecilan di server nonaktif'}
        </p>
        {admin && <div className="qa" style={{ justifyContent: 'flex-start' }}>
          <button className="g" disabled={!!busy || !st.pending} onClick={optimize}>{busy === 'opt' ? 'Memproses…' : `Optimalkan & hitung hash${st.pending ? ` (${st.pending})` : ''}`}</button>
          <button className="d" disabled={!!busy || !st.unused.eligible} onClick={purge}>{busy === 'purge' ? 'Menghapus…' : `Hapus yang tidak terpakai (${st.unused.eligible})`}</button>
        </div>}
      </section>}
      {can('jm', 'w') && <form onSubmit={e => e.preventDefault()}><label>Unggah gambar (otomatis dikecilkan ke WebP, maks 1.920 px; foto yang sama tidak disimpan dua kali)<input type="file" multiple disabled={!!busy} accept="image/png,image/jpeg,image/webp,image/gif" onChange={e => { const f = [...(e.target.files || [])]; e.target.value = ''; if (f.length) add(f); }} /></label><p className="err">{msg}</p><p className="ok">{info}</p></form>}
      {!can('jm', 'w') && <><p className="err">{msg}</p><p className="ok">{info}</p></>}
      <div className="tabs2" role="tablist">{TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => { setTab(k); setPage(1); }}>{l}{st && k === 'unused' ? ` (${st.unused.count})` : st && k === 'dup' ? ` (${st.dup.files})` : ''}</button>)}</div>
      <Status err={err} loading={!data} />
      {data && <div className="grid">{data.rows.map(r => (
        <div key={r.id}><img src={String(r.object_key).startsWith('demo/') ? `/${r.object_key}` : `/media/${r.object_key}?w=320`} alt="" loading="lazy" /><p>{r.object_key}</p>
          <p className="mm">{bytes(r.size)}{r.width ? ` · ${r.width}×${r.height}` : ''}</p>
          <p className="tg">{r.used ? <span className="t ok2" title={(r.uses || []).join('\n')}>Dipakai ×{r.used}</span> : <span className="t warn2">{r.fresh ? 'Baru (belum dipakai)' : 'Tidak terpakai'}</span>}{r.dup && <span className="t warn2">Duplikat</span>}</p>
          {can('jm', 'd') && <button className="d" disabled={!!busy} onClick={() => del(r.id)}>Hapus</button>}</div>))}</div>}
      {data && !data.rows.length && <p>{tab === 'unused' ? 'Tidak ada gambar yang tidak terpakai.' : tab === 'dup' ? 'Tidak ada duplikat terdeteksi (jalankan “Optimalkan & hitung hash” untuk memeriksa berkas lama).' : 'Belum ada gambar.'}</p>}
      {data && <Pager page={data.page} total={data.total} per={data.per} onPage={setPage} />}
    </>
  );
}

const SET: Record<string, [string, string?][]> = {
  site: [['hero_title'], ['hero_subtitle', 'textarea'], ['hero_intro', 'textarea'], ['tagline'], ['description', 'textarea'], ['tile_1_title'], ['tile_1_desc'], ['tile_2_title'], ['tile_2_desc'], ['tile_3_title'], ['tile_3_desc'], ['tile_4_title'], ['tile_4_desc'], ['categories_title'], ['map_title'], ['featured_title'], ['history_title'], ['articles_title'], ['contact_email'], ['footer_note']],
  social: [['youtube'], ['tiktok'], ['instagram'], ['facebook']],
  ads: [['adsense_client'], ['adsense_slot_tengah'], ['adsense_slot_akhir']] };
const SET_TITLE: Record<string, string> = { site: 'Beranda, SEO bawaan & kontak', social: 'Media sosial (ikon tampil otomatis di footer)', ads: 'Iklan Google AdSense' };
const SET_HELP: Record<string, string> = { social: 'Isi URL lengkap (https) atau cukup @nama. Kolom yang diisi otomatis menampilkan ikonnya di footer situs; kosongkan untuk menyembunyikan. Hanya domain resmi YouTube, TikTok, Instagram, dan Facebook yang diterima.', ads: 'Kosongkan ID penayang untuk mematikan iklan. Iklan hanya tampil di isi artikel (≥ 300 kata), berlabel “Iklan”, dan baru dimuat setelah pengunjung setuju. ads.txt dibuat otomatis dari ID penayang. Isi ID slot dari AdSense → Iklan → Per unit iklan (satu slot boleh dipakai untuk keduanya).' };

function SettingsForm({ k, init, writable }: { k: string; init: Record<string, string>; writable: boolean }) {
  const [msg, setMsg] = useState<{ ok: boolean; t: string }>({ ok: false, t: '' });
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const o: Record<string, string> = {};
    new FormData(e.currentTarget).forEach((x, n) => { o[n] = String(x); });
    try { await api('site/' + k, { method: 'PUT', json: o }); setMsg({ ok: true, t: 'Tersimpan. Perubahan tampil di situs dalam ±1 menit.' }); }
    catch (x) { setMsg({ ok: false, t: errMsg(x) }); }
  };
  return (
    <form onSubmit={submit}><b>{SET_TITLE[k]}</b>{SET_HELP[k] && <p style={{ color: 'var(--dim)', margin: '4px 0 8px' }}>{SET_HELP[k]}</p>}
      <fieldset className="plain" disabled={!writable}>
        {SET[k].map(([n, ty]) => <label key={n}>{L(n)}{ty === 'textarea' ? <textarea name={n} rows={3} defaultValue={init[n] ?? ''} /> : <input name={n} defaultValue={init[n] ?? ''} />}</label>)}
      </fieldset>
      {writable && <div><button>Simpan</button></div>}
      <p className={msg.ok ? 'ok' : 'err'}>{msg.t}</p>
    </form>
  );
}

export function Settings({ can }: { can: Can }) {
  const { data, err } = useLoad(() => api<Row[]>('site'), []);
  if (!data) return <><h1>Pengaturan</h1><Status err={err} loading /></>;
  const v: Record<string, Record<string, string>> = Object.fromEntries(data.map(r => [r.key, r.value]));
  return (
    <>
      <h1>Pengaturan</h1>
      <p style={{ color: 'var(--dim)' }}>Landing dummy dapat diedit dari bagian ini. Data tempat dan artikel contoh dapat diubah melalui tab <b>Tempat</b> dan <b>Artikel &amp; Editorial</b>; gambar dapat diganti dari formulir masing-masing atau tab <b>Media</b>. Awali penggantian data contoh sebelum situs dipublikasikan ke pengguna.</p>
      {Object.keys(SET).map(k => <SettingsForm key={k} k={k} init={v[k] || {}} writable={can('jm_site', 'w')} />)}
    </>
  );
}
