import { useEffect, useState, type ReactNode } from 'react';
import { get, post, errText, rp, tgl, fmtQty } from './api';
import { METRICS, ORDER_STATUS, SUB_STATUS, INV_STATUS, USAGE_THRESHOLDS, needsReview, INVOICE_DUE_DAYS } from '../../../shared/billing';
import { PayPanel, Steps } from './Pay';
import { LogoLoader } from '../Loader';
import { PRICE_RANGE_TO } from '../../../shared/plansKatalog';

type Row = Record<string, any>;
// Memuat data sekali; menampilkan pesan galat yang jelas bila migration belum dijalankan / server bermasalah.
function useData<T>(path: string, deps: unknown[] = []): { d: T | null; err: string; reload: () => void } {
  const [d, setD] = useState<T | null>(null), [err, setErr] = useState(''), [n, setN] = useState(0);
  useEffect(() => { let off = false; setErr(''); get<T>(path).then(x => { if (!off) setD(x); }).catch(e => { if (!off) setErr(errText(e)); }); return () => { off = true; }; /* eslint-disable-next-line */ }, [path, n, ...deps]);
  return { d, err, reload: () => setN(x => x + 1) };
}
const Chip = ({ tone, children }: { tone: string; children: string }) => <span className={'pt-chip ' + tone}>{children}</span>;
const tone = (s: string) => (['active', 'paid', 'approved'].includes(s) ? 'ok' : ['rejected', 'cancelled', 'void', 'overdue', 'suspended', 'past_due', 'expired'].includes(s) ? 'bad' : 'warn');
const priceText = (p: Row) => (p.limits?.quote_only && !Number(p.price_monthly) ? 'Penawaran khusus' : Number(p.price_monthly) === 0 ? 'Rp0' : PRICE_RANGE_TO[p.code] ? rp(p.price_monthly) + ' – ' + rp(PRICE_RANGE_TO[p.code]) + '/bulan' : (p.limits?.from ? 'Mulai ' : '') + rp(p.price_monthly) + '/bulan');
const Load = ({ err, ok, children }: { err: string; ok: boolean; children: ReactNode }) => err ? <p className="pt-err">{err}</p> : ok ? <>{children}</> : <LogoLoader />;

function Meter({ k, qty, unit, limit, source, at }: { k: string; qty: number; unit: string; limit?: number; source?: string; at?: string }) {
  const pct = limit ? Math.min(100, (100 * qty) / limit) : null, lvl = pct === null ? '' : pct >= USAGE_THRESHOLDS[2] ? 'bad' : pct >= USAGE_THRESHOLDS[1] ? 'warn' : pct >= USAGE_THRESHOLDS[0] ? 'info' : '';
  return (
    <div className="pt-meter">
      <div><b>{METRICS[k]?.label || k}</b><span>{fmtQty(qty, unit)}{limit ? ` dari ${fmtQty(limit, unit)}` : ''}</span></div>
      {pct !== null && <i className={lvl}><u style={{ width: pct + '%' }} /></i>}
      <small>{pct !== null ? `${pct.toFixed(0)}% terpakai · ` : ''}sumber: {source || '–'}{at ? ` · diperbarui ${tgl(at)}` : ''}</small>
    </div>
  );
}

