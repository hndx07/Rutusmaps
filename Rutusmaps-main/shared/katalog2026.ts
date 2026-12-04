// Tabel harga & layanan untuk halaman panduan /jasa/jasa-pembuatan-website-aplikasi-cloud-hosting (worker/panduanCloud.ts).
// DITURUNKAN dari shared/katalog.ts (sumber tunggal angka harga dari PDF "Katalog Layanan & Daftar Harga — Revisi 2026").
// Jangan menulis angka harga di berkas ini: ubah di shared/katalog.ts, tabel di sini ikut berubah.
// Murni data (tanpa React/DOM/Worker).
import { KATALOG, KETENTUAN, price, normalPrice, hostingOf, type KItem, type KCat } from './katalog';

const cat = (slug: string): KCat => { const k = KATALOG.find(x => x.slug === slug); if (!k) throw new Error('katalog: kategori tidak ada: ' + slug); return k; };
const items = (slug: string, group = 0): KItem[] => cat(slug).groups[group].items;
const ketentuan = (prefix: string): string => { const t = KETENTUAN.find(x => x.startsWith(prefix)); if (!t) throw new Error('katalog: ketentuan tidak ada: ' + prefix); return t; };
const firstSentence = (t = ''): string => (t.indexOf('. ') > 0 ? t.slice(0, t.indexOf('. ') + 1) : t);

// [paket, harga promo, harga normal, hosting disarankan/minimum, cakupan standar]
const build = (i: KItem): string[] => [i.n, price(i), normalPrice(i), hostingOf(i), i.d || ''];

export const WEB_PROFIL: string[][] = items('website-profil').map(build);
export const WEB_PROFIL_NOTE = cat('website-profil').notes[0];

export const WEB_PANEL_TOKO: string[][] = [...items('website-kelola-sendiri'), ...items('toko-online')].map(build);
export const TOKO_NOTE = cat('toko-online').notes[0];

// Keuangan, CRM, dan Bengkel satu kelompok harga di PDF: tampil sebagai satu baris.
const GROUPED = ['Keuangan', 'CRM', 'Sistem Bengkel'];
const apps = items('aplikasi-bisnis');
export const APLIKASI: string[][] = apps.flatMap(i => {
  if (i.n === GROUPED[0]) return [[...build(i).slice(0, 4).map((v, n) => (n === 0 ? 'Keuangan / CRM / Bengkel' : v)), 'Pencatatan transaksi dasar, riwayat pelanggan, atau servis.']];
  return GROUPED.includes(i.n) ? [] : [build(i)];
});
export const APLIKASI_NOTES = [firstSentence(cat('aplikasi-bisnis').groups[0].intro), cat('aplikasi-bisnis').notes[1]];

export const TAMBAHAN: string[][] = items('layanan-tambahan').map(i => [i.n, price(i)]);

// [paket, tarif, penyimpanan & database, backup, target pengguna bersamaan, cocok untuk]
const spec = (i: KItem, k: string) => i.spec?.[k] ?? '';
export const HOSTING: string[][] = items('hosting-cloud').map(i => [i.n, price(i), spec(i, 'simpan'), spec(i, 'backup'), spec(i, 'pengguna'), spec(i, 'cocok')]);
export const HOSTING_NOTE = 'Alokasi di atas adalah target layanan RUtusdev dan tetap tunduk pada batas provider. Tarif belum termasuk domain. Shared dibayar tahunan di muka; Cloud dibayar bulanan. Angka pengguna bersamaan adalah target, bukan jaminan.';

// [paket, biaya/bulan, jatah, isi, balasan awal]
const rawat = items('pemeliharaan');
export const PEMELIHARAAN: string[][] = rawat.filter(i => i.spec?.nama).map(i => [spec(i, 'nama'), price(i), spec(i, 'jatah'), spec(i, 'isi'), spec(i, 'balasan')]);
export const PEMELIHARAAN_NOTE = `${cat('pemeliharaan').notes[0].split('. ')[0]}. Pekerjaan di luar jatah ${price(rawat.find(i => !i.spec?.nama)!)} setelah estimasi dan persetujuan. Waktu respons adalah target balasan awal, bukan jaminan masalah selesai.`;

export const HARGA_PROMO = ketentuan('Harga di tabel adalah harga promo');
export const AKHIRI_DINI = ketentuan('Jika pelanggan mengakhiri langganan Cloud');
export const BAYAR_HOSTING = ketentuan('Pembayaran hosting/langganan');
