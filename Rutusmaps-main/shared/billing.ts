// Konstanta portal pelanggan & penagihan: dipakai bersama Worker (worker/customer.ts), portal (web/src/portal), dan panel admin.
// Murni data: tanpa React, DOM, maupun API Worker.
export const METRICS: Record<string, { label: string; unit: string }> = {
  visits: { label: 'Kunjungan', unit: 'kunjungan' },
  accounts: { label: 'Akun terdaftar', unit: 'akun' },
  active_users: { label: 'Pengguna aktif', unit: 'pengguna' },
  requests: { label: 'Permintaan aplikasi', unit: 'permintaan' },
  storage_bytes: { label: 'Penyimpanan', unit: 'byte' },
  database_bytes: { label: 'Database', unit: 'byte' },
  egress_bytes: { label: 'Bandwidth keluar', unit: 'byte' },
};
export const METRIC_KEYS = Object.keys(METRICS);
// Kunci khusus di plans.limits selain metrik: from = harga "mulai dari"; quote_only = harga final ditetapkan admin saat persetujuan.
export const LIMIT_FLAGS = ['from', 'quote_only'];
// Ambang peringatan pemakaian (persen dari batas paket): informasi / peringatan / evaluasi atau upgrade.
export const USAGE_THRESHOLDS = [70, 85, 100];
export const ORDER_STATUS: Record<string, string> = { pending_review: 'Menunggu tinjauan', awaiting_payment: 'Menunggu pembayaran', paid: 'Dibayar', approved: 'Disetujui', rejected: 'Ditolak', cancelled: 'Dibatalkan' };
export const SUB_STATUS: Record<string, string> = { pending: 'Menunggu aktivasi', trialing: 'Percobaan', active: 'Aktif', past_due: 'Lewat jatuh tempo', suspended: 'Ditangguhkan', cancelled: 'Berhenti', expired: 'Kedaluwarsa' };
export const INV_STATUS: Record<string, string> = { draft: 'Draf', issued: 'Belum dibayar', partially_paid: 'Dibayar sebagian', paid: 'Lunas', overdue: 'Lewat jatuh tempo', void: 'Dibatalkan' };
export const CUSTOMER_STATUS: Record<string, string> = { pending_verification: 'Menunggu verifikasi email', active: 'Aktif', suspended: 'Ditangguhkan', closed: 'Ditutup' };
export const PASSWORD_MIN = 10, PASSWORD_MAX = 72; // 72 = batas bcrypt di Supabase Auth

// ---------- Pembayaran manual (transfer bank) ----------
export const BANK = { name: 'Bank Mandiri', number: '1390021407238', holder: 'HENDRA SETIAWAN' };
export const INVOICE_DUE_DAYS = 7;
export const PROOF_MAX_BYTES = 5_000_000;
export const PROOF_STATUS: Record<string, string> = { pending: 'Sedang diperiksa', accepted: 'Diterima', rejected: 'Ditolak' };
// Paket berharga pasti langsung mendapat tagihan; "mulai dari" / penawaran khusus / Rp0 ditinjau admin dulu.
export const needsReview = (p: { price_monthly?: unknown; limits?: Record<string, unknown> | null }) => !!(p.limits?.quote_only || p.limits?.from) || !(Number(p.price_monthly) > 0);
