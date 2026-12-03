import { useState, type FormEvent } from 'react';
import { api, downloadProof, errMsg, type Page } from './api';
import { T, GRP, rp, fdt } from './meta';
import { Pager, useLoad, Status } from './ui';
import { Icon } from './icons';
import type { Can, Row } from './types';
import { METRICS, METRIC_KEYS, LIMIT_FLAGS, ORDER_STATUS, SUB_STATUS, INV_STATUS, CUSTOMER_STATUS, PROOF_STATUS } from '../../../shared/billing';

// Portal pelanggan & penagihan (API: worker/customer.ts). Aksi sensitif (setujui, aktifkan, bayar, tangguhkan) dicatat di log audit oleh server.
const SEL: Record<string, Record<string, string>> = { customers: CUSTOMER_STATUS, orders: ORDER_STATUS, subscriptions: SUB_STATUS, billing_invoices: { ...INV_STATUS, overdue: 'Lewat jatuh tempo' }, payment_proofs: PROOF_STATUS };
const ask = (msg: string, def = '') => { const v = prompt(msg, def); return v === null ? null : v.trim(); };

export function BillingKpi({ onNav }: { onNav: (k: string) => void }) {
  const { data, err } = useLoad(() => api<Row>('billing_summary'), []);
  const [run, setRun] = useState<{ busy: boolean; msg: string }>({ busy: false, msg: '' });
  // Jalankan siklus langganan sekarang (sama dengan cron harian 03:00 WIB). Hanya admin; dicatat di log audit.
  async function runNow() {
    if (!confirm('Jalankan pemeriksaan langganan sekarang? (tagihan perpanjangan, jatuh tempo, penangguhan, peringatan pemakaian)')) return;
    setRun({ busy: true, msg: '' });
    try {
      const r = await api<Row>('billing_run', { method: 'POST', json: {} });
      setRun({ busy: false, msg: `Selesai: ${r.invoices} tagihan baru · ${r.past_due} lewat jatuh tempo · ${r.suspended} ditangguhkan · ${r.cancelled} berhenti · ${r.expired} kedaluwarsa · ${r.alerts} peringatan pemakaian${r.truncated ? ' · belum tuntas (batas panggilan), jalankan lagi besok' : ''}${r.errors?.length ? ` · galat: ${r.errors.slice(0, 2).join('; ')}` : ''}` });
    } catch (e) { setRun({ busy: false, msg: errMsg(e) }); }
  }
  if (err) return <p className="dim">Ringkasan langganan belum tersedia: {err}</p>;
  if (!data) return null;
  const k: [string, string | number, string, number | undefined, string, string, string][] = [
    ['Pelanggan aktif', data.customers_active, `${data.customers_total} terdaftar`, undefined, 'users', 'blue', 'customers'],
    ['Langganan aktif', data.subs_active, `${data.renewals_7d} perpanjangan ≤ 7 hari · ${data.renewals_30d} ≤ 30 hari`, undefined, 'card', 'green', 'subscriptions'],
    ['MRR', rp(data.mrr), 'dari langganan aktif (snapshot harga)', undefined, 'trend', 'purple', 'subscriptions'],
    ['Pesanan menunggu', data.orders_pending, 'perlu ditinjau', data.orders_pending, 'deal', 'amber', 'orders'],
    ['Tagihan belum lunas', rp(data.unpaid_amount), `${data.overdue_count} lewat jatuh tempo (${rp(data.overdue_amount)})`, data.overdue_count, 'wallet', 'amber', 'billing_invoices'],
    ['Mendekati batas', data.near_limit_70, `${data.near_limit_85} di atas 85% · bulan ${data.month}`, data.near_limit_85, 'alert', 'rose', 'usage']];
  return (
    <>
      <h2 style={{ margin: '8px 0 12px' }}>Langganan & penagihan</h2>
      <div className="kpis">{k.map(([l, v, s, w, ic, tone, to]) => (
        <div key={l} className={'kpi' + (w ? ' warn' : '')} style={{ cursor: 'pointer' }} onClick={() => onNav(to)}>
          <div className="kh"><small>{l}</small><span className={'chip ' + tone}><Icon n={ic} /></span></div><b>{v}</b><span>{s}</span>
        </div>))}</div>
      <p className="dim" style={{ margin: '10px 0 0' }}>
        <button className="g" disabled={run.busy} onClick={runNow}>{run.busy ? 'Memproses…' : 'Jalankan pemeriksaan langganan'}</button> {run.msg}
      </p>
    </>
  );
}