export function Dashboard({ name, go }: { name: string; go: (p: string) => void }) {
  const subs = useData<Row[]>('subscription'), inv = useData<Row[]>('invoices');
  const [month, setMonth] = useState('');
  const use = useData<Row>('usage' + (month ? `?month=${month}` : ''), [month]);
  const due = (inv.d || []).filter(i => ['issued', 'partially_paid', 'overdue'].includes(i.status));
  const months = use.d ? [...new Set<string>((use.d.rows as Row[]).map(r => String(r.period_month).slice(0, 7)).concat(use.d.month))].sort().reverse() : [];
  const cur = use.d ? (use.d.rows as Row[]).filter(r => String(r.period_month).slice(0, 7) === use.d!.month) : [];
  return (
    <>
      <div className="pt-hero">
        <div><h1>Halo, {name}</h1><p>Pantau langganan, pemakaian, dan tagihan layanan Anda.</p></div>
        <button className="btn btn-blue" onClick={() => go('/portal/paket')}>Lihat paket</button>
      </div>
      {due.length > 0 && <p className="pt-note warn">Ada {due.length} tagihan belum lunas (total {rp(due.reduce((a, i) => a + Number(i.amount) - Number(i.paid_amount), 0))}). <a href="/portal/tagihan" onClick={e => { e.preventDefault(); go('/portal/tagihan'); }}>Lihat tagihan</a></p>}
      <h2>Langganan</h2>
      <Load err={subs.err} ok={!!subs.d}>
        {subs.d && subs.d.length ? <div className="pt-grid">{subs.d.map(s => (
          <div className="pt-card" key={s.id}>
            <div className="pt-row"><b>{s.plan?.name}</b><Chip tone={tone(s.status)}>{SUB_STATUS[s.status] || s.status}</Chip></div>
            <p className="pt-sub">{rp(s.amount_monthly)}/bulan</p>
            <dl><dt>Periode</dt><dd>{tgl(s.period_start)} – {tgl(s.period_end)}</dd><dt>Tagihan berikutnya</dt><dd>{tgl(s.next_billing_at)}</dd></dl>
            {s.cancel_at_period_end && <p className="pt-sm">Berhenti di akhir periode.</p>}
            {s.suspended_reason && <p className="pt-sm">Catatan: {s.suspended_reason}</p>}
          </div>))}</div>
          : <p className="pt-sub">Belum ada langganan. <a href="/portal/paket" onClick={e => { e.preventDefault(); go('/portal/paket'); }}>Lihat paket</a></p>}
      </Load>
      <h2>Pemakaian</h2>
      <Load err={use.err} ok={!!use.d}>
        {use.d && <>
          <label className="pt-inl">Bulan <select value={month || use.d.month} onChange={e => setMonth(e.target.value)}>{months.map(m => <option key={m} value={m}>{m}</option>)}</select></label>
          {cur.length ? cur.map(r => <Meter key={r.metric_key} k={r.metric_key} qty={Number(r.quantity)} unit={r.unit} limit={Number(use.d!.limits?.[r.metric_key]) || undefined} source={r.source} at={r.updated_at} />)
            : <p className="pt-sub">Belum ada data pemakaian untuk bulan ini.</p>}
          <p className="pt-sm">Kuota adalah batas paket/target penggunaan wajar, bukan janji kapasitas mutlak. Hanya metrik yang dapat diukur untuk akun Anda yang ditampilkan.</p>
        </>}
      </Load>
    </>
  );
}

export function Plans({ go }: { go: (p: string) => void }) {
  const plans = useData<Row[]>('plans'), [sel, setSel] = useState<string | null>(null), [note, setNote] = useState(''), [msg, setMsg] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  async function order(id: string) {
    setBusy(true); setErr(''); setMsg('');
    try { const r = await post<{ invoice_id: string | null }>('orders', { plan_id: id, notes: note }); if (r.invoice_id) return go('/portal/tagihan'); setMsg('Pesanan terkirim. Kami akan meninjau dan menghubungi Anda; status bisa dilihat di menu Pesanan.'); setSel(null); setNote(''); }
    catch (e) { setErr(errText(e)); } finally { setBusy(false); }
  }
  return (
    <>
      <h1>Paket layanan</h1>
      <Steps now={1} />
      {msg && <p className="pt-note">{msg}</p>}{err && <p className="pt-err">{err}</p>}
      <Load err={plans.err} ok={!!plans.d}>
        <div className="pt-grid">{(plans.d || []).map(p => (
          <div className="pt-card" key={p.id}>
            <b>{p.name}</b><p className="pt-price">{priceText(p)}</p><p className="pt-sub">{p.description}</p>
            {Object.keys(p.limits || {}).filter(k => METRICS[k]).length > 0 && <ul>{Object.keys(p.limits).filter(k => METRICS[k]).map(k => <li key={k}>Target {METRICS[k].label.toLowerCase()}: {fmtQty(p.limits[k], METRICS[k].unit)}/bulan</li>)}</ul>}
            {sel === p.id ? <>
              <p className="pt-sm">{needsReview(p) ? 'Harga paket ini kami konfirmasi dulu. Tagihan terbit setelah pesanan disetujui.' : `Tagihan ${rp(p.price_monthly)} langsung terbit, jatuh tempo ${INVOICE_DUE_DAYS} hari. Pembayaran lewat transfer bank.`}</p>
              <label>Catatan (opsional)<textarea rows={3} maxLength={1000} value={note} onChange={e => setNote(e.target.value)} /></label>
              <button className="btn btn-blue" disabled={busy} onClick={() => order(p.id)}>{busy ? 'Mengirim…' : needsReview(p) ? 'Kirim pesanan' : 'Pesan dan lihat tagihan'}</button>{' '}
              <button className="btn" onClick={() => setSel(null)}>Batal</button>
            </> : <button className="btn btn-blue" onClick={() => { setSel(p.id); setMsg(''); setErr(''); }}>Pesan paket</button>}
          </div>))}</div>
        <p className="pt-sm">Harga "mulai dari" dan penawaran khusus dikonfirmasi admin. Aktivasi dilakukan setelah pembayaran diverifikasi. Pembayaran tidak otomatis ditagih.</p>
        <p className="pt-sm">Harga paket mengikuti Katalog Layanan &amp; Daftar Harga RUtusdev Revisi 2026 dan belum termasuk domain. Shared Hemat (Rp35.000/bln, Rp420.000/tahun) dan Shared Pro (Rp65.000/bln, Rp780.000/tahun) dibayar tahunan di muka; pesan lewat admin. Pekerjaan di luar jatah pemeliharaan Rp225.000/jam setelah estimasi dan persetujuan. Kuota dan angka pengguna bersamaan adalah target layanan, bukan jaminan.</p>
      </Load>
    </>
  );
}

