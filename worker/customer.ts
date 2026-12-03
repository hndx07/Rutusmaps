// Portal pelanggan & penagihan: /api/customer/* (pelanggan) dan aksi admin untuk paket, pesanan, langganan, tagihan, pemakaian.
// Prinsip (docs/PORTAL.md):
//  - Identitas pelanggan = Supabase Auth, TETAPI sign-up publik Supabase tetap MATI (docs/OPERASIONAL.md). Akun dibuat Worker lewat Auth Admin API
//    setelah Turnstile diverifikasi, dan email verifikasi dikirim Worker (Brevo) dengan tautan ke /portal/verify (tanpa Redirect URL Supabase).
//  - Login memakai pola yang sama dengan login admin: token Turnstile diteruskan ke Supabase (CAPTCHA Auth aktif di sana).
//  - Worker memakai service-role (melewati RLS): SETIAP query pelanggan difilter customer.id dari JWT yang sudah diverifikasi,
//    tidak pernah dari body/query. Harga, status, dan pembayaran tidak pernah dipercaya dari browser.
import type { Env } from './index';
import { sendMail as brevoMail } from './mail';
import { runBilling, AUTO } from './lifecycle';
import { METRICS, METRIC_KEYS, LIMIT_FLAGS, PASSWORD_MIN, PASSWORD_MAX, BANK, INVOICE_DUE_DAYS, PROOF_MAX_BYTES, needsReview } from '../shared/billing';
import { CATALOG_PLANS, LEGACY_PRICE, RETIRED_CODES } from '../shared/plansKatalog';

type RL = { limit(o: { key: string }): Promise<{ success: boolean }> } | undefined;
export interface Deps {
  json: (d: unknown, s?: number, h?: Record<string, string>) => Response;
  sb: (env: Env, path: string, init?: RequestInit) => Promise<Response>;
  clean: (v: unknown, max: number) => string;
  overLimit: (rl: RL, ip: string, bucket: string, max: number) => Promise<boolean>;
  sameOrigin: (req: Request, env: Env) => boolean;
  verifyTurnstile: (env: Env, token: string, ip: string, host: string, action: string) => Promise<'ok' | 'rejected' | 'unavailable'>;
  log: (env: Env, req: Request, actor: string | null, action: string, entity: string, id?: string, result?: 'success' | 'failure' | 'denied', detail?: string) => Promise<unknown>;
}
type Row = Record<string, any>;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const TOKEN_HASH = /^[A-Za-z0-9_-]{8,200}$/;
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const ip = (req: Request) => req.headers.get('CF-Connecting-IP') || 'unknown';
const originOf = (req: Request, env: Env) => env.ALLOWED_ORIGIN || new URL(req.url).origin;
const keyHdr = (k: string): Record<string, string> => (k.startsWith('eyJ') ? { apikey: k, Authorization: `Bearer ${k}` } : { apikey: k });
const int = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) ? v : typeof v === 'string' && /^\d{1,12}$/.test(v) ? Number(v) : NaN);

// ---------- waktu ----------
function addMonths(d: Date, n: number): Date {
  const x = new Date(d.getTime()), day = x.getUTCDate();
  x.setUTCDate(1); x.setUTCMonth(x.getUTCMonth() + n);
  x.setUTCDate(Math.min(day, new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate()));
  return x;
}
const ymd = (d: Date) => d.toISOString().slice(0, 10);
// Bulan penagihan = Asia/Jakarta (UTC+7, tanpa DST), konsisten untuk seluruh pemakaian bulanan.
const jktMonth = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 7);
const invoiceNo = () => { const a = new Uint8Array(3); crypto.getRandomValues(a); return `BIL-${jktMonth().replace('-', '')}-${[...a].map(x => x.toString(16).padStart(2, '0')).join('').toUpperCase()}`; };
// "Lewat jatuh tempo" diturunkan saat dibaca (tidak ada cron yang mengubah status): belum lunas dan due_at sudah lewat.
const shapeInvoice = (i: Row): Row => (['issued', 'partially_paid'].includes(i.status) && i.due_at && new Date(i.due_at) < new Date() ? { ...i, status: 'overdue' } : i);

async function readJson(req: Request, max: number): Promise<Record<string, unknown> | null> {
  const raw = await req.text();
  if (raw.length > max) return null;
  try { const b = JSON.parse(raw); return b && typeof b === 'object' && !Array.isArray(b) ? b : null; } catch { return null; }
}
// null = gagal ambil data (galat database), [] = memang kosong.
async function q<T = Row>(env: Env, d: Deps, path: string): Promise<T[] | null> {
  const r = await d.sb(env, path).catch(() => null);
  if (!r || !r.ok) return null;
  const x = await r.json().catch(() => null);
  return Array.isArray(x) ? (x as T[]) : null;
}

// Menyamakan tabel plans dengan katalog 2026 (shared/plansKatalog.ts) tanpa migration manual. Dijalankan sekali per isolate Worker:
//  - kode paket yang belum ada → ditambahkan;
//  - paket bawaan lama yang harganya belum pernah diubah admin (125.000 / 200.000 / 350.000) → diperbarui ke harga katalog;
//  - Cloud Basic & Custom Server bawaan (Rp0) → dinonaktifkan.
// Harga yang sudah diubah admin di tab Paket TIDAK ditimpa. Langganan/pesanan lama aman karena memakai snapshot nominal.
let planSync: Promise<void> | null = null;
function syncCatalogPlans(env: Env, d: Deps): Promise<void> {
  if (planSync) return planSync;
  planSync = (async () => {
    const rows = await q<Row>(env, d, 'plans?select=id,code,price_monthly,is_active&limit=200');
    if (!rows) throw new Error('plans_unreadable');
    const by = new Map(rows.map(r => [String(r.code), r]));
    for (const p of CATALOG_PLANS) {
      const cur = by.get(p.code);
      if (!cur) await d.sb(env, 'plans?on_conflict=code', { method: 'POST', headers: { Prefer: 'return=minimal,resolution=ignore-duplicates' }, body: JSON.stringify({ ...p, is_active: true }) });
      else if (LEGACY_PRICE[p.code] === Number(cur.price_monthly))
        await d.sb(env, `plans?id=eq.${cur.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ name: p.name, category: p.category, description: p.description, price_monthly: p.price_monthly, sort_order: p.sort_order, limits: p.limits }) });
    }
    for (const code of RETIRED_CODES) { const cur = by.get(code); if (cur && cur.is_active && Number(cur.price_monthly) === 0) await d.sb(env, `plans?id=eq.${cur.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ is_active: false }) }); }
  })().catch(() => { planSync = null; });
  return planSync;
}
const authAdmin = (env: Env, path: string, init: RequestInit = {}) =>
  fetch(`${env.SUPABASE_URL}/auth/v1/admin/${path}`, { ...init, headers: { ...keyHdr(env.SUPABASE_SERVICE_ROLE_KEY), 'Content-Type': 'application/json' } });
const authPublic = (env: Env, path: string, init: RequestInit = {}, token = '') =>
  fetch(`${env.SUPABASE_URL}/auth/v1/${path}`, { ...init, headers: { apikey: env.SUPABASE_ANON_KEY, 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) } });

// ---------- email akun (Brevo, sama dengan notifikasi lead; lihat worker/mail.ts) ----------
async function sendMail(env: Env, to: string, subject: string, heading: string, text: string, label: string, link: string): Promise<boolean> {
  if (!env.BREVO_API_KEY) return false;
  const html = `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto"><h2>${esc(heading)}</h2><p>${esc(text)}</p>` +
    `<p><a href="${esc(link)}" style="display:inline-block;background:#0078D7;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none">${esc(label)}</a></p>` +
    `<p style="color:#666;font-size:13px">Jika tombol tidak berfungsi, salin tautan ini ke browser:<br>${esc(link)}<br>Abaikan email ini bila Anda tidak memintanya.</p></div>`;
  return brevoMail(env, { to: [to], subject, html });
}
async function genLink(env: Env, body: Record<string, unknown>): Promise<{ status: number; id?: string; hash?: string; code?: string }> {
  const r = await authAdmin(env, 'generate_link', { method: 'POST', body: JSON.stringify(body) }).catch(() => null);
  if (!r) return { status: 0 };
  const x = (await r.json().catch(() => ({}))) as Row;
  return { status: r.status, id: UUID.test(x.id || x.user?.id || '') ? x.id || x.user?.id : undefined, hash: typeof x.hashed_token === 'string' ? x.hashed_token : undefined, code: x.error_code || x.code };
}