export default function Billing({ tab, can }: { tab: string; can: Can }) {
  const t = T[tab], cw = can(GRP[tab], 'w');
  const [page, setPage] = useState(1), [flt, setFlt] = useState(tab === 'payment_proofs' ? 'pending' : ''), [q, setQ] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [editing, setEditing] = useState<Row | null>(null);
  const [month, setMonth] = useState(new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 7));
  const path = tab === 'usage' ? `usage?month=${month}` : `${tab}?page=${page}${flt ? `&status=${flt}` : ''}${q ? `&q=${encodeURIComponent(q)}` : ''}`;
  const list = useLoad<any>(() => api(path), [path]);
  const d = list.data;
  // Jalankan aksi → muat ulang daftar; pesan galat server ditampilkan apa adanya.
  const run = async (fn: () => Promise<unknown>) => { setErr(''); setBusy(true); try { await fn(); list.reload(); } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); } };
  const act = (p: string, json?: unknown, method = 'POST') => run(() => api(p, { method, json: json ?? {} }));

  const head = (
    <>
      <h1>{t.label}</h1>
      {SEL[tab] && <label className="inl">Status <select value={flt} onChange={e => { setFlt(e.target.value); setPage(1); }}><option value="">Semua</option>{Object.entries(SEL[tab]).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>}
      {tab === 'customers' && <input placeholder="Cari nama / email" value={q} onChange={e => { setQ(e.target.value); setPage(1); }} style={{ marginLeft: 8 }} />}
      {tab === 'usage' && <label className="inl">Bulan <input type="month" value={month} onChange={e => e.target.value && setMonth(e.target.value)} /></label>}
      {tab === 'plans' && cw && !editing && <button onClick={() => setEditing({})}>+ Tambah paket</button>}
      <p className="err">{err}</p>
    </>
  );

  if (tab === 'plans' && editing) return <>{head}<PlanForm r={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); list.reload(); }} /></>;
  if (tab === 'usage') return <>{head}<Status err={list.err} loading={!d} />{d && <UsageView d={d} cw={cw} month={month} onSaved={list.reload} />}</>;

  return (
    <>
      {head}
      <Status err={list.err} loading={!d} />
      {d && (d.rows.length ? (d as Page<Row>).rows.map(r => (
        <div className="row" key={r.id}>
          <div>
            {tab === 'customers' && <><b>{r.name}</b><small>{r.email}{r.whatsapp ? ' · ' + r.whatsapp : ''} · {CUSTOMER_STATUS[r.status] || r.status} · daftar {fdt(r.created_at)}</small></>}
            {tab === 'plans' && <><b>{r.name} <small>({r.code})</small></b><small>{r.limits?.quote_only && !r.price_monthly ? 'Penawaran khusus' : (r.limits?.from ? 'Mulai ' : '') + rp(r.price_monthly) + '/bln'} · {r.category} · {r.is_active ? 'aktif' : 'nonaktif'}</small></>}
            {tab === 'orders' && <><b>{r.customer?.name} → {r.plan?.name}</b><small>{ORDER_STATUS[r.status] || r.status} · {rp(r.amount)} · {fdt(r.requested_at)}{r.notes ? ' · "' + r.notes + '"' : ''}</small></>}
            {tab === 'subscriptions' && <><b>{r.customer?.name} · {r.plan?.name}</b><small>{SUB_STATUS[r.status] || r.status} · {rp(r.amount_monthly)}/bln · periode {fdt(r.period_start)} – {fdt(r.period_end)}{r.cancel_at_period_end ? ' · berhenti di akhir periode' : ''}{r.suspended_reason ? ' · ' + r.suspended_reason : ''}</small></>}
            {tab === 'billing_invoices' && <><b>{r.invoice_no} · {r.customer?.name}</b><small>{INV_STATUS[r.status] || r.status} · {rp(r.amount)} (dibayar {rp(r.paid_amount)}) · jatuh tempo {fdt(r.due_at)}</small></>}
            {tab === 'payment_proofs' && <><b>{r.invoice?.invoice_no} · {r.customer?.name}</b><small>{PROOF_STATUS[r.status] || r.status} · tagihan {rp(r.invoice?.amount)} (dibayar {rp(r.invoice?.paid_amount)}) · pengirim {r.sender_name}{r.customer?.whatsapp ? ' · WA ' + r.customer.whatsapp : ''} · {fdt(r.created_at)}{r.admin_note ? ' · ' + r.admin_note : ''}</small></>}
          </div>
          {tab === 'payment_proofs' && <button className="g" disabled={busy} onClick={() => run(() => downloadProof(r.id, `${r.invoice?.invoice_no}.${String(r.object_key).split('.').pop()}`))}>Unduh bukti</button>}
          {cw && <div className="acts">
            {tab === 'payment_proofs' && r.status === 'pending' && <>
              <button disabled={busy} onClick={() => {
                const a = ask('Cek mutasi rekening dulu. Nominal yang benar-benar masuk (Rp):', String(Number(r.invoice?.amount) - Number(r.invoice?.paid_amount))); if (a) act(`payment_proofs/${r.id}/accept`, { amount: Number(a.replace(/\D/g, '')) });
              }}>Terima</button>
              <button className="d" disabled={busy} onClick={() => { const n = ask('Alasan penolakan (tampil ke pelanggan):'); if (n) act(`payment_proofs/${r.id}/reject`, { note: n }); }}>Tolak</button></>}
            {tab === 'customers' && ['active', 'suspended', 'closed'].filter(s => s !== r.status).map(s => <button key={s} className="g" disabled={busy} onClick={() => confirm(`Ubah status ${r.name} menjadi ${CUSTOMER_STATUS[s]}?`) && act(`customers/${r.id}`, { status: s }, 'PATCH')}>{CUSTOMER_STATUS[s]}</button>)}
            {tab === 'plans' && <button className="g" onClick={() => setEditing(r)}>Edit</button>}
            {tab === 'orders' && r.status === 'pending_review' && <>
              <button disabled={busy} onClick={() => {
                const quote = !!r.plan?.limits?.quote_only, a = ask(quote ? 'Paket harga khusus: isi nominal bulanan yang disepakati (Rp):' : 'Nominal bulanan (Rp). Biarkan bila sesuai harga paket:', String(r.amount));
                if (a === null) return; const n = ask('Catatan untuk pelanggan (opsional):'); if (n === null) return;
                act(`orders/${r.id}/approve`, { amount: Number(a.replace(/\D/g, '')), note: n });
              }}>Setujui</button>
              <button className="d" disabled={busy} onClick={() => { const n = ask('Alasan penolakan (tampil ke pelanggan):'); if (n !== null) act(`orders/${r.id}/reject`, { note: n }); }}>Tolak</button></>}
            {tab === 'subscriptions' && <>
              {['pending', 'suspended', 'past_due'].includes(r.status) && <button disabled={busy} onClick={() => { const n = ask('Catatan aktivasi manual (wajib, untuk audit):'); if (n) act(`subscriptions/${r.id}/activate`, { note: n }); }}>Aktifkan</button>}
              {['pending', 'active', 'past_due'].includes(r.status) && <button className="g" disabled={busy} onClick={() => { const n = ask('Alasan penangguhan (wajib):'); if (n) act(`subscriptions/${r.id}/suspend`, { note: n }); }}>Tangguhkan</button>}
              {['active', 'past_due'].includes(r.status) && !r.cancel_at_period_end && <button className="g" disabled={busy} onClick={() => confirm('Buat tagihan perpanjangan periode berikutnya?') && act(`subscriptions/${r.id}/renew-invoice`)}>Tagih perpanjangan</button>}
              {!['cancelled', 'expired'].includes(r.status) && !r.cancel_at_period_end && <button className="d" disabled={busy} onClick={() => confirm('Hentikan di akhir periode berjalan?') && act(`subscriptions/${r.id}/cancel`)}>Berhenti akhir periode</button>}</>}
            {tab === 'billing_invoices' && !['paid', 'void'].includes(r.status) && <>
              <button disabled={busy} onClick={() => {
                const a = ask('Nominal pembayaran diterima (Rp):', String(Number(r.amount) - Number(r.paid_amount))); if (!a) return;
                const ref = ask('Referensi transfer (opsional; mencegah pencatatan ganda):'); if (ref === null) return;
                act(`billing_invoices/${r.id}/pay`, { amount: Number(a.replace(/\D/g, '')), reference: ref });
              }}>Catat pembayaran</button>
              {!Number(r.paid_amount) && <button className="d" disabled={busy} onClick={() => confirm('Batalkan tagihan ini?') && act(`billing_invoices/${r.id}/void`)}>Batalkan</button>}</>}
          </div>}
        </div>)) : <p>Belum ada data.</p>)}
      {d && <Pager page={d.page} total={d.total} per={d.per} onPage={setPage} />}
    </>
  );
}

