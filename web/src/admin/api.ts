// Admin API memakai cookie sesi Cloudflare Access (CF_Authorization) secara same-origin.
// JWT Access diverifikasi ulang di Worker; tidak ada access/refresh token di JavaScript.
import { optimizeImage } from './compress';
export type Page<T> = { rows: T[]; total: number; page: number; per: number };
type Opt = { method?: string; json?: unknown; body?: BodyInit };
let onExpire: () => void = () => {};
export const setOnExpire = (f: () => void) => { onExpire = f; };

export const signOut = () => {
  // Endpoint logout Cloudflare Access mencabut cookie pada hostname aplikasi.
  const returnTo = encodeURIComponent(`${location.origin}/`);
  location.assign(`/cdn-cgi/access/logout?returnTo=${returnTo}`);
};

async function authFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('X-Requested-With', 'XMLHttpRequest'); // Access mengembalikan 401 untuk sesi AJAX kedaluwarsa, bukan redirect HTML.
  const r = await fetch(url, { ...init, headers, credentials: 'same-origin', cache: 'no-store' });
  if (r.status === 401) {
    onExpire();
    throw new Error('Akses Cloudflare Access tidak ditemukan atau sesi berakhir. Muat ulang dan login kembali.');
  }
  return r;
}
async function fail(r: Response): Promise<never> {
  const d = (await r.json().catch(() => ({}))) as { error?: string; detail?: string };
  throw new Error(r.status === 403 ? d.detail || 'Akses ditolak.' : d.detail || d.error || String(r.status));
}
export async function api<T = any>(path: string, o: Opt = {}): Promise<T> {
  const r = await authFetch('/api/admin/' + path, { method: o.method || 'GET', body: o.json ? JSON.stringify(o.json) : o.body,
    headers: o.json ? { 'Content-Type': 'application/json' } : {} });
  if (!r.ok) await fail(r);
  if (!(r.headers.get('content-type') || '').includes('application/json')) throw new Error('Respons autentikasi bukan JSON. Periksa policy Cloudflare Access untuk /api/admin*.');
  return (await r.json().catch(() => ({}))) as T;
}
export type Uploaded = { object_key: string; duplicate?: boolean; original_size: number; final_size: number };
const MAX_ORIGINAL = 40_000_000; // foto asli yang diterima untuk dikecilkan di peramban; yang dikirim ke server tetap maks 5 MB
export async function upload(file: File, alt = ''): Promise<Uploaded> {
  if (file.size > MAX_ORIGINAL) throw new Error('Berkas terlalu besar (maks 40 MB).');
  const f = await optimizeImage(file);
  const r = await authFetch('/api/admin/media?alt=' + encodeURIComponent(alt), { method: 'POST', body: f });
  if (!(r.headers.get('content-type') || '').includes('application/json')) throw new Error('Respons bukan JSON. Periksa policy Cloudflare Access untuk /api/admin*.');
  const d = await r.json().catch(() => ({})) as any;
  if (!r.ok) throw new Error(d.error === 'type' ? 'Hanya PNG/JPG/WebP/GIF' : d.error === 'size' ? 'Masih lebih dari 5 MB setelah dikecilkan' : d.detail || d.error || String(r.status));
  const x = Array.isArray(d) ? d[0] : d;
  return { object_key: x.object_key, duplicate: !!x.duplicate, original_size: file.size, final_size: Number(x.size) || f.size };
}
export async function downloadPdf(kind: string, id: string, name: string): Promise<void> {
  const x = await authFetch(`/api/admin/pdf/${kind}/${id}`);
  if (!x.ok) { const d = await x.json().catch(() => ({})); throw new Error(x.status === 403 ? d.detail || 'Akses ditolak.' : 'Gagal membuat PDF'); }
  if ((x.headers.get('content-type') || '').includes('text/html')) throw new Error('Access mengembalikan halaman login. Periksa policy /api/admin*.');
  const a = document.createElement('a'); a.href = URL.createObjectURL(await x.blob()); a.download = name + '.pdf'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export async function downloadProof(id: string, name: string): Promise<void> {
  const x = await authFetch(`/api/admin/payment_proofs/${id}/file`);
  if (!x.ok) await fail(x);
  if ((x.headers.get('content-type') || '').includes('text/html')) throw new Error('Access mengembalikan halaman login. Periksa policy /api/admin*.');
  const a = document.createElement('a'); a.href = URL.createObjectURL(await x.blob()); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));