// ---------- otentikasi pelanggan ----------
type Cust = { id: string; name: string; email: string; whatsapp: string | null; status: string };
// Token → pengguna Supabase → baris customers (status harus active). customer.id SELALU berasal dari sini.
async function custAuth(req: Request, env: Env, d: Deps): Promise<{ authId: string; c: Cust } | Response> {
  if (await d.overLimit(env.RATE_LIMITER_CUSTOMER, ip(req), 'capi', 120)) return d.json({ error: 'rate_limited' }, 429);
  const t = (req.headers.get('Authorization') || '').replace(/^Bearer /, '');
  if (!t) return d.json({ error: 'unauthorized' }, 401);
  const r = await authPublic(env, 'user', {}, t).catch(() => null);
  if (!r || !r.ok) return d.json({ error: 'unauthorized' }, 401);
  const u = (await r.json().catch(() => ({}))) as { id?: string };
  if (!u.id || !UUID.test(u.id)) return d.json({ error: 'unauthorized' }, 401);
  const cs = await q<Cust>(env, d, `customers?auth_user_id=eq.${u.id}&select=id,name,email,whatsapp,status&limit=1`);
  if (cs === null) return d.json({ error: 'server' }, 502);
  if (!cs[0]) return d.json({ error: 'unauthorized' }, 401); // akun Auth yang bukan pelanggan (mis. admin) tidak punya akses portal
  if (cs[0].status !== 'active') return d.json({ error: 'customer_inactive' }, 403);
  return { authId: u.id, c: cs[0] };
}

const pwOk = (p: unknown): p is string => typeof p === 'string' && p.length >= PASSWORD_MIN && new TextEncoder().encode(p).length <= PASSWORD_MAX;
const phone = (v: unknown, d: Deps) => d.clean(v, 20).replace(/[^\d+\-\s]/g, '');

async function register(req: Request, env: Env, d: Deps): Promise<Response> {
  if (!d.sameOrigin(req, env)) return d.json({ error: 'forbidden' }, 403);
  if (await d.overLimit(env.RATE_LIMITER_REG, ip(req), 'creg', 5)) return d.json({ error: 'rate_limited' }, 429);
  const b = await readJson(req, 4000); if (!b) return d.json({ error: 'bad_json' }, 400);
  if (d.clean(b.website, 50)) return d.json({ ok: true }, 201); // honeypot
  const name = d.clean(b.name, 120), email = d.clean(b.email, 150).toLowerCase(), password = b.password;
  if (!name || !EMAIL.test(email) || b.terms !== true) return d.json({ error: 'invalid' }, 422);
  if (!pwOk(password)) return d.json({ error: 'weak_password' }, 422);
  const token = d.clean(b['cf-turnstile-response'], 2048); if (!token) return d.json({ error: 'captcha' }, 400);
  const cap = await d.verifyTurnstile(env, token, ip(req), new URL(originOf(req, env)).hostname.toLowerCase(), 'register');
  if (cap === 'unavailable') return d.json({ error: 'captcha_unavailable' }, 503);
  if (cap !== 'ok') return d.json({ error: 'captcha' }, 400);
  if (!env.BREVO_API_KEY) return d.json({ error: 'email_unavailable' }, 503); // tanpa email verifikasi, pendaftaran tidak dibuka
  const g = await genLink(env, { type: 'signup', email, password, data: { name } });
  // Email sudah terdaftar: jawaban sama seperti sukses agar akun tidak bisa ditebak.
  if (g.status === 422 && (g.code === 'email_exists' || g.code === 'user_already_exists')) return d.json({ ok: true }, 201);
  if (g.status === 422 && g.code === 'weak_password') return d.json({ error: 'weak_password' }, 422);
  if (!g.id || !g.hash) { console.error('register: generate_link', g.status, g.code); return d.json({ error: 'server' }, 502); }
  const ins = await d.sb(env, 'customers', { method: 'POST', headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ auth_user_id: g.id, name, email, whatsapp: phone(b.whatsapp, d) || null, status: 'pending_verification', terms_accepted_at: new Date().toISOString() }) });
  const link = `${originOf(req, env)}/portal/verify?t=signup&h=${encodeURIComponent(g.hash)}`;
  const sent = ins.ok && await sendMail(env, email, 'Verifikasi akun RUtusdev', 'Verifikasi email Anda', `Halo ${name}, klik tombol berikut untuk mengaktifkan akun portal RUtusdev Anda.`, 'Verifikasi email', link);
  if (!sent) { await authAdmin(env, `users/${g.id}`, { method: 'DELETE' }).catch(() => null); return d.json({ error: ins.ok ? 'email_failed' : 'server' }, 502); } // hapus agar bisa mendaftar ulang
  await d.log(env, req, g.id, 'register', 'customers');
  return d.json({ ok: true }, 201);
}

// Kirim ulang verifikasi untuk akun yang belum aktif. Jawaban selalu sama (tidak membocorkan akun).
async function resend(req: Request, env: Env, d: Deps): Promise<Response> {
  if (!d.sameOrigin(req, env)) return d.json({ error: 'forbidden' }, 403);
  if (await d.overLimit(env.RATE_LIMITER_REG, ip(req), 'creg', 5)) return d.json({ error: 'rate_limited' }, 429);
  const b = await readJson(req, 3000); if (!b) return d.json({ error: 'bad_json' }, 400);
  const email = d.clean(b.email, 150).toLowerCase(), token = d.clean(b['cf-turnstile-response'], 2048);
  if (!EMAIL.test(email)) return d.json({ error: 'invalid' }, 422);
  if (!token) return d.json({ error: 'captcha' }, 400);
  const cap = await d.verifyTurnstile(env, token, ip(req), new URL(originOf(req, env)).hostname.toLowerCase(), 'resend');
  if (cap === 'unavailable') return d.json({ error: 'captcha_unavailable' }, 503);
  if (cap !== 'ok') return d.json({ error: 'captcha' }, 400);
  const cs = await q<Row>(env, d, `customers?email=eq.${encodeURIComponent(email)}&status=eq.pending_verification&select=id&limit=1`);
  if (cs && cs[0]) {
    const g = await genLink(env, { type: 'magiclink', email });
    if (g.hash) await sendMail(env, email, 'Verifikasi akun RUtusdev', 'Verifikasi email Anda', 'Klik tombol berikut untuk mengaktifkan akun portal RUtusdev Anda.', 'Verifikasi email', `${originOf(req, env)}/portal/verify?t=magiclink&h=${encodeURIComponent(g.hash)}`);
  }
  return d.json({ ok: true });
}

async function verify(req: Request, env: Env, d: Deps): Promise<Response> {
  if (!d.sameOrigin(req, env)) return d.json({ error: 'forbidden' }, 403);
  if (await d.overLimit(env.RATE_LIMITER_CLOGIN, ip(req), 'cverify', 8)) return d.json({ error: 'rate_limited' }, 429);
  const b = await readJson(req, 2000); if (!b) return d.json({ error: 'bad_json' }, 400);
  const type = d.clean(b.type, 12), hash = d.clean(b.token_hash, 200);
  if (!['signup', 'magiclink'].includes(type) || !TOKEN_HASH.test(hash)) return d.json({ error: 'invalid' }, 422);
  const r = await authPublic(env, 'verify', { method: 'POST', body: JSON.stringify({ type, token_hash: hash }) }).catch(() => null);
  const x = r && r.ok ? ((await r.json().catch(() => ({}))) as { user?: { id?: string }; access_token?: string }) : null;
  const uid = x?.user?.id;
  if (!x || !uid || !UUID.test(uid)) return d.json({ error: 'invalid_or_expired' }, 400);
  if (x.access_token) await authPublic(env, 'logout', { method: 'POST' }, x.access_token).catch(() => null); // sesi dari verifikasi tidak dipakai; pelanggan login normal
  const u = await d.sb(env, `customers?auth_user_id=eq.${uid}&status=eq.pending_verification`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ status: 'active', updated_at: new Date().toISOString() }) });
  if (!u.ok) return d.json({ error: 'server' }, 502);
  await d.log(env, req, uid, 'verify', 'customers');
  return d.json({ ok: true });
}