// Batas paket ditulis satu baris per kunci: "visits=30000"; bendera: "from" / "quote_only" (tanpa nilai).
const limitsToText = (l: Row) => Object.entries(l || {}).map(([k, v]) => (v === true ? k : `${k}=${v}`)).join('\n');
function PlanForm({ r, onClose, onSaved }: { r: Row; onClose: () => void; onSaved: () => void }) {
  const [v, setV] = useState({ code: r.code || '', name: r.name || '', category: r.category || 'cloud', description: r.description || '', price: String(r.price_monthly ?? 0), active: r.is_active ?? true, sort: String(r.sort_order ?? 0), limits: limitsToText(r.limits) });
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const set = (k: string, x: unknown) => setV(p => ({ ...p, [k]: x }));
  async function submit(e: FormEvent) {
    e.preventDefault(); setErr('');
    const limits: Record<string, number | boolean> = {};
    for (const line of v.limits.split('\n').map(x => x.trim()).filter(Boolean)) {
      const [k, val] = line.split('=').map(x => x.trim());
      if (LIMIT_FLAGS.includes(k) && val === undefined) limits[k] = true;
      else if (METRIC_KEYS.includes(k) && val !== undefined && isFinite(Number(val))) limits[k] = Number(val);
      else return setErr(`Baris tidak dikenal: "${line}". Kunci valid: ${[...METRIC_KEYS, ...LIMIT_FLAGS].join(', ')}`);
    }
    setBusy(true);
    try { await api(r.id ? `plans/${r.id}` : 'plans', { method: r.id ? 'PATCH' : 'POST', json: { code: v.code, name: v.name, category: v.category, description: v.description, price_monthly: Number(v.price.replace(/\D/g, '')) || 0, is_active: v.active, sort_order: Number(v.sort) || 0, limits } }); onSaved(); }
    catch (e2) { setErr(errMsg(e2)); } finally { setBusy(false); }
  }
  return (
    <form onSubmit={submit}>
      <fieldset className="plain" disabled={busy}>
        <label>Kode (huruf besar, angka, minus)<input value={v.code} onChange={e => set('code', e.target.value)} readOnly={!!r.id} /></label>
        <label>Nama paket<input value={v.name} onChange={e => set('name', e.target.value)} /></label>
        <label>Kategori<input value={v.category} onChange={e => set('category', e.target.value)} /></label>
        <label>Deskripsi<textarea rows={3} value={v.description} onChange={e => set('description', e.target.value)} /></label>
        <label>Harga per bulan (Rp)<input inputMode="numeric" value={v.price} onChange={e => set('price', e.target.value)} /></label>
        <label>Urutan<input inputMode="numeric" value={v.sort} onChange={e => set('sort', e.target.value)} /></label>
        <label className="c"><input type="checkbox" checked={v.active} onChange={e => set('active', e.target.checked)} />Aktif (bisa dipesan)</label>
        <label>Batas & penanda — satu baris per item<textarea rows={4} placeholder={'visits=30000\naccounts=500\nfrom\nquote_only'} value={v.limits} onChange={e => set('limits', e.target.value)} /></label>
      </fieldset>
      <small>Mengubah harga tidak mengubah pesanan/langganan yang sudah ada (memakai snapshot harga). Kuota hanyalah target penjualan, bukan batas teknis provider.</small>
      <div><button disabled={busy}>Simpan</button> <button type="button" className="g" onClick={onClose}>Tutup</button></div>
      <p className="err">{err}</p>
    </form>
  );
}

