// Siklus langganan otomatis (cron harian) dan penerimaan pemakaian terukur (/api/usage/ingest).
// Cron (wrangler.jsonc → triggers.crons), semua langkah idempoten dan aman dijalankan ulang:
//   1. langganan gratis      : periode otomatis diperpanjang (tanpa tagihan)
//   2. tagihan perpanjangan  : terbit BILLING_RENEW_LEAD_DAYS hari sebelum periode berakhir (maks. satu per periode)
//   3. active → past_due     : ada tagihan belum lunas yang lewat jatuh tempo
//   4. → suspended           : lewat masa tenggang BILLING_GRACE_DAYS (alasan diawali "otomatis:")
//   5. berhenti akhir periode: cancel_at_period_end dijalankan → cancelled (tagihan belum dibayar dibatalkan)
//   6. suspended → expired   : ditangguhkan otomatis lebih dari BILLING_EXPIRE_DAYS hari
//   7. retensi               : usage_events dihapus setelah 90 hari
//   8. peringatan pemakaian  : ambang 70/85/100% dikirim ke NOTIFY_TO satu kali per ambang per bulan
// Cloudflare membatasi jumlah subrequest per eksekusi (Free: 50). Setiap panggilan ke Supabase/Brevo dihitung;
// bila anggaran (BILLING_MAX_CALLS, bawaan 45) habis, sisanya dikerjakan pada eksekusi berikutnya (hasil: truncated=true).
import type { Env } from './index';
import type { Deps } from './customer';
import { sendMail } from './mail';
import { METRICS, METRIC_KEYS, USAGE_THRESHOLDS } from '../shared/billing';

type Row = Record<string, any>;
type Sb = (env: Env, path: string, init?: RequestInit) => Promise<Response>;
export const AUTO = 'otomatis:';
const DAY = 864e5, CAP = 25;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const rp = (n: unknown) => `Rp${Number(n || 0).toLocaleString('id-ID')}`;
const ymd = (d: Date) => d.toISOString().slice(0, 10);
const jktMonth = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 7);
function addMonths(d: Date, n: number): Date {
  const x = new Date(d.getTime()), day = x.getUTCDate();
  x.setUTCDate(1); x.setUTCMonth(x.getUTCMonth() + n);
  x.setUTCDate(Math.min(day, new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate()));
  return x;
}
const num = (v: unknown, def: number, min: number, max: number) => { const n = Number(v); return v !== undefined && v !== '' && Number.isFinite(n) && n >= min && n <= max ? Math.floor(n) : def; };
const invoiceNo = () => { const a = new Uint8Array(3); crypto.getRandomValues(a); return `BIL-${jktMonth().replace('-', '')}-${[...a].map(x => x.toString(16).padStart(2, '0')).join('').toUpperCase()}`; };

export interface RunResult {
  renewed_free: number; invoices: number; past_due: number; suspended: number; cancelled: number; expired: number;
  alerts: number; mails: number; purged: boolean; truncated: boolean; calls: number; errors: string[];
}