async function login(req: Request, env: Env, d: Deps): Promise<Response> {
  if (!d.sameOrigin(req, env)) return d.json({ error: 'forbidden' }, 403);
  if (await d.overLimit(env.RATE_LIMITER_CLOGIN, ip(req), 'clogin', 8)) return d.json({ error: 'rate_limited' }, 429);
  const b = await readJson(req, 4000); if (!b) return d.json({ error: 'bad_json' }, 400);
  const email = d.clean(b.email, 150).toLowerCase(), password = typeof b.password === 'string' ? b.password.slice(0, 200) : '', captcha = d.clean(b.captcha, 2048);
  if (!email || !password) return d.json({ error: 'invalid' }, 422);
  if (!captcha) return d.json({ error: 'captcha' }, 400); // tanpa token Turnstile, kata sandi tidak diteruskan sama sekali
  // Sama seperti login admin: token Turnstile diteruskan ke Supabase (Attack Protection CAPTCHA aktif di sana).
  const r = await authPublic(env, 'token?grant_type=password', { method: 'POST', body: JSON.stringify({ email, password, gotrue_meta_security: { captcha_token: captcha } }) });
  const x = (await r.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; user?: { id?: string }; error_code?: string };
  const uid = x.user?.id && UUID.test(x.user.id) ? x.user.id : null;
  if (x.error_code === 'captcha_failed') { await d.log(env, req, null, 'customer_login', 'auth', undefined, 'denied', 'captcha ditolak'); return d.json({ error: 'captcha' }, 400); }
  if (!r.ok || !x.access_token || !uid) {
    await d.log(env, req, null, 'customer_login', 'auth', undefined, 'failure', email);
    if (r.status === 429) return d.json({ error: 'rate_limited' }, 429);
    return d.json({ error: x.error_code === 'email_not_confirmed' ? 'not_verified' : 'invalid' }, 401);
  }
  const cs = await q<Cust>(env, d, `customers?auth_user_id=eq.${uid}&select=id,name,email,status&limit=1`);
  if (cs === null) return d.json({ error: 'server' }, 502);
  if (!cs[0]) { await d.log(env, req, uid, 'customer_login', 'auth', undefined, 'denied', 'bukan pelanggan'); return d.json({ error: 'invalid' }, 401); } // admin/akun lain: pesan sama dengan kredensial salah
  if (cs[0].status === 'pending_verification') { // token berhasil = email sudah terkonfirmasi di Auth
    await d.sb(env, `customers?id=eq.${cs[0].id}&status=eq.pending_verification`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ status: 'active', updated_at: new Date().toISOString() }) });
    cs[0].status = 'active';
  }
  if (cs[0].status !== 'active') { await d.log(env, req, uid, 'customer_login', 'auth', undefined, 'denied', `status=${cs[0].status}`); return d.json({ error: 'customer_inactive' }, 403); }
  await d.log(env, req, uid, 'customer_login', 'auth');
  return d.json({ access_token: x.access_token, expires_in: x.expires_in ?? 3600, customer: { name: cs[0].name, email: cs[0].email } });
}

async function recover(req: Request, env: Env, d: Deps): Promise<Response> {
  if (!d.sameOrigin(req, env)) return d.json({ error: 'forbidden' }, 403);
  if (await d.overLimit(env.RATE_LIMITER_REG, ip(req), 'crec', 5)) return d.json({ error: 'rate_limited' }, 429);
  const b = await readJson(req, 3000); if (!b) return d.json({ error: 'bad_json' }, 400);
  const email = d.clean(b.email, 150).toLowerCase(), token = d.clean(b['cf-turnstile-response'], 2048);
  if (!EMAIL.test(email)) return d.json({ error: 'invalid' }, 422);
  if (!token) return d.json({ error: 'captcha' }, 400);
  const cap = await d.verifyTurnstile(env, token, ip(req), new URL(originOf(req, env)).hostname.toLowerCase(), 'recover');
  if (cap === 'unavailable') return d.json({ error: 'captcha_unavailable' }, 503);
  if (cap !== 'ok') return d.json({ error: 'captcha' }, 400);
  const cs = await q<Row>(env, d, `customers?email=eq.${encodeURIComponent(email)}&status=in.(active,suspended)&select=id&limit=1`);
  if (cs && cs[0]) {
    const g = await genLink(env, { type: 'recovery', email });
    if (g.hash) await sendMail(env, email, 'Atur ulang kata sandi RUtusdev', 'Atur ulang kata sandi', 'Kami menerima permintaan mengatur ulang kata sandi akun portal Anda. Tautan berlaku singkat dan hanya sekali pakai.', 'Atur ulang kata sandi', `${originOf(req, env)}/portal/reset?h=${encodeURIComponent(g.hash)}`);
  }
  return d.json({ ok: true }); // jawaban sama untuk email terdaftar maupun tidak
}

async function reset(req: Request, env: Env, d: Deps): Promise<Response> {
  if (!d.sameOrigin(req, env)) return d.json({ error: 'forbidden' }, 403);
  if (await d.overLimit(env.RATE_LIMITER_CLOGIN, ip(req), 'creset', 8)) return d.json({ error: 'rate_limited' }, 429);
  const b = await readJson(req, 2000); if (!b) return d.json({ error: 'bad_json' }, 400);
  const hash = d.clean(b.token_hash, 200);
  if (!TOKEN_HASH.test(hash)) return d.json({ error: 'invalid' }, 422);
  if (!pwOk(b.password)) return d.json({ error: 'weak_password' }, 422); // dicek SEBELUM token dipakai agar tidak hangus
  const v = await authPublic(env, 'verify', { method: 'POST', body: JSON.stringify({ type: 'recovery', token_hash: hash }) }).catch(() => null);
  const x = v && v.ok ? ((await v.json().catch(() => ({}))) as { access_token?: string; user?: { id?: string } }) : null;
  if (!x?.access_token || !x.user?.id) return d.json({ error: 'invalid_or_expired' }, 400);
  // Hanya akun pelanggan yang boleh mengatur ulang lewat jalur ini (admin tidak).
  const cs = await q<Row>(env, d, `customers?auth_user_id=eq.${x.user.id}&select=id&limit=1`);
  if (!cs || !cs[0]) return d.json({ error: 'invalid_or_expired' }, 400);
  const p = await authPublic(env, 'user', { method: 'PUT', body: JSON.stringify({ password: b.password }) }, x.access_token);
  if (!p.ok) return d.json({ error: p.status === 422 ? 'weak_password' : 'server' }, p.status === 422 ? 422 : 502);
  await authPublic(env, 'logout?scope=global', { method: 'POST' }, x.access_token).catch(() => null); // cabut semua sesi lama
  await d.log(env, req, x.user.id, 'password_reset', 'customers');
  return d.json({ ok: true });
}

// ---------- tagihan, notifikasi, dan bukti bayar ----------
const rupiah = (n: unknown) => `Rp ${Number(n || 0).toLocaleString('id-ID')}`;
const post = async (env: Env, d: Deps, table: string, body: Row): Promise<Row | null> => {
  const r = await d.sb(env, table, { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(body) });
  return r.ok ? ((await r.json().catch(() => [])) as Row[])[0] ?? null : null;
};
const update = async (env: Env, d: Deps, path: string, body: Row): Promise<Row | null> => {
  const r = await d.sb(env, path, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(body) });
  return r.ok ? ((await r.json().catch(() => [])) as Row[])[0] ?? null : null;
};
// Langganan "pending" + tagihan pertama. Gagal = langganan dihapus lagi; pemanggil memulihkan status pesanan.
async function firstBill(env: Env, d: Deps, o: { id: string; customer_id: string; plan_id: string }, amount: number): Promise<{ subId: string; inv: Row } | null> {
  const s = await post(env, d, 'subscriptions', { customer_id: o.customer_id, plan_id: o.plan_id, order_id: o.id, amount_monthly: amount, status: 'pending' });
  if (!s) return null;
  for (let t = 0; t < 3; t++) {
    const inv = await post(env, d, 'billing_invoices', { customer_id: o.customer_id, subscription_id: s.id, invoice_no: invoiceNo(), amount, status: 'issued', due_at: new Date(Date.now() + INVOICE_DUE_DAYS * 864e5).toISOString() });
    if (inv) return { subId: s.id, inv };
  }
  await d.sb(env, `subscriptions?id=eq.${s.id}`, { method: 'DELETE' });
  return null;
}
// Notifikasi bersifat tambahan: kegagalan tidak boleh menggagalkan pesanan / unggahan.
async function notifyAdmin(env: Env, text: string): Promise<void> {
  const to = (env.NOTIFY_TO || '').split(',').map(s => s.trim()).filter(Boolean).slice(0, 5), hook = env.NOTIFY_WEBHOOK_URL || '';
  await Promise.allSettled([
    to.length ? brevoMail(env, { to, subject: text.slice(0, 90), html: `<p>${esc(text)}</p><p><a href="${esc(env.ALLOWED_ORIGIN || '')}/admin/">Buka panel admin</a></p>` }) : null,
    /^https:\/\//.test(hook) ? fetch(hook, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, content: text, event: 'billing' }), signal: AbortSignal.timeout(8000) }) : null,
  ]);
}
const payText = (inv: Row) => `Tagihan ${inv.invoice_no} sebesar ${rupiah(inv.amount)}. Transfer ke ${BANK.name} ${BANK.number} a.n. ${BANK.holder}, lalu konfirmasi lewat portal, WhatsApp, atau Telegram.`;

