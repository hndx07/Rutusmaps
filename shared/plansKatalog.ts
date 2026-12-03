// Paket langganan bulanan portal pelanggan = PDF "Katalog Layanan & Daftar Harga — Revisi 2026" (bagian 4 Cloud & bagian 5 Pemeliharaan).
// Murni data. Dipakai Worker (worker/customer.ts → syncCatalogPlans) untuk menyamakan tabel `plans` di database secara otomatis,
// sehingga harga di dashboard pelanggan tidak bergantung pada migration manual. Ubah angka di sini bila katalog diperbarui
// (dan samakan dengan shared/katalog2026.ts + supabase/migrations/20261130_001_katalog_2026_plans.sql).
import { findItem } from './katalog';
export interface CatalogPlan { code: string; name: string; category: string; description: string; price_monthly: number; sort_order: number; limits: Record<string, number | boolean> }

const MB = 1024 ** 2, GB = 1024 ** 3;
// Harga bulanan DIAMBIL dari shared/katalog.ts (sumber tunggal); teks `description` di bawah tetap ditulis manual.
const lo = (slug: string, name: string): number => { const n = findItem(slug, name)?.item.lo; if (n == null) throw new Error(`katalog: harga ${name} tidak ada`); return n; };
const hi = (name: string): number => findItem('hosting-cloud', name)!.item.hi!;
export const CATALOG_PLANS: CatalogPlan[] = [
  { code: 'CLOUD-LITE', name: 'Cloud Lite', category: 'cloud', price_monthly: lo('hosting-cloud', 'Cloud Lite'), sort_order: 1, limits: { from: true },
    description: 'Website profil/landing page; CDN/SSL dan optimasi sesuai arsitektur. Bukan untuk aplikasi database berat. Tarif Rp75.000–99.000 per bulan; nominal final dikonfirmasi admin.' },
  { code: 'CLOUD-BUSINESS', name: 'Cloud Business', category: 'cloud', price_monthly: lo('hosting-cloud', 'Cloud Business'), sort_order: 2, limits: { visits: 30000, accounts: 500, database_bytes: 500 * MB, storage_bytes: 3 * GB },
    description: 'Alokasi target: database 500 MB, file 3 GB, 300 email notifikasi/bulan, backup mingguan retensi 4 minggu; target awal hingga 30 pengguna bersamaan (target, bukan jaminan).' },
  { code: 'CLOUD-ADVANCED', name: 'Cloud Advanced', category: 'cloud', price_monthly: lo('hosting-cloud', 'Cloud Advanced'), sort_order: 3, limits: { visits: 100000, accounts: 2000, database_bytes: 1 * GB, storage_bytes: 10 * GB },
    description: 'Alokasi target: database 1 GB, file 10 GB, 1.000 email/bulan, backup harian retensi 14 hari; target awal hingga 100 pengguna bersamaan (target, bukan jaminan).' },
  { code: 'CLOUD-DEDICATED', name: 'Cloud Dedicated', category: 'cloud', price_monthly: lo('hosting-cloud', 'Cloud Dedicated'), sort_order: 4, limits: { from: true, quote_only: true },
    description: 'Pengelolaan teknis mulai Rp750.000/bulan ditambah server. CPU, RAM, database, storage, backup, dan bandwidth ditentukan lewat asesmen.' },
  { code: 'MAINT-BASIC', name: 'Pemeliharaan Basic (1 jam)', category: 'maintenance', price_monthly: lo('pemeliharaan', 'Pemeliharaan 1 jam — Basic'), sort_order: 10, limits: {},
    description: 'Pengecekan sistem bulanan, pembaruan keamanan ringan, bantuan jam kerja; balasan awal maksimal 2 hari kerja. Jatah 1 jam/bulan, tidak diakumulasikan. Di luar jatah Rp225.000/jam.' },
  { code: 'MAINT-BUSINESS', name: 'Pemeliharaan Business (2 jam)', category: 'maintenance', price_monthly: lo('pemeliharaan', 'Pemeliharaan 2 jam — Business'), sort_order: 11, limits: {},
    description: 'Basic + pemeriksaan log error, pengecekan backup bulanan, bantuan terjadwal; balasan awal maksimal 1 hari kerja. Jatah 2 jam/bulan, tidak diakumulasikan.' },
  { code: 'MAINT-PRIORITY', name: 'Pemeliharaan Priority (4 jam)', category: 'maintenance', price_monthly: lo('pemeliharaan', 'Pemeliharaan 4 jam — Priority'), sort_order: 12, limits: {},
    description: 'Business + prioritas antrean, uji pemulihan backup tiap 3 bulan, laporan ringkas; balasan awal maksimal 4 jam kerja. Jatah 4 jam/bulan, tidak diakumulasikan.' },
];

// Harga bawaan lama (seed 20261128). Baris yang harganya MASIH sama dengan nilai ini dianggap belum diubah admin → boleh ditimpa katalog 2026.
export const LEGACY_PRICE: Record<string, number> = { 'CLOUD-BUSINESS': 125000, 'CLOUD-ADVANCED': 200000, 'CLOUD-DEDICATED': 350000 };
// Paket lama yang tidak ada di katalog 2026 (Cloud Basic Rp0, Custom Server Rp0) → dinonaktifkan bila masih bawaan.
export const RETIRED_CODES = ['CLOUD-BASIC', 'CUSTOM-SERVER'];
// Tarif berupa rentang (batas atas) untuk tampilan portal; harga dasar tetap price_monthly (batas bawah), nominal final dikonfirmasi admin.
export const PRICE_RANGE_TO: Record<string, number> = { 'CLOUD-LITE': hi('Cloud Lite') };