function UsageView({ d, cw, month, onSaved }: { d: Row; cw: boolean; month: string; onSaved: () => void }) {
  const [f, setF] = useState({ customer_id: '', metric_key: METRIC_KEYS[0], quantity: '', source: 'manual' }), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  async function save(e: FormEvent) {
    e.preventDefault(); setErr(''); setBusy(true);
    try { await api('usage', { method: 'POST', json: { customer_id: f.customer_id, month, metric_key: f.metric_key, quantity: Number(f.quantity), source: f.source } }); setF(p => ({ ...p, quantity: '' })); onSaved(); }
    catch (e2) { setErr(errMsg(e2)); } finally { setBusy(false); }
  }
  const fmt = (n: number, u: string) => (u === 'byte' ? (n / 1073741824 >= 1 ? (n / 1073741824).toFixed(2) + ' GB' : (n / 1048576).toFixed(1) + ' MB') : n.toLocaleString('id-ID') + ' ' + u);
  return (
    <>
      <p className="dim">Pelanggan dengan langganan aktif, diurutkan dari pemakaian tertinggi terhadap batas paket. Hanya metrik yang benar-benar terukur per pelanggan yang diisi; pemakaian provider bersama bukan angka per pelanggan.</p>
      {cw && d.customers.length > 0 && <form onSubmit={save} style={{ marginBottom: 16 }}>
        <fieldset className="plain" disabled={busy}>
          <label>Pelanggan<select value={f.customer_id} onChange={e => setF({ ...f, customer_id: e.target.value })}><option value="">— pilih —</option>{d.customers.map((c: Row) => <option key={c.customer_id} value={c.customer_id}>{c.name || c.email}</option>)}</select></label>
          <label>Metrik<select value={f.metric_key} onChange={e => setF({ ...f, metric_key: e.target.value })}>{METRIC_KEYS.map(k => <option key={k} value={k}>{METRICS[k].label} ({METRICS[k].unit})</option>)}</select></label>
          <label>Jumlah bulan {month}<input inputMode="decimal" value={f.quantity} onChange={e => setF({ ...f, quantity: e.target.value })} /></label>
          <label>Sumber<input value={f.source} maxLength={40} onChange={e => setF({ ...f, source: e.target.value })} /></label>
        </fieldset>
        <button disabled={busy || !f.customer_id || f.quantity === ''}>Simpan pemakaian</button><p className="err">{err}</p>
      </form>}
      {d.customers.length ? d.customers.map((c: Row) => (
        <div className="row" key={c.customer_id}>
          <div><b>{c.name || c.email}</b><small>{c.plan}</small>
            {c.metrics.length ? c.metrics.map((m: Row) => <small key={m.metric_key}>{METRICS[m.metric_key]?.label || m.metric_key}: {fmt(m.quantity, m.unit)}{m.limit ? ` / ${fmt(m.limit, m.unit)} (${m.pct}%)` : ''} · {m.source} · {fdt(m.updated_at)}</small>) : <small>Belum ada data pemakaian.</small>}</div>
          {c.max_pct >= 70 && <span className={'chip ' + (c.max_pct >= 100 ? 'rose' : c.max_pct >= 85 ? 'amber' : 'blue')}>{c.max_pct}%</span>}
        </div>)) : <p>Belum ada pelanggan berlangganan.</p>}
    </>
  );
}