// Catat satu pembayaran; aktifkan / perpanjang langganan bila tagihan menjadi lunas.
async function recordPayment(env: Env, d: Deps, inv: Row, amt: number, ref: string | null, by: string): Promise<{ res: Response; ok: boolean; note?: string }> {
  const now = new Date(), id = inv.id as string, bad = (b: Row, s: number) => ({ ok: false, res: d.json(b, s) });
  if (['paid', 'void'].includes(inv.status)) return bad({ error: 'conflict', detail: inv.status === 'paid' ? 'Tagihan sudah lunas.' : 'Tagihan dibatalkan.' }, 409);
  const remaining = Number(inv.amount) - Number(inv.paid_amount);
  if (!(amt > 0)) return bad({ error: 'invalid', detail: 'Nominal pembayaran tidak valid' }, 422);
  if (amt > remaining) return bad({ error: 'exceeds', detail: `Nominal melebihi sisa tagihan (${remaining}).` }, 422);
  const pr = await d.sb(env, 'payments', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ invoice_id: id, provider: 'manual', external_reference: ref, amount: amt, recorded_by: by }) });
  if (pr.status === 409) return bad({ error: 'duplicate_reference', detail: 'Referensi pembayaran ini sudah dicatat (idempoten).' }, 409);
  if (!pr.ok) return bad({ error: 'db' }, 502);
  // Total dihitung ulang dari seluruh pembayaran terkonfirmasi (bukan dari angka lama) agar aman bila dua admin mencatat bersamaan.
  const ps = await q<Row>(env, d, `payments?invoice_id=eq.${id}&status=eq.confirmed&select=amount&limit=500`);
  const paid = (ps || []).reduce((a, x) => a + Number(x.amount), 0), full = paid >= Number(inv.amount);
  const upd = (await update(env, d, `billing_invoices?id=eq.${id}&status=not.in.(paid,void)`, { paid_amount: paid, status: full ? 'paid' : 'partially_paid', ...(full ? { paid_at: now.toISOString() } : {}) }));
  if (!upd) return bad({ error: 'conflict' }, 409);
  let activated = false;
  // Aktivasi/perpanjangan HANYA saat tagihan berpindah ke lunas (filter status=neq.paid di atas menjamin sekali saja).
  if (full && inv.subscription_id) {
    const s = (await q<Row>(env, d, `subscriptions?id=eq.${inv.subscription_id}&select=*&limit=1`))?.[0];
    // Langganan yang ditangguhkan OTOMATIS (cron, alasan diawali "otomatis:") aktif kembali saat tagihan lunas; penangguhan manual admin tidak.
    const autoSus = s?.status === 'suspended' && typeof s.suspended_reason === 'string' && s.suspended_reason.startsWith(AUTO);
    if (s && (['pending', 'active', 'past_due', 'trialing'].includes(s.status) || autoSus)) {
      let ps2: Date, pe2: Date;
      const invEnd = inv.period_end ? new Date(`${inv.period_end}T00:00:00Z`) : null, invStart = inv.period_start ? new Date(`${inv.period_start}T00:00:00Z`) : null;
      if (s.status === 'pending' || !s.period_end || !invEnd || invEnd <= now) { ps2 = now; pe2 = addMonths(now, 1); await update(env, d, `billing_invoices?id=eq.${id}`, { period_start: ymd(ps2), period_end: ymd(pe2) }); } // tagihan pertama atau periode sudah lewat: mulai bulan baru dari sekarang
      else { pe2 = new Date(Math.max(new Date(s.period_end).getTime(), invEnd.getTime())); ps2 = invStart && invStart > new Date(s.period_start || 0) ? invStart : new Date(s.period_start || now); }
      await update(env, d, `subscriptions?id=eq.${s.id}`, { status: 'active', suspended_reason: null, suspended_at: null, period_start: ps2.toISOString(), period_end: pe2.toISOString(), next_billing_at: pe2.toISOString() });
      if (s.order_id) await update(env, d, `orders?id=eq.${s.order_id}&status=eq.awaiting_payment`, { status: 'paid' });
      activated = true;
    }
  }
  // Lunas lewat jalur apa pun: bukti yang masih menunggu ikut ditutup.
  if (full) await update(env, d, `payment_proofs?invoice_id=eq.${id}&status=eq.pending`, { status: 'accepted', reviewed_by: by, reviewed_at: now.toISOString() });
  return { ok: true, note: `Rp${amt}${ref ? ' ref=' + ref : ''}${full ? ' lunas' : ' sebagian'}${activated ? ' → langganan aktif' : ''}`,
    res: d.json({ ok: true, status: full ? 'paid' : 'partially_paid', paid_amount: paid, activated }) };
}

// Unggah bukti transfer. Tagihan harus milik pelanggan ini; jenis berkas diperiksa dari isinya.
async function uploadProof(req: Request, env: Env, d: Deps, c: Cust, authId: string, invId: string): Promise<Response> {
  if (await d.overLimit(env.RATE_LIMITER_REG, ip(req), 'cproof', 5)) return d.json({ error: 'rate_limited' }, 429);
  if (Number(req.headers.get('Content-Length') || 0) > PROOF_MAX_BYTES + 20000) return d.json({ error: 'file_size' }, 413);
  const found = await q<Row>(env, d, `billing_invoices?id=eq.${invId}&customer_id=eq.${c.id}&select=id,invoice_no,amount,status&limit=1`);
  if (!found) return d.json({ error: 'server' }, 502);
  const inv = found[0];
  if (!inv) return d.json({ error: 'not_found' }, 404);
  if (!['issued', 'partially_paid', 'overdue'].includes(inv.status)) return d.json({ error: 'not_payable' }, 409);
  const prev = await q<Row>(env, d, `payment_proofs?invoice_id=eq.${invId}&select=status&limit=20`);
  if (!prev) return d.json({ error: 'server' }, 502);
  if (prev.some(p => p.status === 'pending')) return d.json({ error: 'proof_pending' }, 409);
  if (prev.length >= 10) return d.json({ error: 'too_many_proofs' }, 429);
  const form = await req.formData().catch(() => null), file = form?.get('file') as unknown as File | null, sender = d.clean(form?.get('sender'), 120);
  if (!file || typeof file === 'string' || !sender) return d.json({ error: 'invalid' }, 422);
  if (!file.size || file.size > PROOF_MAX_BYTES) return d.json({ error: 'file_size' }, 413);
  const buf = await file.arrayBuffer(), b = new Uint8Array(buf.slice(0, 12)), is = (...x: number[]) => x.every((v, n) => b[n] === v);
  const type = is(0x89, 0x50, 0x4e, 0x47) ? ['png', 'image/png'] : is(0xff, 0xd8, 0xff) ? ['jpg', 'image/jpeg'] : is(0x25, 0x50, 0x44, 0x46) ? ['pdf', 'application/pdf']
    : is(0x52, 0x49, 0x46, 0x46) && b[8] === 0x57 && b[9] === 0x45 ? ['webp', 'image/webp'] : null;
  if (!type) return d.json({ error: 'file_type' }, 415);
  const key = `proofs/${invId}/${crypto.randomUUID()}.${type[0]}`; // awalan proofs/ tidak dilayani rute publik /media/
  await env.MEDIA.put(key, buf, { httpMetadata: { contentType: type[1] } });
  const row = await post(env, d, 'payment_proofs', { invoice_id: invId, customer_id: c.id, object_key: key, mime: type[1], sender_name: sender });
  if (!row) { await env.MEDIA.delete(key); return d.json({ error: 'server' }, 502); }
  await d.log(env, req, authId, 'upload', 'payment_proofs', row.id);
  await notifyAdmin(env, `Bukti bayar baru untuk ${inv.invoice_no} (${rupiah(inv.amount)}) dari ${c.name}, pengirim ${sender}.`);
  return d.json({ ok: true }, 201);
}

