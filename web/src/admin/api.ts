// Klien API admin. Token disimpan di sessionStorage (kunci 't', dibaca juga oleh halaman cetak) dan hanya hidup selama tab terbuka.
import { ADMIN_SESSION_DAYS } from '../../../shared/session';
declare global {
  interface Window {
    CFG: { TURNSTILE_SITE_KEY: string };
    turnstile?: { render(el: HTMLElement, o: { sitekey: string; theme?: string }): string; getResponse(id?: string): string; reset(id?: string): void };
  }
}

let token = sessionStorage.getItem('t') || '';
let onExpire: () => void = () => {};
export const getToken = () => token;
// Sesi: token akses (±1 jam) di sessionStorage. Refresh token TIDAK ada di JavaScript: Worker menyimpannya di cookie HttpOnly + Secure +
// SameSite=Strict (tidak terbaca skrip, jadi tidak bisa dicuri lewat XSS). Di localStorage hanya ada petunjuk waktu login (bukan rahasia)
// agar panel tahu perlu mencoba perpanjang sesi; masa sesi mutlak ADMIN_SESSION_DAYS (shared/session.ts) ditegakkan oleh Worker.
const T0 = 'ses_t0', MAX_SESSION = ADMIN_SESSION_DAYS * 864e5;
const hintOk = () => { try { const t0 = Number(localStorage.getItem(T0)); return t0 > 0 && Date.now() - t0 < MAX_SESSION; } catch { return false; } };
export const hasSession = () => !!token || hintOk();
const dropHint = () => { try { localStorage.removeItem(T0); localStorage.removeItem('rt'); localStorage.removeItem('rt_t0'); /* sisa versi lama */ } catch { /* penyimpanan diblokir */ } };
export const setToken = (t: string) => { token = t; if (t) sessionStorage.setItem('t', t); else { sessionStorage.removeItem('t'); dropHint(); } };
// Keluar: bersihkan sesi lokal lalu minta Worker menghapus cookie refresh dan mencabut sesi di server.
export const signOut = () => {
  const t = token; setToken('');
  fetch('/api/auth/logout', { method: 'POST', headers: t ? { Authorization: 'Bearer ' + t } : {} }).catch(() => { /* cookie tetap kedaluwarsa sendiri */ });
};
// Dipakai saat login/MFA: simpan token akses. fresh = login baru (memulai hitungan masa sesi); false = penggantian sesi di tengah jalan (mis. setelah aktivasi MFA).
export const setSession = (d: { access_token: string }, fresh = true) => {
  token = d.access_token; sessionStorage.setItem('t', d.access_token);
  try { localStorage.removeItem('rt'); /* sisa versi lama: refresh token tidak lagi disimpan di browser */ if (fresh || !localStorage.getItem(T0)) localStorage.setItem(T0, String(Date.now())); } catch { /* penyimpanan diblokir */ }
};
export const setOnExpire = (f: () => void) => { onExpire = f; };

// Perpanjang diam-diam. Satu proses sekaligus (refresh token berotasi, pemakaian ganda bisa mencabut sesi).
let pending: Promise<boolean> | null = null;
function refresh(): Promise<boolean> {
  if (pending) return pending;
  if (!hintOk()) { dropHint(); return Promise.resolve(false); }
  pending = (async () => {
    try {
      const r = await fetch('/api/auth/refresh', { method: 'POST', credentials: 'same-origin' }); // refresh token ikut otomatis lewat cookie HttpOnly
      if (r.status === 401 || r.status === 403) { dropHint(); return false; }
      if (!r.ok) return false; // gangguan sementara: sesi dipertahankan
      const d = (await r.json().catch(() => ({}))) as { access_token?: string };
      if (!d.access_token) return false;
      setSession({ access_token: d.access_token }, false);
      return true;
    } catch { return false; } finally { pending = null; }
  })();
  return pending;
}
// fetch dengan token admin; bila 401, coba perpanjang sesi sekali lalu ulangi.
async function authFetch(url: string, init: RequestInit & { headers?: Record<string, string> } = {}): Promise<Response> {
  const go = () => fetch(url, { ...init, headers: { ...init.headers, Authorization: 'Bearer ' + token } });
  if (!token && !(await refresh())) expired();
  let r = await go();
  if (r.status === 401 && (await refresh())) r = await go();
  if (r.status === 401) expired();
  return r;
}

export type Page<T> = { rows: T[]; total: number; page: number; per: number };
type Opt = { method?: string; json?: unknown; body?: BodyInit };

function expired(): never { setToken(''); onExpire(); throw new Error('Sesi berakhir'); }
async function fail(r: Response): Promise<never> {
  const d = (await r.json().catch(() => ({}))) as { error?: string; detail?: string };
  throw new Error(r.status === 403 ? d.detail || 'Akses ditolak untuk peran Anda.' : d.detail || d.error || String(r.status));
}

export async function api<T = any>(path: string, o: Opt = {}): Promise<T> {
  const r = await authFetch('/api/admin/' + path, { method: o.method || 'GET', body: o.json ? JSON.stringify(o.json) : o.body,
    headers: o.json ? { 'Content-Type': 'application/json' } : {} });
  if (!r.ok) await fail(r);
  return (await r.json().catch(() => ({}))) as T;
}

export async function upload(file: File, alt = ''): Promise<{ object_key: string }> {
  const r = await authFetch('/api/admin/media?alt=' + encodeURIComponent(alt), { method: 'POST', body: file });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error === 'type' ? 'Hanya PNG/JPG/WebP/GIF' : d.error === 'size' ? 'Maks 5 MB' : d.detail || d.error || String(r.status));
  return Array.isArray(d) ? d[0] : d;
}

export async function downloadPdf(kind: string, id: string, name: string): Promise<void> {
  const x = await authFetch(`/api/admin/pdf/${kind}/${id}`);
  if (!x.ok) { const d = await x.json().catch(() => ({})); throw new Error(x.status === 403 ? d.detail || 'Akses ditolak.' : 'Gagal membuat PDF'); }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(await x.blob()); a.download = name + '.pdf'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

// Bukti bayar bersifat privat: diambil dengan token admin lalu dibuka sebagai unduhan.
export async function downloadProof(id: string, name: string): Promise<void> {
  const x = await authFetch(`/api/admin/payment_proofs/${id}/file`);
  if (!x.ok) await fail(x);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(await x.blob()); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

export const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));