export async function runBilling(env: Env, sb: Sb): Promise<RunResult> {
  const R: RunResult = { renewed_free: 0, invoices: 0, past_due: 0, suspended: 0, cancelled: 0, expired: 0, alerts: 0, mails: 0, purged: false, truncated: false, calls: 0, errors: [] };
  const budget = num(env.BILLING_MAX_CALLS, 45, 10, 900);
  const now = new Date(), nowIso = now.toISOString();
  const origin = env.ALLOWED_ORIGIN || '';
  const ago = (days: number) => new Date(now.getTime() - days * DAY).toISOString();

  // Semua panggilan lewat sini agar anggaran subrequest terhitung. null = anggaran habis atau gagal jaringan.
  const db = async (path: string, init?: RequestInit): Promise<Response | null> => {
    if (R.calls >= budget) { R.truncated = true; return null; }
    R.calls++;
    return sb(env, path, init).catch(e => { R.errors.push(`${path.split('?')[0]}: jaringan`); console.error('billing', e); return null; });
  };
  const parse = async (r: Response | null, path: string): Promise<Row[] | null> => {
    if (!r) return null;
    if (!r.ok) { R.errors.push(`${path.split('?')[0]} ${r.status}`); return null; }
    const x = await r.json().catch(() => null);
    return Array.isArray(x) ? x : [];
  };
  const get = (path: string) => db(path).then(r => parse(r, path));
  const patch = (path: string, body: Row) => db(path, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(body) }).then(r => parse(r, path));
  const mail = async (to: unknown, subject: string, heading: string, text: string, label?: string, link?: string) => {
    const addr = String(to || '');
    if (!env.BREVO_API_KEY || !addr) return;
    if (R.calls >= budget) { R.truncated = true; return; }
    R.calls++;
    const html = `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto"><h2>${esc(heading)}</h2><p>${esc(text)}</p>` +
      (label && link ? `<p><a href="${esc(link)}" style="display:inline-block;background:#0078D7;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none">${esc(label)}</a></p>` : '') +
      `<p style="color:#666;font-size:13px">RUtusdev · email otomatis, jangan dibalas.</p></div>`;
    if (await sendMail(env, { to: [addr], subject, html })) R.mails++;
  };
  const step = async (name: string, fn: () => Promise<void>) => {
    try { await fn(); } catch (e) { R.errors.push(`${name}: ${String(e).slice(0, 100)}`); console.error('billing', name, e); }
  };
  const voidUnpaid = async (ids: string[]) => { if (ids.length) await patch(`billing_invoices?subscription_id=in.(${ids.join(',')})&status=in.(draft,issued)&paid_amount=eq.0&select=id`, { status: 'void' }); };

  // 1. Langganan gratis: perpanjang periode tanpa tagihan.
  await step('free', async () => {
    const subs = await get(`subscriptions?status=eq.active&amount_monthly=eq.0&cancel_at_period_end=eq.false&period_end=lt.${nowIso}&select=id,period_end&limit=${CAP}`);
    for (const s of subs || []) {
      let start = new Date(s.period_end), end = start;
      for (let i = 0; i < 36 && end <= now; i++) { start = end; end = addMonths(end, 1); }
      const r = await patch(`subscriptions?id=eq.${s.id}&status=eq.active&period_end=eq.${encodeURIComponent(s.period_end)}&select=id`, { period_start: start.toISOString(), period_end: end.toISOString(), next_billing_at: end.toISOString() });
      if (r?.length) R.renewed_free++;
    }
  });

  // 2. Tagihan perpanjangan (berbayar): tepat satu per periode, tidak dibuat ulang bila sudah ada (termasuk yang dibatalkan admin).
  await step('invoice', async () => {
    const lead = num(env.BILLING_RENEW_LEAD_DAYS, 7, 1, 30);
    const subs = await get(`subscriptions?status=eq.active&amount_monthly=gt.0&cancel_at_period_end=eq.false&period_end=lt.${new Date(now.getTime() + lead * DAY).toISOString()}&select=id,customer_id,amount_monthly,period_end,customer:customers(name,email)&order=period_end.asc&limit=${CAP}`);
    if (!subs?.length) return;
    const ids = subs.map(s => s.id).join(',');
    const minStart = ymd(new Date(Math.min(...subs.map(s => new Date(s.period_end).getTime()))));
    const [open, seen] = await Promise.all([
      get(`billing_invoices?subscription_id=in.(${ids})&status=in.(draft,issued,partially_paid,overdue)&select=subscription_id&limit=500`),
      get(`billing_invoices?subscription_id=in.(${ids})&period_start=gte.${minStart}&select=subscription_id,period_start&limit=500`)]);
    if (!open || !seen) return;
    const openSet = new Set(open.map(i => i.subscription_id)), seenSet = new Set(seen.map(i => `${i.subscription_id}|${i.period_start}`));
    for (const s of subs) {
      const ps = new Date(s.period_end), pe = addMonths(ps, 1);
      if (openSet.has(s.id) || seenSet.has(`${s.id}|${ymd(ps)}`)) continue;
      const due = ps > now ? ps : new Date(now.getTime() + 7 * DAY);
      let inv: Row | null = null;
      for (let t = 0; t < 2 && !inv; t++) {
        const r = await db('billing_invoices', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({
          customer_id: s.customer_id, subscription_id: s.id, invoice_no: invoiceNo(), period_start: ymd(ps), period_end: ymd(pe), amount: s.amount_monthly, status: 'issued', due_at: due.toISOString() }) });
        inv = (await parse(r, 'billing_invoices'))?.[0] ?? null;
      }
      if (!inv) continue;
      R.invoices++;
      await mail(s.customer?.email, `Tagihan perpanjangan ${inv.invoice_no}`, 'Tagihan perpanjangan layanan',
        `Halo ${s.customer?.name || ''}, tagihan ${inv.invoice_no} sebesar ${rp(s.amount_monthly)} untuk periode ${ymd(ps)} s.d. ${ymd(pe)} telah terbit dan jatuh tempo ${ymd(due)}. Lihat detail dan petunjuk pembayaran di portal pelanggan.`,
        'Buka portal', `${origin}/portal/tagihan`);
    }
  });

  // 3 + 4. Lewat jatuh tempo → past_due; lewat masa tenggang → suspended.
  await step('overdue', async () => {
    const grace = num(env.BILLING_GRACE_DAYS, 7, 0, 60);
    const od = await get(`billing_invoices?status=in.(issued,partially_paid,overdue)&due_at=lt.${nowIso}&subscription_id=not.is.null&select=subscription_id,due_at&limit=500`);
    if (!od?.length) return;
    const all = [...new Set(od.map(i => i.subscription_id as string))];
    const pd = await patch(`subscriptions?id=in.(${all.join(',')})&status=eq.active&select=id`, { status: 'past_due' });
    R.past_due = pd?.length ?? 0;
    const cut = now.getTime() - grace * DAY;
    const late = [...new Set(od.filter(i => new Date(i.due_at).getTime() < cut).map(i => i.subscription_id as string))];
    if (!late.length) return;
    const sus = await patch(`subscriptions?id=in.(${late.join(',')})&status=in.(active,past_due)&select=id,customer:customers(name,email)`,
      { status: 'suspended', suspended_reason: `${AUTO} tagihan lewat jatuh tempo melebihi masa tenggang ${grace} hari`, suspended_at: nowIso });
    R.suspended = sus?.length ?? 0;
    for (const s of sus || []) await mail(s.customer?.email, 'Layanan RUtusdev ditangguhkan', 'Layanan ditangguhkan sementara',
      `Halo ${s.customer?.name || ''}, layanan Anda ditangguhkan karena ada tagihan yang belum dibayar melewati masa tenggang. Layanan aktif kembali otomatis setelah tagihan dilunasi.`, 'Lihat tagihan', `${origin}/portal/tagihan`);
  });

  // 5. Berhenti di akhir periode.
  await step('cancel', async () => {
    const c = await patch(`subscriptions?cancel_at_period_end=eq.true&status=in.(active,past_due,suspended)&period_end=lt.${nowIso}&select=id`, { status: 'cancelled', next_billing_at: null });
    R.cancelled = c?.length ?? 0;
    await voidUnpaid((c || []).map(s => s.id));
  });

  // 6. Ditangguhkan otomatis terlalu lama → expired (hanya yang ditangguhkan oleh cron; penangguhan manual admin tidak disentuh).
  await step('expire', async () => {
    const days = num(env.BILLING_EXPIRE_DAYS, 30, 0, 365);
    if (!days) return; // 0 = nonaktif
    const e = await patch(`subscriptions?status=eq.suspended&suspended_reason=like.${AUTO}*&suspended_at=lt.${ago(days)}&select=id`, { status: 'expired', next_billing_at: null });
    R.expired = e?.length ?? 0;
    await voidUnpaid((e || []).map(s => s.id));
  });

  // 7. Retensi event mentah.
  await step('retention', async () => { const r = await db(`usage_events?event_at=lt.${ago(90)}`, { method: 'DELETE' }); R.purged = !!r?.ok; });

  // 8. Peringatan pemakaian: ambang tertinggi yang terlewati, sekali per (pelanggan, bulan, metrik, ambang).
  await step('alerts', async () => {
    const month = jktMonth();
    const [use, subs] = await Promise.all([
      get(`usage_monthly?period_month=eq.${month}-01&select=customer_id,metric_key,quantity&limit=1000`),
      get(`subscriptions?status=in.(active,past_due,trialing)&select=customer_id,plan:plans(name,limits),customer:customers(name,email)&limit=1000`)]);
    if (!use || !subs) return;
    const by = new Map<string, Row>(); for (const s of subs) if (!by.has(s.customer_id)) by.set(s.customer_id, s);
    const hits: Row[] = [], label = new Map<string, string>();
    for (const u of use) {
      const s = by.get(u.customer_id), lim = Number(s?.plan?.limits?.[u.metric_key]) || 0;
      if (!s || lim <= 0) continue;
      const pct = (100 * Number(u.quantity)) / lim, level = [...USAGE_THRESHOLDS].sort((a, b) => b - a).find(t => pct >= t);
      if (!level) continue;
      hits.push({ customer_id: u.customer_id, period_month: `${month}-01`, metric_key: u.metric_key, level });
      label.set(`${u.customer_id}|${u.metric_key}`, `${s.customer?.name || s.customer?.email} · ${s.plan?.name} · ${METRICS[u.metric_key]?.label || u.metric_key}: ${Math.round(pct)}% dari batas`);
    }
    if (!hits.length) return;
    const ins = await db('usage_alerts?on_conflict=customer_id,period_month,metric_key,level', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=representation' }, body: JSON.stringify(hits.slice(0, 200)) });
    const fresh = await parse(ins, 'usage_alerts');
    R.alerts = fresh?.length ?? 0;
    const to = (env.NOTIFY_TO || '').split(',').map(x => x.trim()).filter(Boolean);
    if (R.alerts && to.length && env.BREVO_API_KEY && R.calls < budget) {
      R.calls++;
      const items = (fresh || []).map(a => `<li>[${a.level}%] ${esc(label.get(`${a.customer_id}|${a.metric_key}`) || a.metric_key)}</li>`).join('');
      if (await sendMail(env, { to, subject: `Pemakaian pelanggan mendekati batas (${R.alerts})`, html: `<div style="font-family:Arial,sans-serif;max-width:560px"><h2>Peringatan pemakaian ${esc(month)}</h2><ul>${items}</ul><p>Tinjau di Admin → Langganan → Pemakaian. Evaluasi upgrade sesuai kebijakan overage.</p></div>` })) R.mails++;
    }
  });

  return R;
}