// Pelanggan membatalkan pesanan yang belum ada pembayaran maupun bukti menunggu.
async function cancelOrder(req: Request, env: Env, d: Deps, c: Cust, authId: string, orderId: string): Promise<Response> {
  const o = (await q<Row>(env, d, `orders?id=eq.${orderId}&customer_id=eq.${c.id}&select=id,status&limit=1`))?.[0];
  if (!o) return d.json({ error: 'not_found' }, 404);
  if (!['pending_review', 'awaiting_payment'].includes(o.status)) return d.json({ error: 'cannot_cancel' }, 409);
  const subs = await q<Row>(env, d, `subscriptions?order_id=eq.${orderId}&select=id,status&limit=5`);
  if (!subs || subs.some(s => s.status !== 'pending')) return d.json({ error: 'cannot_cancel' }, 409);
  const ids = subs.map(s => s.id).join(',');
  if (ids) {
    const invs = await q<Row>(env, d, `billing_invoices?subscription_id=in.(${ids})&select=id,paid_amount,proofs:payment_proofs(status)&limit=20`);
    if (!invs || invs.some(i => Number(i.paid_amount) > 0 || (i.proofs as Row[]).some(p => p.status === 'pending'))) return d.json({ error: 'cannot_cancel' }, 409);
  }
  if (!(await update(env, d, `orders?id=eq.${orderId}&status=eq.${o.status}`, { status: 'cancelled' }))) return d.json({ error: 'cannot_cancel' }, 409);
  if (ids) {
    await update(env, d, `billing_invoices?subscription_id=in.(${ids})&paid_amount=eq.0`, { status: 'void' });
    await update(env, d, `subscriptions?id=in.(${ids})&status=eq.pending`, { status: 'cancelled' });
  }
  await d.log(env, req, authId, 'cancel', 'orders', orderId);
  return d.json({ ok: true });
}

// ---------- API pelanggan ----------
const OPEN_SUB = ['pending', 'trialing', 'active', 'past_due'];
export async function customerApi(req: Request, env: Env, parts: string[], d: Deps): Promise<Response> {
  const [what, sub] = parts, M = req.method;
  if (what === 'register' && M === 'POST') return register(req, env, d);
  if (what === 'resend' && M === 'POST') return resend(req, env, d);
  if (what === 'verify' && M === 'POST') return verify(req, env, d);
  if (what === 'login' && M === 'POST') return login(req, env, d);
  if (what === 'recover' && M === 'POST') return recover(req, env, d);
  if (what === 'reset' && M === 'POST') return reset(req, env, d);
  if (what === 'plans' && M === 'GET') {
    if (await d.overLimit(env.RATE_LIMITER_CUSTOMER, ip(req), 'capi', 120)) return d.json({ error: 'rate_limited' }, 429);
    await syncCatalogPlans(env, d);
    const rows = await q(env, d, 'plans?is_active=eq.true&select=id,code,name,category,description,price_monthly,limits&order=sort_order.asc');
    return rows ? d.json(rows, 200, { 'Cache-Control': 'public, max-age=60' }) : d.json({ error: 'server' }, 502);
  }

  const a = await custAuth(req, env, d); if (a instanceof Response) return a;
  const { c, authId } = a;
  if (M !== 'GET' && !d.sameOrigin(req, env)) return d.json({ error: 'forbidden' }, 403);

  if (what === 'logout' && M === 'POST') {
    const t = (req.headers.get('Authorization') || '').replace(/^Bearer /, '');
    await authPublic(env, 'logout', { method: 'POST' }, t).catch(() => null);
    return d.json({ ok: true });
  }
  if (what === 'me' && M === 'GET') return d.json({ id: c.id, name: c.name, email: c.email, whatsapp: c.whatsapp, status: c.status });

  if (what === 'orders' && M === 'GET') {
    const r = await q(env, d, `orders?customer_id=eq.${c.id}&select=id,status,amount,requested_at,notes,admin_notes,plan:plans(code,name)&order=created_at.desc&limit=50`);
    return r ? d.json(r) : d.json({ error: 'server' }, 502);
  }
  if (what === 'orders' && M === 'POST' && !sub) {
    const b = await readJson(req, 3000); if (!b) return d.json({ error: 'bad_json' }, 400);
    const planId = d.clean(b.plan_id, 40); if (!UUID.test(planId)) return d.json({ error: 'invalid' }, 422);
    // Browser hanya mengirim plan_id (+ catatan). Harga dibaca dari tabel plans; status awal selalu pending_review.
    await syncCatalogPlans(env, d);
    const plan = await q<Row>(env, d, `plans?id=eq.${planId}&is_active=eq.true&select=id,name,price_monthly,limits&limit=1`);
    if (plan === null) return d.json({ error: 'server' }, 502);
    if (!plan[0]) return d.json({ error: 'plan_unavailable' }, 404);
    const [open, subs] = await Promise.all([
      q<Row>(env, d, `orders?customer_id=eq.${c.id}&status=in.(pending_review,awaiting_payment)&select=id,plan_id&limit=10`),
      q<Row>(env, d, `subscriptions?customer_id=eq.${c.id}&plan_id=eq.${planId}&status=in.(${OPEN_SUB.join(',')})&select=id&limit=1`)]);
    if (!open || !subs) return d.json({ error: 'server' }, 502);
    if (subs.length) return d.json({ error: 'already_subscribed' }, 409);
    if (open.some(o => o.plan_id === planId)) return d.json({ error: 'duplicate_order' }, 409);
    if (open.length >= 5) return d.json({ error: 'too_many_open' }, 429);
    const r = await d.sb(env, 'orders', { method: 'POST', headers: { Prefer: 'return=representation' },
      body: JSON.stringify({ customer_id: c.id, plan_id: planId, amount: plan[0].price_monthly, status: 'pending_review', notes: d.clean(b.notes, 1000) || null }) });
    const o = r.ok ? ((await r.json().catch(() => [])) as Row[])[0] : null;
    if (!o) return d.json({ error: 'server' }, 502);
    await d.log(env, req, authId, 'create', 'orders', o.id);
    // Harga pasti: tagihan langsung terbit. Bila gagal, pesanan tetap menunggu tinjauan admin.
    let invoiceId: string | null = null, status = o.status as string;
    if (!needsReview(plan[0])) {
      const claimed = await update(env, d, `orders?id=eq.${o.id}&status=eq.pending_review`, { status: 'awaiting_payment' });
      const bill = claimed ? await firstBill(env, d, { id: o.id, customer_id: c.id, plan_id: planId }, Number(o.amount)) : null;
      if (bill) {
        invoiceId = bill.inv.id; status = 'awaiting_payment';
        await sendMail(env, c.email, `Tagihan ${bill.inv.invoice_no}`, 'Pesanan diterima, silakan bayar', payText(bill.inv), 'Lihat tagihan', `${originOf(req, env)}/portal/tagihan`);
      } else if (claimed) await update(env, d, `orders?id=eq.${o.id}`, { status: 'pending_review' });
    }
    await notifyAdmin(env, `Pesanan baru: ${c.name} memesan ${plan[0].name} (${invoiceId ? 'menunggu pembayaran' : 'perlu ditinjau'}).`);
    return d.json({ order: { id: o.id, status, amount: o.amount, plan: plan[0].name }, invoice_id: invoiceId }, 201);
  }
  if (what === 'orders' && M === 'POST' && UUID.test(sub) && parts[2] === 'cancel') return cancelOrder(req, env, d, c, authId, sub);
  if (what === 'proofs' && M === 'POST' && UUID.test(sub || '')) return uploadProof(req, env, d, c, authId, sub);
  if (what === 'subscription' && M === 'GET') {
    const r = await q(env, d, `subscriptions?customer_id=eq.${c.id}&select=id,status,amount_monthly,period_start,period_end,next_billing_at,cancel_at_period_end,suspended_reason,plan:plans(code,name,limits)&order=created_at.desc&limit=20`);
    return r ? d.json(r) : d.json({ error: 'server' }, 502);
  }
  if (what === 'invoices' && M === 'GET') {
    const r = await q(env, d, `billing_invoices?customer_id=eq.${c.id}&select=id,invoice_no,period_start,period_end,amount,paid_amount,status,due_at,paid_at,created_at,proofs:payment_proofs(status,admin_note,created_at)&order=created_at.desc&limit=100`);
    return r ? d.json(r.map(shapeInvoice)) : d.json({ error: 'server' }, 502);
  }
  if (what === 'usage' && M === 'GET') {
    const m = new URL(req.url).searchParams.get('month') || jktMonth();
    if (!MONTH.test(m)) return d.json({ error: 'invalid' }, 422);
    const since = ymd(addMonths(new Date(`${jktMonth()}-01T00:00:00Z`), -11));
    const [rows, subs] = await Promise.all([
      q(env, d, `usage_monthly?customer_id=eq.${c.id}&period_month=gte.${since}&select=period_month,metric_key,quantity,unit,source,updated_at&order=period_month.desc&limit=200`),
      q<Row>(env, d, `subscriptions?customer_id=eq.${c.id}&status=in.(active,past_due,trialing)&select=plan:plans(name,limits)&limit=5`)]);
    if (!rows || !subs) return d.json({ error: 'server' }, 502);
    return d.json({ month: m, rows, limits: subs[0]?.plan?.limits ?? {}, plan: subs[0]?.plan?.name ?? null, sync_note: 'Hanya metrik yang dapat diatribusikan ke akun Anda yang ditampilkan.' });
  }
  return d.json({ error: 'not_found' }, 404);
}

