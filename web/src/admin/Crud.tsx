import { useEffect, useRef, useState, type FormEvent, type ChangeEvent } from 'react';
import { api, upload, downloadPdf, errMsg, type Page } from './api';
import { T, GRP, L, type Field, type Tab } from './meta';
import { Pager, useLoad, Status } from './ui';
import type { Can, Row } from './types';
import { MD_IMPORT, parseMd } from './mdImport';
import { parseEmbed } from '../../../shared/embed';
import { PREVIEWABLE, buildPreview, openPreview } from './preview';

const parseItems = (txt: string) => txt.split('\n').map(l => l.split('|').map(x => x.trim())).filter(a => a[0]).map(a => ({
  desc: a[0], qty: Number((a[1] || '1').replace(',', '.').replace(/[^\d.]/g, '')) || 1, price: Number((a[2] || '0').replace(/[^\d]/g, '')) || 0 }));
const parseGallery = (txt: string) => txt.split('\n').map(l => l.split('|').map(x => x.trim())).filter(a => a[0]).map(a => ({ object_key: a[0], alt_text: a[1] || '', comparison_group: a[2] || '', caption: a[3] || '', credit: a[4] || '' }));

const pad2 = (n: number) => String(n).padStart(2, '0');
// ISO UTC (server) <-> nilai input datetime-local (zona waktu perangkat admin)
const toLocal = (s: unknown) => { const d = new Date(String(s || '')); return s && !Number.isNaN(+d) ? `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}` : ''; };
const toIso = (s: unknown) => { const d = new Date(String(s || '')); return s && !Number.isNaN(+d) ? d.toISOString() : null; };
const future = (s: unknown) => !!s && Date.parse(String(s)) > Date.now();

function sub(t: Tab, r: Row): string {
  const base = (t.sub || []).map(k => k === 'status' && r.status === 'published' && future(r.published_at) ? 'Terjadwal · tayang ' + toLocal(r.published_at).replace('T', ' ') : L(r[k])).filter(Boolean).join(' · ');
  return base || (r.status ? L(r.status) : r.is_published === false ? 'Draf' : '') + (r.published_at ? ' · terbit ' + String(r.published_at).slice(0, 10) : '');
}

// Daftar + formulir untuk satu tabel. Daftar dipaginasi di server (20 baris per halaman).
export default function Crud({ tab, can }: { tab: string; can: Can }) {
  const t = T[tab], cw = can(GRP[tab], 'w');
  const [page, setPage] = useState(1), [editing, setEditing] = useState<Row | null>(null);
  const list = useLoad<Page<Row>>(() => api<Page<Row>>(`${tab}?page=${page}`), [tab, page]);
  const refs = useLoad<Record<string, Row[]>>(async () => {
    const out: Record<string, Row[]> = {};
    for (const [, ty, src] of t.f || []) if ((ty === 'ref' || ty === 'multi') && src && !out[src]) out[src] = await api<Row[]>(src);
    return out;
  }, [tab]);
  const d = list.data;
  // Halaman terakhir bisa kosong setelah hapus data: mundur otomatis ke halaman yang masih ada.
  useEffect(() => { if (d && !d.rows.length && page > 1 && d.total > 0) setPage(Math.max(1, Math.ceil(d.total / d.per))); }, [d, page]);

  const done = () => { setEditing(null); list.reload(); };
  return (
    <>
      <h1>{t.label}</h1>
      {!t.ro && cw && !editing && <button onClick={() => setEditing({})}>+ Tambah</button>}
      {editing && refs.data && <Form key={editing.id || 'new'} tab={tab} t={t} r={editing} refs={refs.data} can={can} onSaved={done} onClose={() => setEditing(null)} />}
      <Status err={list.err || refs.err} loading={!d || !refs.data} />
      {d && (d.rows.length ? d.rows.map(r => (
        <div className="row" key={r.id}>
          <div><b>{r[t.title || 'id']}</b><small>{sub(t, r)}</small></div>
          <div><button className="g" onClick={() => { setEditing(r); window.scrollTo(0, 0); }}>{cw ? 'Edit' : 'Lihat'}</button></div>
        </div>)) : <p>Belum ada data.</p>)}
      {d && <Pager page={d.page} total={d.total} per={d.per} onPage={setPage} />}
    </>
  );
}