// ---------- penerimaan pemakaian terukur ----------
// POST /api/usage/ingest   Authorization: Bearer <USAGE_INGEST_SECRET>   (server-ke-server, bukan dari browser)
// { "events": [ { "customer_id": "<uuid>", "metric_key": "requests", "quantity": 120, "idempotency_key": "app1-2026-11-29T10" } ] }
// Metrik penjumlahan (requests, visits, egress_bytes) WAJIB beridempotency_key agar kiriman ulang tidak terhitung dua kali.
// Metrik nilai-saat-ini (storage_bytes, database_bytes, accounts, active_users) menggantikan nilai bulan berjalan.
// Bulan ditentukan server (Asia/Jakarta), bukan klien. Aplikasi pelanggan yang mengirim harus tahu customer_id-nya sendiri.
const GAUGES = new Set(['storage_bytes', 'database_bytes', 'accounts', 'active_users']);
const KEY = /^[A-Za-z0-9._:-]{8,100}$/;
async function sameSecret(a: string, b: string): Promise<boolean> {
  const e = new TextEncoder(), [x, y] = await Promise.all([crypto.subtle.digest('SHA-256', e.encode(a)), crypto.subtle.digest('SHA-256', e.encode(b))]);
  const u = new Uint8Array(x), v = new Uint8Array(y); let r = 0; for (let i = 0; i < u.length; i++) r |= u[i] ^ v[i]; return r === 0;
}
export async function usageIngest(req: Request, env: Env, d: Pick<Deps, 'json' | 'sb' | 'overLimit'>): Promise<Response> {
  const secret = env.USAGE_INGEST_SECRET || '';
  if (secret.length < 24) return d.json({ error: 'ingest_disabled' }, 503);
  const ip = req.headers.get('CF-Connecting-IP') || 'unknown';
  if (await d.overLimit(env.RATE_LIMITER_CUSTOMER, ip, 'usage', 120)) return d.json({ error: 'rate_limited' }, 429);
  const t = (req.headers.get('Authorization') || '').replace(/^Bearer /, '');
  if (!t || !(await sameSecret(t, secret))) return d.json({ error: 'unauthorized' }, 401);
  const raw = await req.text();
  if (raw.length > 40000) return d.json({ error: 'too_large' }, 413);
  let b: Row; try { b = JSON.parse(raw); } catch { return d.json({ error: 'bad_json' }, 400); }
  const list = Array.isArray(b?.events) ? (b.events as Row[]) : null;
  if (!list || !list.length || list.length > 100) return d.json({ error: 'invalid', detail: 'events: 1–100 item' }, 422);
  const good: Row[] = []; let rejected = 0;
  for (const e of list) {
    const key = typeof e?.idempotency_key === 'string' ? e.idempotency_key : '', metric = String(e?.metric_key || ''), q = Number(e?.quantity);
    const gauge = GAUGES.has(metric);
    if (!UUID.test(String(e?.customer_id || '')) || !METRIC_KEYS.includes(metric) || !Number.isFinite(q) || q < 0 || q > 1e15 || (key && !KEY.test(key)) || (!gauge && !key)) { rejected++; continue; }
    good.push({ customer_id: e.customer_id, metric_key: metric, quantity: q, unit: METRICS[metric].unit, mode: gauge ? 'set' : 'add', key: key || null });
  }
  if (!good.length) return d.json({ error: 'invalid', detail: 'Tidak ada event valid (metrik penjumlahan wajib idempotency_key 8–100 karakter).', rejected }, 422);
  const r = await d.sb(env, 'rpc/usage_apply_batch', { method: 'POST', body: JSON.stringify({ p_events: good, p_month: `${jktMonth()}-01`, p_source: 'api' }) }).catch(() => null);
  if (!r || !r.ok) { console.error('usage ingest', r?.status); return d.json({ error: 'db', detail: 'Jalankan migration 20261129_001_billing_lifecycle.sql' }, 502); }
  const x = (await r.json().catch(() => ({}))) as Row;
  return d.json({ ok: true, applied: x.applied ?? 0, duplicates: x.duplicates ?? 0, failed: x.failed ?? 0, rejected });
}