// ================= ADMIN =================
// Dipanggil dari adminHandle setelah autentikasi, MFA, dan pemeriksaan hak akses grup "billing" (rwd: admin, r: viewer).
export const BILLING_TABLES = new Set(['billing_summary', 'plans', 'customers', 'orders', 'subscriptions', 'billing_invoices', 'payment_proofs', 'usage', 'billing_run']);
const PER = 20;
async function list(env: Env, d: Deps, url: URL, path: string): Promise<Response> {
  const n = Math.floor(Number(url.searchParams.get('page'))), page = n >= 1 ? Math.min(n, 100000) : 1;
  const r = await d.sb(env, `${path}&limit=${PER}&offset=${(page - 1) * PER}`, { headers: { Prefer: 'count=exact' } });
  const rows = r.ok ? await r.json().catch(() => []) : [];
  const m = /\/(\d+)$/.exec(r.headers.get('Content-Range') || '');
  if (!r.ok && r.status !== 416) return d.json({ error: 'db', detail: 'Jalankan migration supabase/migrations/20261128_001_customer_portal_billing.sql' }, 500);
  return d.json({ rows: Array.isArray(rows) ? rows : [], total: m ? Number(m[1]) : 0, page, per: PER });
}
const eqEnum = (url: URL, key: string, allowed: string[]) => { const v = url.searchParams.get(key) || ''; return allowed.includes(v) ? `&${key}=eq.${v}` : ''; };
const eqId = (url: URL, key: string) => { const v = url.searchParams.get(key) || ''; return UUID.test(v) ? `&${key}=eq.${v}` : ''; };

function cleanLimits(x: unknown): Record<string, number | boolean> | null {
  if (x == null) return {};
  if (typeof x !== 'object' || Array.isArray(x)) return null;
  const out: Record<string, number | boolean> = {};
  for (const [k, v] of Object.entries(x as Row)) {
    if (LIMIT_FLAGS.includes(k)) { if (typeof v !== 'boolean') return null; if (v) out[k] = true; }
    else if (METRIC_KEYS.includes(k)) { if (typeof v !== 'number' || !isFinite(v) || v < 0) return null; out[k] = v; }
    else return null;
  }
  return out;
}

type UsageCustomer = { customer_id: string; name: string; email: string; plan: string; metrics: Row[]; max_pct: number };
// Pemakaian bulan tertentu per pelanggan berlangganan, dibandingkan dengan batas paket (plans.limits).
async function usageSummary(env: Env, d: Deps, month: string): Promise<{ customers: UsageCustomer[] } | null> {
  const [rows, subs] = await Promise.all([
    q<Row>(env, d, `usage_monthly?period_month=eq.${month}-01&select=customer_id,metric_key,quantity,unit,source,updated_at&limit=1000`),
    q<Row>(env, d, `subscriptions?status=in.(active,past_due,trialing)&select=customer_id,plan:plans(name,limits),customer:customers(name,email)&limit=1000`)]);
  if (!rows || !subs) return null;
  const by = new Map<string, UsageCustomer>();
  for (const s of subs) {
    if (by.has(s.customer_id)) continue;
    by.set(s.customer_id, { customer_id: s.customer_id, name: s.customer?.name || '', email: s.customer?.email || '', plan: s.plan?.name || '', metrics: [], max_pct: 0 });
    (by.get(s.customer_id) as any)._limits = s.plan?.limits || {};
  }
  for (const u of rows) {
    const e = by.get(u.customer_id); if (!e) continue; // pemakaian pelanggan tanpa langganan aktif tidak ditampilkan di ringkasan
    const lim = Number(((e as any)._limits || {})[u.metric_key]) || 0, qty = Number(u.quantity) || 0, pct = lim > 0 ? Math.round(1000 * qty / lim) / 10 : null;
    e.metrics.push({ metric_key: u.metric_key, quantity: qty, unit: u.unit, source: u.source, updated_at: u.updated_at, limit: lim || null, pct });
    if (pct !== null && pct > e.max_pct) e.max_pct = pct;
  }
  const customers = [...by.values()].map(({ ...e }) => { delete (e as any)._limits; return e; }).sort((a, b) => b.max_pct - a.max_pct);
  return { customers };
}