export function Orders({ go }: { go: (p: string) => void }) {
  const o = useData<Row[]>('orders'), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  async function cancel(id: string) {
    if (!confirm('Batalkan pesanan ini?')) return;
    setBusy(true); setErr('');
    try { await post(`orders/${id}/cancel`, {}); o.reload(); } catch (e) { setErr(errText(e)); } finally { setBusy(false); }
  }
  return (
    <>
      <h1>Pesanan</h1>
      {err && <p className="pt-err" role="alert">{err}</p>}
      <Load err={o.err} ok={!!o.d}>
        {o.d && o.d.length ? o.d.map(x => (
          <div className="pt-card" key={x.id}>
            <div className="pt-row"><b>{x.plan?.name}</b><Chip tone={tone(x.status)}>{ORDER_STATUS[x.status] || x.status}</Chip></div>
            <p className="pt-sub">{rp(x.amount)} · diajukan {tgl(x.requested_at)}</p>
            {x.admin_notes && <p className="pt-sm">Catatan kami: {x.admin_notes}</p>}
            {['pending_review', 'awaiting_payment'].includes(x.status) && <div className="pt-actions">
              {x.status === 'awaiting_payment' && <button className="btn btn-blue" onClick={() => go('/portal/tagihan')}>Bayar</button>}
              <button className="btn" disabled={busy} onClick={() => cancel(x.id)}>Batalkan pesanan</button>
            </div>}
          </div>)) : <p className="pt-sub">Belum ada pesanan.</p>}
      </Load>
    </>
  );
}

export function Invoices({ name }: { name: string }) {
  const i = useData<Row[]>('invoices'), [open, setOpen] = useState<string | null>(null);
  const payable = (x: Row) => ['issued', 'partially_paid', 'overdue'].includes(x.status);
  const last = (x: Row): Row | undefined => [...((x.proofs || []) as Row[])].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0];
  const first = (i.d || []).find(payable);
  // Tagihan belum lunas teratas langsung terbuka; '' = ditutup pelanggan.
  const shown = open ?? first?.id;
  return (
    <>
      <h1>Tagihan</h1>
      {first && <Steps now={last(first)?.status === 'pending' ? 3 : 2} />}
      <Load err={i.err} ok={!!i.d}>
        {i.d && i.d.length ? i.d.map(x => {
          const p = last(x), waiting = payable(x) && p?.status === 'pending';
          return (
            <div className="pt-card" key={x.id}>
              <div className="pt-row"><b>{x.invoice_no}</b><Chip tone={waiting ? 'warn' : tone(x.status)}>{waiting ? 'Bukti sedang diperiksa' : INV_STATUS[x.status] || x.status}</Chip></div>
              <p className="pt-sub">{rp(x.amount)}{Number(x.paid_amount) ? ` · dibayar ${rp(x.paid_amount)}` : ''}</p>
              <p className="pt-sm">Jatuh tempo {tgl(x.due_at)}{x.period_start ? ` · periode ${tgl(x.period_start)} – ${tgl(x.period_end)}` : ''}{x.paid_at ? ` · lunas ${tgl(x.paid_at)}` : ''}</p>
              {waiting && <p className="pt-note">Bukti sudah kami terima. Layanan aktif setelah pembayaran diverifikasi admin.</p>}
              {payable(x) && !waiting && <>
                <button className="btn" aria-expanded={shown === x.id} onClick={() => setOpen(shown === x.id ? '' : x.id)}>{shown === x.id ? 'Tutup cara bayar' : 'Bayar tagihan'}</button>
                {shown === x.id && <PayPanel inv={x} name={name} rejected={p?.status === 'rejected' ? p.admin_note : undefined} onSent={i.reload} />}
              </>}
            </div>);
        }) : <p className="pt-sub">Belum ada tagihan. <a href="/portal/paket">Pilih paket</a></p>}
      </Load>
    </>
  );
}
