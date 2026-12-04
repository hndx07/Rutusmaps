// Klien API portal pelanggan (/api/customer/*). Token sesi di sessionStorage kunci "ct" (terpisah dari token admin "t"); hidup selama tab terbuka.
let token = sessionStorage.getItem('ct') || '';
let onExpire: () => void = () => {};
export const hasToken = () => !!token;
export const setToken = (t: string) => { token = t; if (t) sessionStorage.setItem('ct', t); else sessionStorage.removeItem('ct'); };
export const setOnExpire = (f: () => void) => { onExpire = f; };

export class ApiError extends Error { constructor(public code: string, public status: number) { super(code); } }

async function call<T>(method: string, path: string, body?: unknown, auth = true): Promise<T> {
  const r = await fetch('/api/customer/' + path, { method,
    headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(auth && token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined });
  const d = (await r.json().catch(() => ({}))) as Record<string, any>;
  if (r.status === 401 && auth) { setToken(''); onExpire(); }
  if (!r.ok) throw new ApiError(String(d.error || r.status), r.status);
  return d as T;
}
export const get = <T = any>(path: string) => call<T>('GET', path);
export const post = <T = any>(path: string, body: unknown, auth = true) => call<T>('POST', path, body, auth);

const MSG: Record<string, string> = {
  invalid: 'Email atau kata sandi salah.', not_verified: 'Email belum diverifikasi. Buka tautan di email pendaftaran, atau kirim ulang verifikasi.',
  customer_inactive: 'Akun Anda tidak aktif. Silakan hubungi kami.', rate_limited: 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.',
  weak_password: 'Kata sandi terlalu lemah. Gunakan 10–72 karakter dengan kombinasi huruf, angka, dan simbol.',
  captcha: 'Verifikasi keamanan gagal atau kedaluwarsa. Centang ulang lalu kirim kembali.', captcha_unavailable: 'Verifikasi keamanan sedang tidak tersedia. Coba lagi nanti.',
  email_unavailable: 'Pendaftaran belum dibuka (pengiriman email verifikasi belum aktif). Silakan hubungi kami.', email_failed: 'Email verifikasi gagal dikirim. Coba daftar lagi sebentar lagi.',
  invalid_or_expired: 'Tautan tidak valid atau sudah kedaluwarsa. Minta tautan baru.', plan_unavailable: 'Paket ini tidak tersedia.',
  already_subscribed: 'Anda sudah memiliki langganan paket ini.', duplicate_order: 'Anda masih punya pesanan terbuka untuk paket ini.', too_many_open: 'Terlalu banyak pesanan yang belum diproses. Tunggu tinjauan kami.',
  file_size: 'Ukuran berkas maksimal 5 MB.', file_type: 'Gunakan berkas JPG, PNG, WebP, atau PDF.', proof_pending: 'Bukti sebelumnya masih diperiksa.',
  too_many_proofs: 'Batas unggahan untuk tagihan ini tercapai. Konfirmasi lewat WhatsApp atau Telegram.', not_payable: 'Tagihan ini tidak perlu dibayar lagi.',
  cannot_cancel: 'Pesanan tidak bisa dibatalkan karena sudah diproses atau ada pembayaran. Hubungi kami.', forbidden: 'Permintaan ditolak.', server: 'Terjadi gangguan di server. Coba lagi nanti.', unauthorized: 'Sesi berakhir. Silakan masuk lagi.',
};
export const errText = (e: unknown, fallback = 'Terjadi kesalahan. Coba lagi.') => (e instanceof ApiError ? MSG[e.code] || (e.status === 422 ? 'Data belum valid. Periksa isian Anda.' : fallback) : fallback);
export async function uploadProof(invoiceId: string, file: File, sender: string): Promise<void> {
  const body = new FormData(); body.set('file', file); body.set('sender', sender);
  const r = await fetch('/api/customer/proofs/' + invoiceId, { method: 'POST', headers: { Authorization: 'Bearer ' + token }, body });
  const d = (await r.json().catch(() => ({}))) as { error?: string };
  if (r.status === 401) { setToken(''); onExpire(); }
  if (!r.ok) throw new ApiError(String(d.error || r.status), r.status);
}
export const rp = (n: unknown) => 'Rp ' + Math.round(Number(n || 0)).toLocaleString('id-ID');
export const tgl = (s?: string | null) => (s ? new Date(s).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '–');
export const fmtQty = (n: number, unit: string) => {
  if (unit !== 'byte') return `${n.toLocaleString('id-ID', { maximumFractionDigits: 1 })} ${unit}`;
  const u = ['B', 'KB', 'MB', 'GB', 'TB']; let i = 0, v = n; while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
  return `${v.toLocaleString('id-ID', { maximumFractionDigits: 1 })} ${u[i]}`;
};