export async function billingAdmin(req: Request, env: Env, d: Deps, me: { id: string }, table: string, id: string | undefined, action: string | undefined): Promise<Response> {
  const M = req.method, url = new URL(req.url), now = new Date();
  const audit = (act: string, ent: string, eid?: string, detail?: string, res: 'success' | 'failure' = 'success') => d.log(env, req, me.id, act, ent, eid, res, detail);
  const patch = (path: string, body: Row) => d.sb(env, path, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(body) });
  const first = async (r: Response): Promise<Row | null> => { const x = r.ok ? await r.json().catch(() => []) : []; return Array.isArray(x) && x[0] ? x[0] : null; };
  const note = (b: Row | null, min = 0) => { const n = d.clean(b?.note, 300); return n.length >= min ? n : null; };

  if (table === 'billing_run') { // jalankan siklus langganan sekarang (sama dengan cron harian); admin saja
    if (M !== 'POST') return d.json({ error: 'method' }, 405);
    const res = await runBilling(env, d.sb);
    await audit('run', 'billing', undefined, JSON.stringify({ ...res, errors: res.errors.slice(0, 3) }).slice(0, 280), res.errors.length ? 'failure' : 'success');
    return d.json(res);
  }

  if (table === 'billing_summary' && M === 'GET') {
    const [k, u] = await Promise.all([q<Row>(env, d, 'billing_kpi?select=*&limit=1'), usageSummary(env, d, jktMonth())]);
    if (!k || !k[0]) return d.json({ error: 'db', detail: 'Jalankan migration supabase/migrations/20261128_001_customer_portal_billing.sql' }, 500);
    const near: Row[] = [];
    for (const c of u?.customers || []) for (const m of c.metrics) if (m.pct !== null && m.pct >= 70) near.push({ customer: c.name || c.email, plan: c.plan, metric_key: m.metric_key, pct: m.pct });
    near.sort((a, b) => b.pct - a.pct);
    const kp = k[0];
    return d.json({ ...kp, mrr: Number(kp.mrr), unpaid_amount: Number(kp.unpaid_amount), overdue_amount: Number(kp.overdue_amount),
      near_limit_70: near.filter(x => x.pct >= 70).length, near_limit_85: near.filter(x => x.pct >= 85).length, near_limit: near.slice(0, 10), month: jktMonth() });
  }

  if (table === 'plans') {
    if (M === 'GET') { await syncCatalogPlans(env, d); return list(env, d, url, 'plans?select=*&order=sort_order.asc'); }
    if (M !== 'POST' && M !== 'PATCH') return d.json({ error: 'method' }, 405);
    if (M === 'PATCH' && !id) return d.json({ error: 'bad_id' }, 400);
    const b = await readJson(req, 6000); if (!b) return d.json({ error: 'bad_json' }, 400);
    const o: Row = {};
    if (M === 'POST' || 'code' in b) { const code = d.clean(b.code, 40).toUpperCase(); if (!/^[A-Z0-9][A-Z0-9-]{1,39}$/.test(code)) return d.json({ error: 'invalid', detail: 'Kode: huruf besar, angka, tanda minus' }, 400); o.code = code; }
    if (M === 'POST' || 'name' in b) { o.name = d.clean(b.name, 80); if (!o.name) return d.json({ error: 'invalid', detail: 'Nama wajib diisi' }, 400); }
    if (M === 'POST' || 'category' in b) { o.category = d.clean(b.category, 30).toLowerCase(); if (!/^[a-z0-9-]{1,30}$/.test(o.category)) return d.json({ error: 'invalid', detail: 'Kategori: huruf kecil, angka, minus' }, 400); }
    if ('description' in b) o.description = d.clean(b.description, 1000) || null;
    if (M === 'POST' || 'price_monthly' in b) { const p = int(b.price_monthly); if (!(p >= 0 && p <= 1e9)) return d.json({ error: 'invalid', detail: 'Harga bulanan harus bilangan bulat rupiah ≥ 0' }, 400); o.price_monthly = p; }
    if ('is_active' in b) o.is_active = b.is_active === true;
    if ('sort_order' in b) { const s = int(b.sort_order); o.sort_order = Number.isFinite(s) ? s : 0; }
    if ('limits' in b) { const l = cleanLimits(b.limits); if (!l) return d.json({ error: 'invalid', detail: 'Batas tidak valid (kunci/angka)' }, 400); o.limits = l; }
    let before: Row | null = null;
    if (M === 'PATCH') before = (await q<Row>(env, d, `plans?id=eq.${id}&select=price_monthly&limit=1`))?.[0] ?? null;
    const r = M === 'POST' ? await d.sb(env, 'plans', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(o) }) : await patch(`plans?id=eq.${id}`, o);
    if (!r.ok) { await audit(M === 'POST' ? 'create' : 'update', 'plans', id, `db ${r.status}`, 'failure'); return d.json({ error: 'db', detail: r.status === 409 ? 'Kode paket sudah dipakai' : (await r.text()).slice(0, 200) }, 400); }
    const saved = await first(r);
    // Perubahan harga dicatat di log audit. Pesanan & langganan lama tetap memakai snapshot (orders.amount / subscriptions.amount_monthly).
    await audit(M === 'POST' ? 'create' : 'update', 'plans', saved?.id || id, before && 'price_monthly' in o && before.price_monthly !== o.price_monthly ? `harga ${before.price_monthly} → ${o.price_monthly}` : undefined);
    return d.json(saved ? [saved] : [], M === 'POST' ? 201 : 200);
  }

  if (table === 'customers') {
    if (M === 'GET') {
      const s = d.clean(url.searchParams.get('q'), 60).replace(/[^\p{L}\p{N}@.\- _+]/gu, '');
      return list(env, d, url, `customers?select=id,name,email,whatsapp,status,created_at${s ? `&or=(name.ilike.*${encodeURIComponent(s)}*,email.ilike.*${encodeURIComponent(s)}*)` : ''}${eqEnum(url, 'status', ['pending_verification', 'active', 'suspended', 'closed'])}&order=created_at.desc`);
    }
    if (M === 'PATCH' && id) {
      const b = await readJson(req, 1000); const st = d.clean(b?.status, 30);
      if (!['active', 'suspended', 'closed'].includes(st)) return d.json({ error: 'invalid' }, 422);
      const r = await patch(`customers?id=eq.${id}`, { status: st, updated_at: now.toISOString() });
      const row = await first(r); if (!row) return d.json({ error: 'not_found' }, 404);
      await audit('update', 'customers', id, `status=${st}`);
      return d.json([row]);
    }
    return d.json({ error: 'method' }, 405);
  }

  if (table === 'orders') {
    if (M === 'GET' && !id) return list(env, d, url, `orders?select=*,customer:customers(name,email),plan:plans(code,name)${eqEnum(url, 'status', ['pending_review', 'awaiting_payment', 'paid', 'approved', 'rejected', 'cancelled'])}${eqId(url, 'customer_id')}&order=created_at.desc`);
    if (M === 'POST' && id && (action === 'approve' || action === 'reject')) {
      const b = await readJson(req, 2000) ?? {};
      const o = (await q<Row>(env, d, `orders?id=eq.${id}&select=*,plan:plans(name,limits)&limit=1`))?.[0];
      if (!o) return d.json({ error: 'not_found' }, 404);
      if (action === 'reject') {
        const r = await first(await patch(`orders?id=eq.${id}&status=eq.pending_review`, { status: 'rejected', admin_notes: d.clean(b.note, 300) || null }));
        if (!r) return d.json({ error: 'conflict', detail: 'Pesanan sudah diproses.' }, 409);
        await audit('reject', 'orders', id, note(b) || undefined);
        return d.json({ ok: true });
      }
      const quote = !!o.plan?.limits?.quote_only;
      const amount = b.amount === undefined ? Number(o.amount) : int(b.amount);
      if (!(amount >= 0 && amount <= 1e9)) return d.json({ error: 'invalid', detail: 'Nominal tidak valid' }, 422);
      if (quote && !(amount > 0)) return d.json({ error: 'amount_required', detail: 'Paket ini berharga khusus: isi nominal bulanan yang disepakati.' }, 422);
      // Klaim pesanan lebih dulu (status harus masih pending_review) agar persetujuan ganda tidak membuat langganan/tagihan ganda.
      const claimed = await first(await patch(`orders?id=eq.${id}&status=eq.pending_review`, { status: amount === 0 ? 'approved' : 'awaiting_payment', amount, admin_notes: d.clean(b.note, 300) || null }));
      if (!claimed) return d.json({ error: 'conflict', detail: 'Pesanan sudah diproses.' }, 409);
      const free = amount === 0, periodEnd = addMonths(now, 1);
      let subId: string | null = null, invId: string | null = null;
      if (free) subId = (await post(env, d, 'subscriptions', { customer_id: o.customer_id, plan_id: o.plan_id, order_id: id, amount_monthly: 0, status: 'active', period_start: now.toISOString(), period_end: periodEnd.toISOString(), next_billing_at: periodEnd.toISOString() }))?.id ?? null;
      else {
        const bill = await firstBill(env, d, { id, customer_id: o.customer_id, plan_id: o.plan_id }, amount);
        if (bill) {
          subId = bill.subId; invId = bill.inv.id;
          const cu = (await q<Row>(env, d, `customers?id=eq.${o.customer_id}&select=email&limit=1`))?.[0];
          if (cu) await sendMail(env, cu.email, `Tagihan ${bill.inv.invoice_no}`, 'Pesanan disetujui, silakan bayar', payText(bill.inv), 'Lihat tagihan', `${originOf(req, env)}/portal/tagihan`);
        }
      }
      if (!subId) { await patch(`orders?id=eq.${id}`, { status: 'pending_review' }); return d.json({ error: 'db' }, 502); }
      await audit('approve', 'orders', id, `amount=${amount}${free ? ' gratis→aktif' : ''}`);
      return d.json({ ok: true, subscription_id: subId, invoice_id: invId }, 201);
    }
    return d.json({ error: 'method' }, 405);
  }

  if (table === 'subscriptions') {
    if (M === 'GET' && !id) return list(env, d, url, `subscriptions?select=*,customer:customers(name,email),plan:plans(code,name)${eqEnum(url, 'status', ['pending', 'trialing', 'active', 'past_due', 'suspended', 'cancelled', 'expired'])}${eqId(url, 'customer_id')}&order=created_at.desc`);
    if (M !== 'POST' || !id || !action) return d.json({ error: 'method' }, 405);
    const s = (await q<Row>(env, d, `subscriptions?id=eq.${id}&select=*&limit=1`))?.[0];
    if (!s) return d.json({ error: 'not_found' }, 404);
    const b = await readJson(req, 2000) ?? {};
    if (action === 'activate') { // aktivasi manual (mis. pembayaran sudah diverifikasi di luar sistem): wajib catatan untuk audit
      const n = note(b, 3); if (!n) return d.json({ error: 'note_required', detail: 'Isi catatan alasan aktivasi (min. 3 karakter).' }, 422);
      if (!['pending', 'suspended', 'past_due'].includes(s.status)) return d.json({ error: 'conflict', detail: `Status ${s.status} tidak bisa diaktifkan.` }, 409);
      const stale = !s.period_end || new Date(s.period_end) <= now, ps = stale ? now : new Date(s.period_start), pe = stale ? addMonths(now, 1) : new Date(s.period_end);
      const r = await first(await patch(`subscriptions?id=eq.${id}&status=eq.${s.status}`, { status: 'active', suspended_reason: null, suspended_at: null, period_start: ps.toISOString(), period_end: pe.toISOString(), next_billing_at: pe.toISOString() }));
      if (!r) return d.json({ error: 'conflict' }, 409);
      if (s.order_id) await patch(`orders?id=eq.${s.order_id}&status=eq.awaiting_payment`, { status: 'approved' });
      await audit('activate', 'subscriptions', id, n);
      return d.json({ ok: true });
    }
    if (action === 'suspend') {
      const n = note(b, 3); if (!n) return d.json({ error: 'note_required', detail: 'Isi alasan penangguhan (min. 3 karakter).' }, 422);
      if (!['pending', 'active', 'past_due'].includes(s.status)) return d.json({ error: 'conflict', detail: `Status ${s.status} tidak bisa ditangguhkan.` }, 409);
      const r = await first(await patch(`subscriptions?id=eq.${id}&status=eq.${s.status}`, { status: 'suspended', suspended_reason: n, suspended_at: now.toISOString() }));
      if (!r) return d.json({ error: 'conflict' }, 409);
      await audit('suspend', 'subscriptions', id, n);
      return d.json({ ok: true });
    }
    if (action === 'cancel') { // default: berhenti di akhir periode; immediate=true menghentikan sekarang
      if (['cancelled', 'expired'].includes(s.status)) return d.json({ error: 'conflict' }, 409);
      const imm = b.immediate === true;
      const r = await first(await patch(`subscriptions?id=eq.${id}`, imm ? { status: 'cancelled', next_billing_at: null } : { cancel_at_period_end: true }));
      if (!r) return d.json({ error: 'db' }, 502);
      await audit('cancel', 'subscriptions', id, imm ? 'segera' : 'akhir periode');
      return d.json({ ok: true });
    }
    if (action === 'renew-invoice') { // perpanjangan bulanan manual: tagihan periode berikutnya
      if (!['active', 'past_due'].includes(s.status) || !s.period_end) return d.json({ error: 'conflict', detail: 'Hanya langganan aktif yang bisa ditagih perpanjangan.' }, 409);
      if (s.cancel_at_period_end) return d.json({ error: 'conflict', detail: 'Langganan dijadwalkan berhenti di akhir periode.' }, 409);
      const open = await q<Row>(env, d, `billing_invoices?subscription_id=eq.${id}&status=in.(issued,partially_paid,overdue)&select=id&limit=1`);
      if (!open) return d.json({ error: 'db' }, 502);
      if (open.length) return d.json({ error: 'conflict', detail: 'Masih ada tagihan yang belum lunas untuk langganan ini.' }, 409);
      const ps = new Date(s.period_end), pe = addMonths(ps, 1);
      let inv: Row | null = null;
      for (let t = 0; t < 3 && !inv; t++) inv = await first(await d.sb(env, 'billing_invoices', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({
        customer_id: s.customer_id, subscription_id: id, invoice_no: invoiceNo(), period_start: ymd(ps), period_end: ymd(pe), amount: s.amount_monthly,
        status: 'issued', due_at: (ps > now ? ps : new Date(now.getTime() + 7 * 864e5)).toISOString() }) }));
      if (!inv) return d.json({ error: 'db' }, 502);
      await audit('create', 'billing_invoices', inv.id, `perpanjangan ${ymd(ps)}`);
      return d.json({ ok: true, invoice_id: inv.id }, 201);
    }
    return d.json({ error: 'not_found' }, 404);
  }

  if (table === 'billing_invoices') {
    if (M === 'GET' && !id) {
      const st = url.searchParams.get('status') || '';
      const filter = st === 'overdue' ? `&status=in.(issued,partially_paid,overdue)&due_at=lt.${now.toISOString()}` : eqEnum(url, 'status', ['draft', 'issued', 'partially_paid', 'paid', 'void']);
      const res = await list(env, d, url, `billing_invoices?select=*,customer:customers(name,email)${filter}${eqId(url, 'customer_id')}&order=created_at.desc`);
      if (!res.ok) return res;
      const x = (await res.json()) as { rows: Row[] }; return d.json({ ...x, rows: x.rows.map(shapeInvoice) });
    }
    if (M !== 'POST' || !id || !action) return d.json({ error: 'method' }, 405);
    const inv = (await q<Row>(env, d, `billing_invoices?id=eq.${id}&select=*&limit=1`))?.[0];
    if (!inv) return d.json({ error: 'not_found' }, 404);
    const b = await readJson(req, 2000) ?? {};
    if (action === 'void') {
      if (!['draft', 'issued'].includes(inv.status) || Number(inv.paid_amount) > 0) return d.json({ error: 'conflict', detail: 'Hanya tagihan yang belum ada pembayaran yang bisa dibatalkan.' }, 409);
      const r = await first(await patch(`billing_invoices?id=eq.${id}&status=eq.${inv.status}&paid_amount=eq.0`, { status: 'void' }));
      if (!r) return d.json({ error: 'conflict' }, 409);
      await audit('void', 'billing_invoices', id, note(b) || undefined);
      return d.json({ ok: true });
    }
    if (action === 'pay') {
      const out = await recordPayment(env, d, inv, int(b.amount), d.clean(b.reference, 80) || null, me.id);
      if (out.ok) await audit('pay', 'billing_invoices', id, out.note);
      return out.res;
    }
    return d.json({ error: 'not_found' }, 404);
  }

  if (table === 'payment_proofs') {
    if (M === 'GET' && !id) {
      const res = await list(env, d, url, `payment_proofs?select=*,customer:customers(name,email,whatsapp),invoice:billing_invoices(invoice_no,amount,paid_amount,status)${eqEnum(url, 'status', ['pending', 'accepted', 'rejected'])}&order=created_at.desc`);
      return res.ok ? res : d.json({ error: 'db', detail: 'Jalankan migration supabase/migrations/20261201_001_payment_proofs.sql' }, 500);
    }
    if (!id || !action) return d.json({ error: 'method' }, 405);
    const p = (await q<Row>(env, d, `payment_proofs?id=eq.${id}&select=*,customer:customers(email),invoice:billing_invoices(*)&limit=1`))?.[0];
    if (!p) return d.json({ error: 'not_found' }, 404);
    if (M === 'GET' && action === 'file') {
      const o = await env.MEDIA.get(p.object_key);
      if (!o) return d.json({ error: 'not_found' }, 404);
      return new Response(o.body, { headers: { 'Content-Type': p.mime, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
    }
    if (M !== 'POST' || !['accept', 'reject'].includes(action)) return d.json({ error: 'method' }, 405);
    const b = await readJson(req, 2000) ?? {}, accept = action === 'accept', why = d.clean(b.note, 300);
    if (!accept && why.length < 3) return d.json({ error: 'note_required', detail: 'Isi alasan penolakan (min. 3 karakter).' }, 422);
    // Klaim dulu agar dua admin tidak memproses bukti yang sama.
    const claimed = await update(env, d, `payment_proofs?id=eq.${id}&status=eq.pending`, { status: accept ? 'accepted' : 'rejected', admin_note: why || null, reviewed_by: me.id, reviewed_at: now.toISOString() });
    if (!claimed) return d.json({ error: 'conflict', detail: 'Bukti sudah diproses.' }, 409);
    let res = d.json({ ok: true }), detail = why;
    if (accept) {
      const out = await recordPayment(env, d, p.invoice, int(b.amount), `PROOF-${id}`, me.id);
      if (!out.ok) { await update(env, d, `payment_proofs?id=eq.${id}`, { status: 'pending', reviewed_by: null, reviewed_at: null }); return out.res; }
      res = out.res; detail = out.note || '';
    }
    await audit(action, 'payment_proofs', id, detail);
    if (p.customer?.email) await sendMail(env, p.customer.email, `${accept ? 'Pembayaran diterima' : 'Bukti pembayaran ditolak'}: ${p.invoice.invoice_no}`,
      accept ? 'Pembayaran diterima' : 'Bukti pembayaran perlu diperbaiki',
      accept ? `Pembayaran ${rupiah(b.amount)} untuk ${p.invoice.invoice_no} sudah kami verifikasi.` : `Bukti untuk ${p.invoice.invoice_no} ditolak: ${why}. Silakan unggah ulang.`, 'Buka portal', `${originOf(req, env)}/portal/tagihan`);
    return res;
  }

  if (table === 'usage') {
    if (M === 'GET') {
      const m = url.searchParams.get('month') || jktMonth(); if (!MONTH.test(m)) return d.json({ error: 'invalid' }, 422);
      const u = await usageSummary(env, d, m); if (!u) return d.json({ error: 'db', detail: 'Jalankan migration supabase/migrations/20261128_001_customer_portal_billing.sql' }, 500);
      return d.json({ month: m, customers: u.customers });
    }
    if (M === 'POST') { // catat/ubah pemakaian bulanan (impor manual atau dari sumber terukur). Metrik harus dikenal; satuan ditetapkan server.
      const b = await readJson(req, 2000); if (!b) return d.json({ error: 'bad_json' }, 400);
      const cid = d.clean(b.customer_id, 40), m = d.clean(b.month, 7), key = d.clean(b.metric_key, 30), qty = Number(b.quantity);
      if (!UUID.test(cid) || !MONTH.test(m) || !METRIC_KEYS.includes(key) || !isFinite(qty) || qty < 0 || qty > 1e15) return d.json({ error: 'invalid' }, 422);
      const r = await d.sb(env, 'usage_monthly?on_conflict=customer_id,period_month,metric_key', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({ customer_id: cid, period_month: `${m}-01`, metric_key: key, quantity: qty, unit: METRICS[key].unit, source: d.clean(b.source, 40) || 'manual', updated_at: now.toISOString() }) });
      if (!r.ok) { await audit('update', 'usage', cid, `db ${r.status}`, 'failure'); return d.json({ error: 'db', detail: r.status === 409 || r.status === 400 ? 'Pelanggan tidak ditemukan' : undefined }, 400); }
      await audit('update', 'usage', cid, `${m} ${key}=${qty}`);
      return d.json({ ok: true });
    }
  }
  return d.json({ error: 'method' }, 405);
}