// Editor Markdown dengan toolbar: sisipkan format di posisi kursor / bungkus teks terpilih. Gambar diunggah lalu disisipkan sebagai ![alt](uploads/… "keterangan").
function MdEditor({ label, value, onChange, onImage, disabled }: { label: string; value: string; onChange: (v: string) => void; onImage: (f: File) => Promise<string>; disabled: boolean }) {
  const ref = useRef<HTMLTextAreaElement>(null), file = useRef<HTMLInputElement>(null);
  const apply = (next: string, a: number, b: number) => { onChange(next); requestAnimationFrame(() => { const t = ref.current; if (t) { t.focus(); t.setSelectionRange(a, b); } }); };
  const sel = () => { const t = ref.current!; return [t.selectionStart, t.selectionEnd] as const; };
  const wrap = (pre: string, post: string, ph: string) => { const [s, e] = sel(), txt = value.slice(s, e) || ph; apply(value.slice(0, s) + pre + txt + post + value.slice(e), s + pre.length, s + pre.length + txt.length); };
  const lines = (fn: (l: string, i: number) => string) => {
    const [a, b] = sel(), s = value.lastIndexOf('\n', a - 1) + 1; let e = value.indexOf('\n', b); if (e < 0) e = value.length;
    const seg = value.slice(s, e).split('\n').map(fn).join('\n'); apply(value.slice(0, s) + seg + value.slice(e), s, s + seg.length);
  };
  const block = (text: string) => {
    const [s, e] = sel(), before = value.slice(0, s), pre = !before ? '' : before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';
    apply(before + pre + text + '\n\n' + value.slice(e), s + pre.length, s + pre.length + text.length);
  };
  const words = (value.match(/[\p{L}\p{N}]+/gu) || []).length;
  const B = (t: string, title: string, fn: () => void) => <button type="button" className="g" title={title} aria-label={title} disabled={disabled} onClick={fn}>{t}</button>;
  return (
    <div key={label} className="mdw">
      <span style={{ color: 'var(--dim)', fontSize: '12.5px', fontWeight: 500 }}>{label}</span>
      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', margin: '5px 0' }}>
        {B('H2', 'Judul bagian', () => lines(l => '# ' + l.replace(/^#+\s*/, '')))}
        {B('H3', 'Sub-judul', () => lines(l => '## ' + l.replace(/^#+\s*/, '')))}
        {B('B', 'Tebal', () => wrap('**', '**', 'teks tebal'))}
        {B('I', 'Miring', () => wrap('*', '*', 'teks miring'))}
        {B('🔗', 'Tautan', () => wrap('[', '](https://)', 'teks tautan'))}
        {B('• Daftar', 'Daftar poin', () => lines(l => '- ' + l.replace(/^[-*]\s+/, '')))}
        {B('1. Daftar', 'Daftar bernomor', () => lines((l, i) => `${i + 1}. ` + l.replace(/^\d+[.)]\s+/, '')))}
        {B('❝ Kutipan', 'Kutipan', () => lines(l => '> ' + l.replace(/^>\s?/, '')))}
        {B('Tabel', 'Sisipkan tabel', () => block('| Kolom 1 | Kolom 2 |\n|---|---|\n| isi | isi |'))}
        {B('―', 'Garis pemisah', () => block('---'))}
        {B('🖼 Gambar', 'Unggah dan sisipkan gambar', () => file.current?.click())}
        {B('🎬 Video', 'Sisipkan video YouTube, TikTok, atau Instagram', () => {
          const raw = window.prompt('Tempel tautan video (YouTube, TikTok, atau Instagram):'); if (!raw) return;
          const e = parseEmbed(raw);
          if (!e) { window.alert('Tautan tidak dikenali atau tidak aman.\n\nDiterima (wajib https): YouTube (watch, youtu.be, shorts), TikTok bentuk panjang tiktok.com/@akun/video/ID (tautan pendek vm.tiktok.com tidak didukung), Instagram (/p/, /reel/, /tv/).'); return; }
          block(`@[video](${e.watch} "Keterangan (opsional)")`);
        })}
        <input ref={file} type="file" accept="image/*" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onImage(f).then(key => block(`![Deskripsi gambar](${key} "Keterangan (opsional)")`)).catch(() => {}); }} />
      </div>
      <textarea ref={ref} rows={16} value={value} disabled={disabled} onChange={e => onChange(e.target.value)} style={{ fontFamily: 'ui-monospace,Menlo,Consolas,monospace', fontSize: 13.5, lineHeight: 1.55 }} />
      <small style={{ color: 'var(--dim)' }}>{words.toLocaleString('id-ID')} kata · ±{Math.max(1, Math.round(words / 200))} menit baca{words > 0 && words < 300 ? ' · di bawah 300 kata artikel tidak menampilkan iklan' : ''}. Ganti teks alternatif gambar agar ramah pembaca layar.</small>
    </div>
  );
}

function Form({ tab, t, r, refs, can, onSaved, onClose }: { tab: string; t: Tab; r: Row; refs: Record<string, Row[]>; can: Can; onSaved: () => void; onClose: () => void }) {
  const fields = t.f || [], g = GRP[tab];
  const ro = !!t.ro || !can(g, 'w');
  const [v, setV] = useState<Record<string, any>>(() => {
    const o: Record<string, any> = {};
    for (const [k, ty, opt] of fields) {
      o[k] = ty === 'check' ? !!r[k]
        : ty === 'datetime' ? toLocal(r[k])
        : ty === 'multi' ? (Array.isArray(r[k]) ? r[k] : [])
        : ty === 'gallery' ? (r.gallery || []).map((x: Row) => [x.object_key, x.alt_text || '', x.comparison_group || '', x.caption || '', x.credit || ''].join(' | ').replace(/(\s\|\s)+$/, '')).join('\n')
        : ty === 'items' ? (r.items || []).map((x: Row) => `${x.desc} | ${x.qty} | ${x.price}`).join('\n')
        : ty === 'select' ? r[k] || (opt as string[])[0]
        : Array.isArray(r[k]) ? r[k].join(', ') : r[k] ?? '';
    }
    return o;
  });
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const set = (k: string, x: unknown) => setV(p => ({ ...p, [k]: x }));
  const [imp, setImp] = useState(''), [impMsg, setImpMsg] = useState<{ ok: boolean; t: string } | null>(null), [rep, setRep] = useState('');
  const runImport = () => {
    const r = parseMd(tab, imp, refs), n = Object.keys(r.fill).length;
    if (!n) { setImpMsg({ ok: false, t: 'Tidak ada penanda @@ yang cocok. Pastikan teks memakai format "@@ Nama Kolom" dari Pembuat Prompt.' + (r.unknown.length ? ' Label tidak dikenal: ' + r.unknown.join(', ') + '.' : '') }); return; }
    setV(p => ({ ...p, ...r.fill }));
    const parts = [`${n} kolom terisi (${Object.values(r.labels).join(', ')}). Periksa lalu klik Simpan.`];
    if (r.review.length) parts.push('Perlu verifikasi sebelum terbit: ' + r.review.join(', ') + '.');
    if (r.over.length) parts.push('Melebihi batas dan akan dipotong server: ' + r.over.join(', ') + '.');
    if (r.unknown.length) parts.push('Diabaikan (tidak ada kolomnya): ' + r.unknown.join(', ') + '.');
    setImpMsg({ ok: !r.over.length, t: parts.join(' ') }); setRep(r.report); setImp('');
  };
  const guard = async (fn: () => Promise<void>) => { setErr(''); setBusy(true); try { await fn(); } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); } };

  const submit = (e: FormEvent) => { e.preventDefault(); guard(async () => {
    const o: Record<string, unknown> = {};
    for (const [k, ty] of fields) o[k] = ty === 'gallery' ? parseGallery(v[k]) : ty === 'items' ? parseItems(v[k]) : ty === 'check' ? !!v[k] : ty === 'datetime' ? toIso(v[k]) : ty === 'number' ? (v[k] === '' || v[k] == null ? null : Number(v[k])) : v[k];
    await api(r.id ? `${tab}/${r.id}` : tab, { method: r.id ? 'PATCH' : 'POST', json: o });
    onSaved();
  }); };

  const pickImage = (k: string, multi: boolean) => (e: ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files || [])]; e.target.value = '';
    guard(async () => {
      for (const f of files) {
        const key = (await upload(f)).object_key;
        if (multi) setV(p => ({ ...p, [k]: (String(p[k]).trim() ? String(p[k]).trim() + '\n' : '') + key })); else set(k, key);
      }
    });
  };

  const input = ([k, ty = 'text', opt]: Field) => {
    if (ty === 'check') return <label className="c" key={k}><input type="checkbox" checked={!!v[k]} onChange={e => set(k, e.target.checked)} />{L(k)}</label>;
    if (ty === 'markdown') return <MdEditor key={k} label={L(k)} value={String(v[k] ?? '')} onChange={x => set(k, x)} disabled={ro || busy} onImage={async f => { setErr(''); setBusy(true); try { return (await upload(f)).object_key; } catch (e) { setErr(errMsg(e)); throw e; } finally { setBusy(false); } }} />;
    if (ty === 'textarea') return <label key={k}>{L(k)}<textarea rows={5} value={v[k]} onChange={e => set(k, e.target.value)} /></label>;
    if (ty === 'items') return <label key={k}>{L(k)}<textarea rows={6} placeholder="Pembuatan landing page | 1 | 3500000" value={v[k]} onChange={e => set(k, e.target.value)} /></label>;
    if (ty === 'ref') return (
      <label key={k}>{L(k)}
        <select value={v[k] ?? ''} onChange={e => set(k, e.target.value)}>
          <option value="">— tidak ada —</option>
          {(refs[opt] || []).map(x => <option key={x.id} value={x.id}>{x.name || x.title}</option>)}
        </select>
      </label>);
    if (ty === 'multi') return (
      <fieldset key={k}><legend>{L(k)}</legend>
        {(refs[opt] || []).map(x => (
          <label className="c" key={x.id}>
            <input type="checkbox" checked={(v[k] as string[]).includes(x.id)} onChange={e => set(k, e.target.checked ? [...v[k], x.id] : (v[k] as string[]).filter(i => i !== x.id))} />{x.name || x.title}
          </label>)) }
        {!(refs[opt] || []).length && <small>Belum ada. Tambahkan di tab Teknologi.</small>}
      </fieldset>);
    if (ty === 'gallery') return (
      <label key={k}>{L(k)}
        <textarea rows={4} placeholder="uploads/… | teks alternatif | grup | keterangan | kredit" value={v[k]} onChange={e => set(k, e.target.value)} />
        <input type="file" accept="image/*" multiple onChange={pickImage(k, true)} />
      </label>);
    if (ty === 'select') return <label key={k}>{L(k)}<select value={v[k]} onChange={e => set(k, e.target.value)}>{(opt as string[]).filter(o => k !== 'status' || can(g, 'd') || o === v[k] || !['published', 'archived'].includes(o)).map(o => <option key={o} value={o}>{L(o)}</option>)}</select></label>;
    if (ty === 'image') return (
      <label key={k}>{L(k)}
        <input value={v[k]} placeholder="uploads/…" onChange={e => set(k, e.target.value)} />
        <input type="file" accept="image/*" onChange={pickImage(k, false)} />
      </label>);
    return <label key={k}>{L(k)}<input type={ty === 'datetime' ? 'datetime-local' : ty} step={ty === 'number' ? 'any' : undefined} value={v[k] ?? ''} onChange={e => set(k, e.target.value)} /></label>;
  };

  return (
    <form onSubmit={submit}>
      {!ro && MD_IMPORT[tab] && (
        <fieldset className="plain">
          <label>Isi otomatis dari Markdown (tempel keluaran AI berpenanda @@ Nama Kolom)
            <textarea rows={5} value={imp} placeholder={'@@ Judul\nNama tempat\n@@ Ringkasan\n…'} onChange={e => { setImp(e.target.value); setImpMsg(null); setRep(''); }} style={{ fontFamily: 'ui-monospace,Menlo,Consolas,monospace', fontSize: 13 }} />
          </label>
          <div><button type="button" className="g" disabled={!imp.trim() || busy} onClick={runImport}>Isi kolom otomatis</button></div>
          {impMsg && <p className={impMsg.ok ? 'ok' : 'err'}>{impMsg.t}</p>}
          {rep && <details open><summary>Laporan verifikasi AI (tidak disimpan)</summary><pre style={{ whiteSpace: 'pre-wrap', fontSize: 12.5 }}>{rep}</pre></details>}
        </fieldset>
      )}
      <fieldset className="plain" disabled={ro || busy}>{fields.map(input)}</fieldset>
      <div>
        {!ro && <button disabled={busy}>Simpan</button>}{' '}
        {PREVIEWABLE.has(tab) && <><button type="button" className="g" disabled={busy} onClick={() => { setErr(''); try { openPreview(buildPreview(tab, v, refs, r)); } catch (e) { setErr('Pratinjau gagal dibuat: ' + errMsg(e)); } }}>Pratinjau</button>{' '}</>}
        <button type="button" className="g" onClick={onClose}>Tutup</button>{' '}
        {r.id && !t.ro && can(g, 'd') && <button type="button" className="d" disabled={busy} onClick={() => confirm('Hapus data ini?') && guard(async () => { await api(`${tab}/${r.id}`, { method: 'DELETE' }); onSaved(); })}>Hapus</button>}{' '}
        {t.print && r.id && <>
          <button type="button" className="g" disabled={busy} onClick={() => guard(() => downloadPdf(t.print!, r.id, r.number || t.print!))}>Unduh PDF</button>{' '}
          <button type="button" className="g" onClick={() => window.open(`/admin/cetak.html?t=${t.print}&id=${r.id}`, '_blank')}>Cetak</button>
        </>}{' '}
        {false && <button type="button" className="g" disabled={busy} onClick={() => guard(async () => {
          await api(`leads/${r.id}/convert`, { method: 'POST' }); alert('Prospek dijadikan peluang (status: Baru). Lihat di tab Alur penjualan.'); onSaved();
        })}>Jadikan peluang</button>}
      </div>
      <p className="err">{err}</p>
    </form>
  );
}
