// Katalog layanan RUtusdev (sumber: PDF "Katalog Layanan & Daftar Harga — Revisi 2026").
// SATU-SATUNYA sumber angka harga. shared/katalog2026.ts (tabel halaman panduan) dan worker/caraKerja.ts diturunkan dari berkas ini, jadi ubah harga di sini saja.
// Satu sumber data untuk: kartu di landing (web/src/Catalog.tsx), halaman anak /layanan/* (worker/katalogPages.ts), dan chatbot.
// Murni data: tanpa React, DOM, maupun API Worker. Hanya harga jual yang tampil; biaya pokok/margin internal TIDAK boleh ada di sini.

export interface KItem {
  n: string;            // nama paket / fitur
  d?: string;           // cakupan
  lo?: number;          // harga terendah (IDR)
  hi?: number;          // harga tertinggi (IDR)
  from?: boolean;       // "Mulai Rp…"
  plus?: boolean;       // "Rp… – Rp…+"
  per?: string;         // satuan berulang, mis. "/bulan"
  txt?: string;         // teks harga bebas (mis. "Penawaran khusus"); menggantikan angka
  sub?: string;         // keterangan singkat di bawah harga (mis. "tergantung kompleksitas")
  tiers?: string[][];   // fitur per tingkat kompleksitas: [dasar, menengah, kompleks]
  spec?: Record<string, string>; // kolom tabel perbandingan: hosting {simpan, backup, pengguna, cocok}; pemeliharaan {nama, jatah, isi, balasan}
}
export const TIER_LABELS = ['Dasar', 'Menengah', 'Kompleks'];
export const TIER_HINTS = ['tercakup pada harga mulai', 'kemungkinan di atas harga mulai', 'di atas harga mulai; perlu analisis'];

// Isi ikon (SVG 24×24, garis) per kategori; dipakai kartu landing (React) dan halaman server.
export const ICON_SVG: Record<string, string> = {
  page: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M3 9h18M7 14h6M7 17h3"/>',
  panel: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9 4v16M13 9h5M13 13h5M13 17h3"/>',
  cart: '<path d="M3 4h2.2l2 10.2a1 1 0 0 0 1 .8h8.6a1 1 0 0 0 1-.8L19.5 8H6.2"/><circle cx="9.5" cy="19" r="1.4"/><circle cx="16.5" cy="19" r="1.4"/>',
  app: '<rect x="3" y="3.5" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3.5" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><path d="M17.2 14v6.5M14 17.2h6.5"/>',
  cloud: '<path d="M7 18.5a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 9.6a4.5 4.5 0 0 1-.5 8.9H7Z"/><path d="M12 12v4.5m0 0-1.8-1.8M12 16.5l1.8-1.8"/>',
  shield: '<path d="M12 3 5 6v5.5c0 4.3 2.8 7.6 7 9.5 4.2-1.9 7-5.2 7-9.5V6l-7-3Z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
  plus: '<circle cx="12" cy="12" r="8.5"/><path d="M12 8v8M8 12h8"/>',
  lock: '<rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5M12 14.5v2.5"/>',
  flow: '<circle cx="5.5" cy="6" r="2.2"/><circle cx="18.5" cy="12" r="2.2"/><circle cx="5.5" cy="18" r="2.2"/><path d="M7.7 6h4.8a3 3 0 0 1 3 3v.8M7.7 18h4.8a3 3 0 0 0 3-3v-.8"/>',
};
// promo: harga di grup ini adalah harga promo (komitmen Cloud 12 bulan); harga normal = NORMAL_FACTOR × promo. Grup lain (hosting, pemeliharaan, layanan tambahan) adalah tarif tetap.
export interface KGroup { title?: string; intro?: string; items: KItem[]; promo?: boolean }
export interface KCat {
  slug: string;
  kind: 'price' | 'security' | 'terms';
  no: string;           // nomor bagian pada katalog
  title: string;        // judul lengkap
  short: string;        // judul pendek untuk kartu
  icon: string;         // kunci ikon (Catalog.tsx)
  group: 'buat' | 'setelah' | 'jaminan'; // kelompok di satu pintu "Layanan & harga": pembuatan, setelah live, jaminan & ketentuan
  headline: string;     // ringkasan harga/jaminan di kartu (untuk kategori pembuatan: harga PROMO)
  headNormal?: string;  // rentang harga normal (hanya kategori pembuatan)
  tambahan?: string[];  // nama layanan tambahan yang relevan (harganya hanya di /layanan/layanan-tambahan)
  summary: string;
  points: string[];     // 3 sorotan di kartu
  audience?: string;    // "Cocok untuk"
  groups: KGroup[];
  notes: string[];
  seo: { title: string; desc: string };
}

const PROMO_NOTE = 'Harga adalah harga promo bagi pelanggan Cloud Lite, Business, atau Advanced dengan komitmen 12 bulan pertama. Pelanggan Shared Hemat/Pro atau tanpa komitmen 12 bulan memakai harga normal 2 kali harga promo. Harga final dikonfirmasi dalam penawaran tertulis.';
const rb = (n: number) => n.toLocaleString('id-ID');
export const NORMAL_FACTOR = 2;  // harga normal = 2 × harga promo (PDF Revisi 2026)
export const PROMO_SHORT = 'Harga promo berlaku dengan komitmen Cloud 12 bulan. Tanpa komitmen (atau memakai Shared hosting), berlaku harga normal 2 kali harga promo.';
function fmt(i: KItem, m: number): string {
  if (i.txt) return i.txt;
  const per = i.per || '';
  if (i.lo == null) return '';
  if (i.hi != null) return `Rp${rb(i.lo * m)} – Rp${rb(i.hi * m)}${i.plus ? '+' : ''}${per}`;
  return `${i.from ? 'Mulai ' : ''}Rp${rb(i.lo * m)}${i.plus ? '+' : ''}${per}`;
}
/** Harga yang tertulis di tabel katalog (untuk grup `promo`: harga promo). */
export const price = (i: KItem): string => fmt(i, 1);
/** Harga normal (tanpa komitmen Cloud 12 bulan) = 2 × harga promo. */
export const normalPrice = (i: KItem): string => fmt(i, NORMAL_FACTOR);
/** Hosting yang disarankan/minimum, diambil dari keterangan `sub` ("Hosting: …" atau "Cloud minimum: …"). */
export const hostingOf = (i: KItem): string => (i.sub || '').replace(/^(Hosting|Cloud minimum):\s*/, '');

export const KATALOG: KCat[] = [
  {
    slug: 'website-profil', kind: 'price', group: 'buat', no: '01', title: 'Website profil, landing page & katalog produk', short: 'Website profil & landing page', icon: 'page',
    headline: '', /* dihitung dari harga promo paket */ summary: 'Kehadiran online, informasi layanan, dan portofolio tanpa sistem transaksi atau database kompleks.',
    points: ['Landing page sampai company profile 8 halaman', 'Responsif, tombol WhatsApp, SEO dasar (paket Pro)', 'Hosting Shared Hemat / Cloud Lite disarankan'],
    audience: 'UMKM, kontraktor, jasa profesional, bengkel, usaha lokal, organisasi, dan profil perusahaan.',
    groups: [{ promo: true, items: [
      { n: 'Landing Page Starter', lo: 375000, from: true, sub: 'Hosting: Shared Hemat / Cloud Lite', d: '1 halaman responsif; profil, produk/jasa, kontak, tombol WhatsApp; 1 revisi.' },
      { n: 'Landing Page Business', lo: 750000, from: true, sub: 'Hosting: Shared Hemat / Cloud Lite', d: '1 halaman dengan tata letak pilihan, CTA, formulir kontak; 2 revisi.' },
      { n: 'Company Profile', lo: 1250000, from: true, sub: 'Hosting: Shared Hemat / Cloud Lite', d: 'Maksimal 5 halaman: profil, layanan, galeri, kontak, media sosial; 2 revisi.' },
      { n: 'Company Profile Pro', lo: 1750000, from: true, sub: 'Hosting: Shared Pro / Cloud Lite', d: 'Maksimal 8 halaman, tata letak khusus, SEO dasar, optimasi kecepatan.' },
      { n: 'Katalog Produk', lo: 1750000, from: true, sub: 'Hosting: Shared Pro / Cloud Business', d: 'Maksimal 50 produk awal, kategori, detail produk, pemesanan melalui WhatsApp.' },
    ] }],
    notes: ['Termasuk tampilan responsif dan SSL apabila didukung provider. Teks, foto, logo, dan materi final disediakan pelanggan. Domain dibayar terpisah.', PROMO_NOTE],
    seo: { title: 'Jasa Website Profil & Landing Page — Harga Promo & Normal | RUtusdev', desc: 'Landing page promo mulai Rp375.000 (normal Rp750.000), company profile promo mulai Rp1,25 juta, katalog produk promo mulai Rp1,75 juta. Responsif, ruang lingkup jelas, dari RUtusdev.' },
  },
  {
    slug: 'website-kelola-sendiri', kind: 'price', group: 'buat', no: '02', title: 'Website kelola sendiri (panel admin): blog, sekolah, multi-akun', short: 'Website kelola sendiri', icon: 'panel',
    headline: '', /* dihitung dari harga promo paket */ summary: 'Konten dan data yang bisa Anda kelola sendiri lewat panel admin: dari blog dan sekolah sampai sistem multi-akun.',
    points: ['Login admin, pengelolaan data, dashboard', 'Blog, portal berita, dan website sekolah', 'Multi-akun, hak akses berbasis peran, ekspor data'],
    groups: [{ promo: true, items: [
      { n: 'Blog / Portal Berita', lo: 2000000, from: true, sub: 'Hosting: Shared Pro / Cloud Business', d: 'Artikel, kategori, login admin/editor, pengelolaan konten.' },
      { n: 'Website Sekolah', lo: 2500000, from: true, sub: 'Hosting: Shared Pro / Cloud Business', d: 'Profil, berita/pengumuman, galeri, kontak, panel kelola konten.' },
      { n: 'Dynamic Basic', lo: 2000000, from: true, sub: 'Hosting: Shared Pro / Cloud Business', d: 'Login admin, 1 modul data utama, dashboard ringkas, 1 jenis laporan.' },
      { n: 'Dynamic Business', lo: 3500000, from: true, sub: 'Hosting: Cloud Business', d: 'Panel admin, pencarian/filter data, beberapa status/proses, laporan ringkas.' },
      { n: 'Dynamic Professional', lo: 5000000, from: true, sub: 'Hosting: Cloud Advanced', d: 'Multi-akun, hak akses berbasis peran, hingga 5 jenis laporan, ekspor data.' },
    ] }],
    notes: ['Panel admin sederhana berbeda dari sistem administrasi multi-akun. Fitur di luar cakupan paket (modul tambahan, alur kerja baru, audit log) dihitung setelah analisis dan persetujuan.', PROMO_NOTE],
    seo: { title: 'Jasa Website Kelola Sendiri (Panel Admin) — Harga Promo & Normal | RUtusdev', desc: 'Blog, portal berita, website sekolah, dan panel admin multi-akun promo mulai Rp2 juta (normal Rp4 juta). Kelola konten dan data sendiri, ruang lingkup jelas.' },
  },
  {
    slug: 'toko-online', kind: 'price', group: 'buat', no: '03', title: 'Toko online & e-commerce', short: 'Toko online & e-commerce', icon: 'cart',
    headline: '', /* dihitung dari harga promo paket */ summary: 'Dari katalog dengan pemesanan WhatsApp sampai toko lengkap dengan payment gateway, stok, dan laporan transaksi.',
    points: ['Pemesanan via WhatsApp atau checkout website', 'Payment gateway, stok, laporan transaksi', 'Integrasi pembayaran/kurir sebagai layanan tambahan'],
    groups: [
      { title: 'Paket toko online', promo: true, items: [
        { n: 'Store Starter', lo: 2500000, from: true, sub: 'Hosting: Cloud Business', d: 'Katalog, kategori, keranjang sederhana atau pemesanan WhatsApp sesuai kesepakatan. Bukan pembayaran otomatis.' },
        { n: 'Store Business', lo: 4500000, from: true, sub: 'Hosting: Cloud Business', d: 'Keranjang, checkout website, status pesanan; gateway tidak termasuk.' },
        { n: 'Store Professional', lo: 8000000, from: true, sub: 'Hosting: Cloud Advanced', d: 'Payment gateway, stok, laporan transaksi; biaya pihak ketiga terpisah.' },
        { n: 'Store Custom', lo: 25000000, from: true, sub: 'Hosting: Cloud Dedicated', d: 'Promo khusus, banyak peran kasir/admin, integrasi sesuai ruang lingkup.' },
      ] },
    ],
    tambahan: ['Penambahan modul', 'Integrasi API / pembayaran / kurir'],
    notes: ['Store Starter bukan pembayaran otomatis. Metode checkout dan fitur transaksi ditetapkan dalam ruang lingkup. Gateway, biaya transaksi, dan akun pihak ketiga tidak termasuk.', PROMO_NOTE],
    seo: { title: 'Jasa Pembuatan Toko Online & E-commerce — Harga Promo & Normal | RUtusdev', desc: 'Toko online promo mulai Rp2,5 juta (normal Rp5 juta): katalog WhatsApp, keranjang & checkout, payment gateway, stok, dan laporan. Ruang lingkup dan biaya pihak ketiga dijelaskan di awal.' },
  },
  {
    slug: 'aplikasi-bisnis', kind: 'price', group: 'buat', no: '04', title: 'Aplikasi bisnis & sistem informasi berbasis web', short: 'Aplikasi bisnis & sistem informasi', icon: 'app',
    headline: '', /* dihitung dari harga promo paket */ summary: 'Sistem yang mengikuti alur kerja Anda: absensi, pendaftaran, inventaris, keuangan, CRM, bengkel, sekolah, LMS, hingga aplikasi custom.',
    points: ['9 jenis sistem sesuai alur kerja usaha atau organisasi', 'Harga mulai untuk 1 cabang, maks. 3 peran, maks. 5 laporan', 'Aplikasi custom mulai Rp20 jt'],
    groups: [
      { promo: true, intro: 'Harga berlaku untuk 1 cabang/unit usaha, maksimal 3 peran pengguna, dan maksimal 5 jenis laporan standar kecuali disepakati lain. Contoh fitur di bawah menunjukkan makin luas cakupan; fitur di atas harga mulai dihitung setelah analisis.', items: [
      { n: 'Sistem Absensi', lo: 4000000, from: true, sub: 'Cloud minimum: Advanced', d: 'Pencatatan kehadiran, rekap, filter tanggal, ekspor.', tiers: [
        ['Login pengguna', 'Presensi harian', 'Rekap sederhana'], ['Filter periode', 'Ekspor laporan', 'Dashboard rekap'], ['Beberapa peran (admin, atasan, karyawan)', 'Jadwal/shift, izin, dan cuti', 'Banyak lokasi atau cabang']] },
      { n: 'Pendaftaran Online', lo: 4500000, from: true, sub: 'Cloud minimum: Advanced', d: 'Formulir daring, unggah berkas, cek status, verifikasi admin.', tiers: [
        ['Formulir pendaftaran', 'Data pendaftar', 'Panel admin sederhana'], ['Unggah berkas', 'Status pendaftaran', 'Filter dan ekspor data'], ['Beberapa jalur/gelombang pendaftaran', 'Verifikasi bertahap', 'Notifikasi dan integrasi pihak ketiga']] },
      { n: 'Inventaris & Stok', lo: 5000000, from: true, sub: 'Cloud minimum: Advanced', d: 'Data barang, masuk/keluar, perpindahan stok, laporan.', tiers: [
        ['Data barang', 'Stok masuk dan keluar'], ['Mutasi barang', 'Kategori', 'Laporan stok'], ['Beberapa gudang/cabang', 'Hak akses berbasis peran', 'Audit log dan laporan lanjutan']] },
      { n: 'Keuangan', lo: 7500000, from: true, sub: 'Cloud minimum: Advanced', d: 'Pencatatan transaksi dasar (kelompok Keuangan / CRM / Bengkel).', tiers: [
        ['Pencatatan pemasukan dan pengeluaran', 'Kategori transaksi'], ['Laporan dasar per periode', 'Ekspor laporan'], ['Beberapa akun/kas', 'Anggaran dan persetujuan', 'Hak akses dan audit log']] },
      { n: 'CRM', lo: 7500000, from: true, sub: 'Cloud minimum: Advanced', d: 'Riwayat pelanggan (kelompok Keuangan / CRM / Bengkel).', tiers: [
        ['Data pelanggan', 'Riwayat interaksi'], ['Tindak lanjut dan pengingat', 'Status prospek', 'Pencarian dan filter'], ['Alur penjualan banyak tim', 'Hak akses dan laporan', 'Integrasi WhatsApp/email']] },
      { n: 'Sistem Bengkel', lo: 7500000, from: true, sub: 'Cloud minimum: Advanced', d: 'Pencatatan servis dan riwayat pelanggan (kelompok Keuangan / CRM / Bengkel).', tiers: [
        ['Data pelanggan dan kendaraan', 'Pencatatan servis'], ['Status pekerjaan', 'Transaksi dan riwayat servis'], ['Stok suku cadang', 'Beberapa cabang', 'Laporan dan notifikasi otomatis']] },
      { n: 'Sistem Informasi Sekolah', lo: 10000000, from: true, sub: 'Cloud minimum: Advanced', d: 'Data siswa/guru/kelas, pengumuman akademik, hak akses.', tiers: [
        ['Data siswa', 'Data kelas', 'Pengguna dasar'], ['Administrasi sekolah', 'Hak akses admin dan guru', 'Laporan'], ['Modul tambahan (nilai, absensi, keuangan sekolah)', 'Banyak peran pengguna', 'Ekspor dan laporan lanjutan']] },
      { n: 'LMS', lo: 12500000, from: true, sub: 'Cloud minimum: Advanced', d: 'Kelas, materi, pengumpulan tugas, akun siswa, pantauan nilai.', tiers: [
        ['Kelas dan materi', 'Pengguna (pengajar dan siswa)'], ['Tugas', 'Evaluasi/kuis', 'Progres belajar'], ['Banyak peran dan kelas', 'Laporan lanjutan', 'Integrasi dan jumlah pengguna besar (melalui analisis)']] },
      { n: 'Aplikasi Web Custom', lo: 20000000, from: true, sub: 'Cloud minimum: Dedicated', d: 'Dibangun sesuai alur kerja dan spesifikasi yang disepakati.' },
    ] },
    ],
    tambahan: ['Penambahan modul', 'Integrasi API / pembayaran / kurir', 'PWA / versi instalasi ponsel', 'Impor dan pembersihan data awal', 'Pelatihan admin daring 60 menit'],
    notes: ['Keuangan, CRM, dan Bengkel termasuk satu kelompok harga (mulai Rp7.500.000): pencatatan transaksi dasar, riwayat pelanggan, atau servis. Rincian fitur per kelompok adalah contoh cakupan.', 'Harga final ditentukan setelah analisis modul, alur kerja, integrasi, migrasi data, dan kebutuhan keamanan. Sistem multi-modul, multi-cabang, integrasi kompleks, atau jumlah pengguna besar wajib melalui analisis kebutuhan dan penawaran khusus.', PROMO_NOTE],
    seo: { title: 'Jasa Pembuatan Aplikasi Bisnis & Sistem Informasi — Harga Promo & Normal | RUtusdev', desc: 'Promo: sistem absensi mulai Rp4 juta, pendaftaran online Rp4,5 juta, inventaris Rp5 juta, keuangan/CRM/bengkel Rp7,5 juta, sekolah Rp10 juta, LMS Rp12,5 juta, aplikasi custom Rp20 juta.' },
  },
  {
    slug: 'hosting-cloud', kind: 'price', group: 'setelah', no: '05', title: 'Hosting hemat & layanan cloud bulanan', short: 'Hosting & cloud bulanan', icon: 'cloud',
    headline: 'Rp35 rb – Rp499 rb/bln', summary: 'Pilihan hosting mengikuti jenis aplikasi: shared hosting untuk website ringan, cloud terkelola untuk aplikasi dinamis yang butuh API, database, penyimpanan, backup, dan pemantauan.',
    points: ['Shared Hemat Rp35 rb/bln, Shared Pro Rp65 rb/bln', 'Cloud Lite, Business, Advanced, Dedicated', 'Pengguna bersamaan adalah target, bukan jaminan'],
    groups: [{ items: [
      { n: 'Shared Hemat', txt: 'Rp35.000/bln (Rp420.000/tahun)', spec: { simpan: 'Penyimpanan 500 MB; SSL jika tersedia', backup: 'Tanpa backup harian otomatis', pengguna: '–', cocok: 'Website sederhana' }, d: 'Penyimpanan 500 MB, SSL jika tersedia, website sederhana. Tanpa backup harian otomatis. Dibayar tahunan di muka.' },
      { n: 'Shared Pro', txt: 'Rp65.000/bln (Rp780.000/tahun)', spec: { simpan: 'Penyimpanan 1,5 GB; database bersama 250 MB; SSL', backup: 'Bulanan sesuai provider', pengguna: '–', cocok: 'Website ringan dengan konten kelola sendiri' }, d: 'Penyimpanan 1,5 GB, database bersama 250 MB, SSL, backup bulanan sesuai provider. Dibayar tahunan di muka.' },
      { n: 'Cloud Lite', lo: 75000, hi: 99000, per: '/bulan', spec: { simpan: 'CDN/SSL dan optimasi sesuai arsitektur', backup: 'Sesuai arsitektur', pengguna: '–', cocok: 'Profil atau landing page; bukan untuk aplikasi database berat' }, d: 'Website profil/landing page; CDN/SSL dan optimasi sesuai arsitektur. Bukan untuk aplikasi database berat.' },
      { n: 'Cloud Business', lo: 299000, per: '/bulan', spec: { simpan: 'Database 500 MB; file 3 GB; 300 email notifikasi/bulan', backup: 'Mingguan, simpan 4 minggu', pengguna: 'Hingga 30', cocok: 'Website dinamis, toko online, panel admin' }, d: 'Alokasi target: DB 500 MB, file 3 GB, 300 email notifikasi/bulan, backup mingguan retensi 4 minggu; target awal hingga 30 pengguna bersamaan.' },
      { n: 'Cloud Advanced', lo: 499000, per: '/bulan', spec: { simpan: 'Database 1 GB; file 10 GB; 1.000 email/bulan', backup: 'Harian, simpan 14 hari', pengguna: 'Hingga 100', cocok: 'Aplikasi operasional dan database aktif' }, d: 'Alokasi target: DB 1 GB, file 10 GB, 1.000 email/bulan, backup harian retensi 14 hari; target awal hingga 100 pengguna bersamaan.' },
      { n: 'Cloud Dedicated', lo: 750000, txt: 'Mulai Rp750.000/bulan + server', spec: { simpan: 'CPU, RAM, database, storage, dan bandwidth ditentukan lewat asesmen', backup: 'Ditentukan lewat asesmen', pengguna: 'Sesuai pengujian', cocok: 'Skala besar atau custom' }, d: 'Pengelolaan teknis mulai Rp750.000/bulan ditambah server. CPU, RAM, DB, storage, backup, bandwidth ditentukan lewat asesmen.' },
    ] }],
    notes: ['Angka pengguna bersamaan merupakan target layanan awal, bukan jaminan jumlah akun atau pengunjung. Kapasitas aktual dipengaruhi ukuran halaman, cache, query database, CPU/RAM, bandwidth, dan pola akses. Kuota disepakati dalam penawaran. RUtusdev memberi pemberitahuan pada 80% pemakaian; peningkatan kapasitas/biaya hanya setelah persetujuan pelanggan.', 'Tarif belum termasuk domain. Shared dibayar tahunan di muka; Cloud dibayar bulanan. Kuota adalah alokasi layanan RUtusdev dan tetap tunduk pada batas provider. Peningkatan kapasitas berdasarkan metrik dan persetujuan pelanggan, bukan klaim unlimited.'],
    seo: { title: 'Hosting Hemat & Cloud Bulanan — Harga | RUtusdev', desc: 'Shared Hemat Rp35.000/bulan, Shared Pro Rp65.000, Cloud Lite Rp75–99 rb, Cloud Business Rp299.000, Cloud Advanced Rp499.000, Cloud Dedicated mulai Rp750.000 per bulan + server.' },
  },
  {
    slug: 'pemeliharaan', kind: 'price', group: 'setelah', no: '06', title: 'Pemeliharaan & bantuan teknis', short: 'Pemeliharaan & dukungan', icon: 'shield',
    headline: 'Rp250 rb – Rp1 jt/bln', summary: 'Paket bulanan dengan jatah jam kerja: pemeriksaan berkala, pembaruan keamanan, bantuan teknis, dan pengecekan backup agar website dan aplikasi tetap sehat setelah live.',
    points: ['Basic 1 jam, Business 2 jam, Priority 4 jam per bulan', 'Balasan awal maks. 2 hari, 1 hari, atau 4 jam kerja', 'Di luar jatah Rp225.000/jam setelah persetujuan'],
    groups: [{ items: [
      { n: 'Pemeliharaan 1 jam — Basic', lo: 250000, per: '/bulan', spec: { nama: 'Basic', jatah: '1 jam', isi: 'Pengecekan sistem bulanan, pembaruan keamanan ringan, bantuan jam kerja.', balasan: 'Maks. 2 hari kerja' }, d: 'Pengecekan sistem bulanan, pembaruan keamanan ringan, bantuan jam kerja; balasan awal maksimal 2 hari kerja.' },
      { n: 'Pemeliharaan 2 jam — Business', lo: 500000, per: '/bulan', spec: { nama: 'Business', jatah: '2 jam', isi: 'Basic + pemeriksaan log error, pengecekan backup bulanan, bantuan terjadwal.', balasan: 'Maks. 1 hari kerja' }, d: 'Basic + pemeriksaan log error, pengecekan backup bulanan, bantuan terjadwal; balasan awal maksimal 1 hari kerja.' },
      { n: 'Pemeliharaan 4 jam — Priority', lo: 1000000, per: '/bulan', spec: { nama: 'Priority', jatah: '4 jam', isi: 'Business + prioritas antrean, uji pemulihan backup tiap 3 bulan, laporan ringkas.', balasan: 'Maks. 4 jam kerja' }, d: 'Business + prioritas antrean, uji pemulihan backup tiap 3 bulan, laporan ringkas; balasan awal maksimal 4 jam kerja.' },
      { n: 'Pekerjaan di luar jatah', lo: 225000, per: '/jam', d: 'Perubahan desain, fitur baru, input konten, atau bantuan tanpa paket pemeliharaan; dikenakan setelah estimasi dan persetujuan.' },
    ] }],
    notes: ['Jatah jam berlaku pada bulan berjalan dan tidak diakumulasikan. Waktu respons adalah target balasan awal, bukan jaminan masalah selesai dalam periode tersebut.', 'Pemeliharaan tidak mencakup pembuatan fitur baru, perubahan besar desain/alur, penambahan modul, migrasi besar, biaya layanan pihak ketiga, atau pekerjaan di luar jatah jam paket.'],
    seo: { title: 'Pemeliharaan Website & Aplikasi — Harga Bulanan | RUtusdev', desc: 'Pemeliharaan Basic Rp250.000, Business Rp500.000, Priority Rp1.000.000 per bulan dengan jatah jam kerja. Di luar jatah Rp225.000/jam.' },
  },
  {
    slug: 'layanan-tambahan', kind: 'price', group: 'setelah', no: '07', title: 'Layanan tambahan', short: 'Layanan tambahan', icon: 'plus',
    headline: 'Mulai Rp300 rb', summary: 'Modul tambahan, integrasi API/pembayaran/kurir, PWA, impor data awal, dan pelatihan admin — dipilih hanya saat dibutuhkan.',
    points: ['Penambahan modul mulai Rp1,5 jt', 'Integrasi API/pembayaran/kurir Rp1,5–2,5 jt', 'PWA mulai Rp3,5 jt'],
    groups: [{ items: [
      { n: 'Penambahan modul', lo: 1500000, from: true },
      { n: 'Integrasi API / pembayaran / kurir', lo: 1500000, hi: 2500000 },
      { n: 'PWA / versi instalasi ponsel', lo: 3500000, from: true },
      { n: 'Impor dan pembersihan data awal', lo: 500000, from: true },
      { n: 'Pelatihan admin daring 60 menit', lo: 300000, from: true },
    ] }],
    notes: ['Domain dibayar terpisah dan idealnya didaftarkan atas nama dan akun pelanggan; biaya registrasi dan perpanjangan tidak termasuk harga pembuatan. Lisensi, email/SMS/WhatsApp API, payment gateway, dan layanan eksternal juga dibayar terpisah.'],
    seo: { title: 'Layanan Tambahan Website & Aplikasi: Modul, Integrasi, PWA | RUtusdev', desc: 'Penambahan modul mulai Rp1,5 juta, integrasi API/pembayaran/kurir Rp1,5–2,5 juta, PWA mulai Rp3,5 juta, impor data awal Rp500.000, pelatihan admin Rp300.000.' },
  },
  {
    slug: 'keamanan-garansi', kind: 'security', group: 'jaminan', no: '08', title: 'Keamanan, garansi & tanggung jawab', short: 'Keamanan & garansi', icon: 'lock',
    headline: 'Garansi perbaikan 30 hari', summary: 'Keamanan dibangun sejak awal, dengan tanggung jawab teknis yang jelas dan batas jaminan yang jujur.',
    points: ['Garansi perbaikan fungsi 30 hari kalender setelah peluncuran', 'Insiden akibat kesalahan kami ditangani tanpa biaya', 'Batas jaminan dijelaskan terbuka'],
    groups: [],
    notes: [],
    seo: { title: 'Jaminan Keamanan, Garansi & Tanggung Jawab | RUtusdev', desc: 'Garansi perbaikan fungsi 30 hari kalender setelah peluncuran, penanganan insiden akibat kesalahan implementasi, dan standar keamanan yang diterapkan RUtusdev.' },
  },
  {
    slug: 'ketentuan', kind: 'terms', group: 'jaminan', no: '09', title: 'Ketentuan layanan, pembayaran & alur pemesanan', short: 'Ketentuan & alur kerja', icon: 'flow',
    headline: 'DP 50% · 30% · 20%', summary: 'Ruang lingkup, pembayaran, revisi, dan serah terima ditulis jelas sejak penawaran, sehingga Anda tahu apa yang dibayar dan dijamin.',
    points: ['6 langkah: konsultasi sampai serah terima', 'Pembayaran bertahap 50% / 30% / 20%', 'Harga promo dengan komitmen Cloud 12 bulan'],
    groups: [],
    notes: [],
    seo: { title: 'Ketentuan Layanan, Pembayaran & Alur Pemesanan | RUtusdev', desc: 'Pembayaran 50% uang muka, 30% setelah demo, 20% pelunasan sebelum peluncuran ke domain utama. Alur 6 langkah, harga promo, kepemilikan data dan kode, serta garansi.' },
  },
];

// Kartu kategori pembuatan: rentang harga promo dan normal DIHITUNG dari harga paket (promo × NORMAL_FACTOR), bukan diketik ulang.
const rbjt = (n: number) => (n >= 1e6 ? `Rp${(n / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 2 })} jt` : `Rp${Math.round(n / 1e3)} rb`);
for (const k of KATALOG) {
  const prices = k.groups.filter(g => g.promo).flatMap(g => g.items).map(i => i.lo).filter((n): n is number => n != null);
  if (!prices.length) continue;
  const lo = Math.min(...prices), hi = Math.max(...prices);
  k.headline = `Mulai ${rbjt(lo)} – ${rbjt(hi)}`; k.headNormal = `${rbjt(lo * NORMAL_FACTOR)} – ${rbjt(hi * NORMAL_FACTOR)}`;
}

export const KATALOG_NOTE = 'Harga dalam Rupiah (IDR), merupakan panduan harga awal dan harga promo bagi pelanggan Cloud Lite, Business, atau Advanced dengan komitmen 12 bulan pertama. Harga final dapat berubah setelah analisis kebutuhan teknis dan persetujuan ruang lingkup.';

export const PRINSIP: [string, string][] = [
  ['Pembuatan terpisah dari biaya lain', 'Biaya pembuatan dipisahkan dari domain, hosting/cloud, dan pemeliharaan, sehingga Anda tahu apa yang dibayar.'],
  ['Harga awal terjangkau, ruang lingkup jelas', 'Harga berdasarkan paket dan ruang lingkup yang disepakati tertulis. Tidak ada fitur di luar kesepakatan yang dianggap otomatis termasuk.'],
  ['Infrastruktur sesuai kebutuhan', 'Infrastruktur berbayar dipilih sesuai kebutuhan teknis, bukan dipaksakan untuk semua website: shared hosting untuk website ringan, cloud terkelola untuk aplikasi dinamis.'],
  ['Batas jaminan yang jelas', 'Garansi, target kapasitas, dan waktu respons dijelaskan terbuka; target bukan jaminan performa absolut.'],
];

export const KEAMANAN: [string, string][] = [
  ['Akun & akses', 'Hak akses berbasis peran; prinsip least privilege; pengamanan akun admin; tidak membagikan kredensial.'],
  ['Data & database', 'Validasi input; pembatasan akses data; penerapan RLS/otorisasi server bila relevan; pemisahan data pelanggan/tenant.'],
  ['Rahasia sistem', 'API key dan secret disimpan di environment/server; secret sensitif tidak ditanam di frontend atau repositori publik.'],
  ['Aplikasi & API', 'Validasi sisi server; pemeriksaan otorisasi; proteksi endpoint; rate limiting sesuai kebutuhan; penanganan error yang tidak membocorkan detail sensitif.'],
  ['Rilis & pemeliharaan', 'Pemeriksaan dependency dan konfigurasi; pengujian fungsi utama; pembaruan keamanan yang kompatibel; backup dan uji pemulihan sesuai paket.'],
  ['Komunikasi insiden', 'Pemberitahuan kepada pelanggan; isolasi masalah; investigasi akar masalah; pemulihan dan catatan tindakan.'],
];
export const KEAMANAN_NOTE = 'SSL bukan jaminan keamanan menyeluruh: pengamanan juga mencakup kontrol akses, pembaruan, backup, kredensial, dan praktik pengguna. Backup bukan pengganti ekspor data dan uji pemulihan. Kontrol yang digunakan menyesuaikan teknologi, risiko, dan paket. Audit penetrasi independen, sertifikasi, pemantauan SOC 24/7, WAF berbayar, serta disaster recovery tingkat enterprise tidak otomatis termasuk kecuali tertulis dalam kontrak.';

export const GARANSI: [string, string, string][] = [
  ['A', 'Garansi perbaikan fungsi', 'Garansi perbaikan fungsi berlaku 30 hari kalender setelah peluncuran untuk ketidaksesuaian terhadap ruang lingkup yang disepakati tertulis dan dapat direproduksi. Perbaikan atas pekerjaan penyedia dilakukan tanpa biaya tambahan. Garansi tidak mencakup fitur baru, perubahan oleh pihak lain, kelalaian pengelolaan akun, atau gangguan pihak ketiga.'],
  ['B', 'Jika website diretas atau terjadi insiden keamanan', 'Penyedia bertanggung jawab melakukan pemeriksaan dan penanganan tanpa biaya tambahan apabila investigasi menunjukkan insiden disebabkan oleh kesalahan kode, konfigurasi, kontrol akses, atau kelalaian implementasi yang menjadi tanggung jawab penyedia. Penanganan meliputi pembatasan dampak, perbaikan celah, pemulihan dari backup yang tersedia, dan pengujian ulang sesuai kondisi teknis.'],
  ['C', 'Kewajiban penyedia', 'Menerima laporan; melakukan triase; menjelaskan temuan awal; memperbaiki penyebab yang berada dalam kendali penyedia; serta menyampaikan ringkasan tindakan. Target waktu balasan awal mengikuti paket pemeliharaan yang dipilih (maks. 2 hari kerja, 1 hari kerja, atau 4 jam kerja). Tanpa paket pemeliharaan, bantuan dikenakan Rp225.000/jam setelah estimasi dan persetujuan.'],
  ['D', 'Kondisi yang tidak otomatis menjadi tanggung jawab penyedia', 'Insiden akibat password/OTP/API key pelanggan bocor; perangkat/email pelanggan diambil alih; tindakan pelanggan atau pihak lain; plugin/kode yang dipasang pihak lain; perubahan langsung di server/database tanpa persetujuan; layanan cloud/domain/provider pihak ketiga bermasalah; serangan yang mengeksploitasi celah baru pada layanan eksternal; atau force majeure. Penyedia tetap dapat membantu investigasi dan pemulihan, tetapi biaya pihak ketiga atau pekerjaan di luar kendali penyedia dapat ditagihkan setelah persetujuan pelanggan.'],
  ['E', 'Batas jaminan yang jujur', 'Tidak ada sistem yang dapat dijamin 100% bebas dari peretasan, gangguan, kehilangan data, atau downtime. Jaminan ini adalah komitmen standar pengamanan, respons, dan perbaikan atas kesalahan yang menjadi tanggung jawab penyedia, bukan janji bahwa serangan tidak akan pernah terjadi. Target respons dan kapasitas adalah target layanan, bukan jaminan. Pemulihan data bergantung pada keberadaan, kondisi, dan jadwal backup yang termasuk dalam paket.'],
];

export const KETENTUAN: string[] = [
  'Harga di tabel adalah harga promo bagi pelanggan Cloud Lite, Business, atau Advanced dengan komitmen 12 bulan pertama. Pelanggan Shared Hemat/Pro atau tanpa komitmen 12 bulan memakai harga normal, yaitu 2 kali harga promo. Harga dan ruang lingkup final dikonfirmasi dalam penawaran tertulis.',
  'Jika pelanggan mengakhiri langganan Cloud sebelum masa komitmen 12 bulan selesai, selisih diskon biaya pembuatan diselesaikan secara proporsional sesuai perjanjian/penawaran. Simulasi perhitungan diberikan sebelum persetujuan pelanggan.',
  'Pengerjaan dimulai setelah fitur, jadwal, materi, dan kriteria penerimaan disetujui tertulis. Teks, foto, logo, dan materi final disediakan pelanggan.',
  'Domain dibayar terpisah dan didaftarkan atas nama pelanggan untuk memperjelas kepemilikan dan perpanjangan.',
  'Hosting dan cloud dipilih sesuai kebutuhan teknis. Shared dibayar tahunan di muka; Cloud dibayar bulanan. Kuota adalah alokasi layanan RUtusdev dan tetap tunduk pada batas provider. Peningkatan kapasitas hanya setelah persetujuan pelanggan, bukan klaim unlimited.',
  'Pembayaran hosting/langganan melalui transfer bank ke rekening resmi RUtusdev. Bukti pembayaran diunggah melalui portal atau kanal resmi. Status layanan diperbarui setelah admin mencocokkan mutasi rekening; bukti transfer saja tidak otomatis mengaktifkan layanan.',
  'Biaya pihak ketiga seperti domain, lisensi, email/SMS/WhatsApp API, payment gateway, dan layanan eksternal dibayar terpisah.',
  'Di luar paket: fitur baru, perubahan alur setelah persetujuan, input massal, migrasi kompleks, desain ulang besar, dan biaya pihak ketiga. Pekerjaan tersebut dikenakan Rp225.000/jam atau sesuai penawaran setelah estimasi dan persetujuan.',
  'Data usaha, database transaksi, daftar pelanggan, dan domain yang didaftarkan atas nama pelanggan merupakan milik pelanggan dan dapat diekspor sesuai mekanisme layanan. Paket standar memberikan hak pakai aplikasi selama layanan berjalan; kode inti tetap dimiliki RUtusdev kecuali ada kesepakatan pengalihan tertulis. Source code penuh dapat dinegosiasikan untuk proyek Custom.',
  'Backup: jadwal dan retensi ditulis di penawaran. Backup bukan pengganti ekspor data dan uji pemulihan.',
  'Garansi perbaikan fungsi 30 hari kalender setelah peluncuran berlaku untuk ketidaksesuaian terhadap ruang lingkup, dan tidak menghapus kewajiban pelanggan menjaga akun serta menggunakan sistem sesuai petunjuk.',
  'Ruang lingkup yang dicantumkan secara tertulis dalam penawaran: jumlah halaman, modul, peran pengguna, laporan, integrasi, revisi, materi, dan jadwal.',
];
export const PEMBAYARAN: [string, number, string][] = [
  ['Uang muka', 50, 'Saat proyek dimulai'],
  ['Setelah demo', 30, 'Demo/uji coba sesuai ruang lingkup'],
  ['Pelunasan', 20, 'Sebelum peluncuran ke domain utama'],
];
export const ALUR: [string, string][] = [
  ['Konsultasi', 'Konsultasi kebutuhan dan pemetaan proses usaha.'],
  ['Penawaran tertulis', 'Fitur, biaya, timeline, hosting, dan batas penggunaan ditulis jelas.'],
  ['Persetujuan & uang muka', 'Persetujuan penawaran dan pembayaran uang muka 50%.'],
  ['Pengerjaan, demo & pengujian', 'Pengerjaan, demo, dan pengujian bersama pelanggan (pembayaran 30%).'],
  ['Pelunasan & peluncuran', 'Pelunasan 20% sebelum peluncuran ke domain utama.'],
  ['Serah terima', 'Serah terima, panduan penggunaan, dan layanan lanjutan bila dipilih.'],
];
export const KATALOG_CLOSING = 'Katalog ini merupakan panduan harga awal. Harga final dapat berubah setelah analisis kebutuhan teknis dan persetujuan ruang lingkup. Target kapasitas adalah batas layanan yang disepakati, bukan jaminan performa absolut. Penawaran tertulis menjadi dokumen acuan final.';

export const katalogBySlug = (s: string) => KATALOG.find(k => k.slug === canonicalSlug(s));

// Nama kategori pada tautan/ nilai formulir lama (istilah teknis). Alamat lama dialihkan (301) ke slug baru oleh Worker; nilai formulir lama tetap
// dikenali agar prospek yang sudah tersimpan di database tetap punya label di dashboard admin.
export const SLUG_LAMA: Record<string, string> = {
  'website-statis': 'website-profil',
  'website-dinamis': 'website-kelola-sendiri',
  'aplikasi-web': 'aplikasi-bisnis',
  'cloud-server': 'hosting-cloud',
};
export const canonicalSlug = (s: string): string => SLUG_LAMA[s] ?? s;

// Pemilih kebutuhan: "usaha saya butuh apa?" → kategori + paket awal yang disarankan. Dipakai landing (Catalog.tsx), halaman /layanan, dan chatbot.
export interface KNeed { id: string; q: string; slug: string; paket: string; why: string }
export const KEBUTUHAN: KNeed[] = [
  { id: 'tampil', q: 'Saya ingin usaha saya tampil dan dikenal online', slug: 'website-profil', paket: 'Company Profile', why: 'Cukup website profil: profil usaha, layanan, galeri, kontak, dan tombol WhatsApp. Tidak perlu login atau database.' },
  { id: 'jualan', q: 'Saya ingin berjualan online', slug: 'toko-online', paket: 'Store Starter', why: 'Mulai dari toko dengan katalog dan pemesanan lewat WhatsApp. Naik ke checkout, lalu payment gateway dan stok bila sudah ramai.' },
  { id: 'konten', q: 'Saya ingin mengelola konten sendiri (blog, berita, sekolah)', slug: 'website-kelola-sendiri', paket: 'Blog / Portal Berita', why: 'Website dengan panel admin: Anda menambah artikel, pengumuman, dan galeri sendiri tanpa menghubungi developer.' },
  { id: 'operasional', q: 'Saya ingin merapikan pekerjaan harian (absensi, stok, pendaftaran, keuangan)', slug: 'aplikasi-bisnis', paket: 'Sistem Absensi', why: 'Aplikasi yang mengikuti alur kerja Anda. Harga bergantung jenis sistem: absensi, pendaftaran, inventaris, keuangan/CRM/bengkel, sekolah, atau LMS.' },
  { id: 'rawat', q: 'Website saya sudah ada, saya butuh perawatan', slug: 'pemeliharaan', paket: 'Pemeliharaan 1 jam — Basic', why: 'Paket bulanan dengan jatah jam kerja: pengecekan, pembaruan keamanan, dan bantuan teknis.' },
  { id: 'hosting', q: 'Saya hanya butuh hosting atau server', slug: 'hosting-cloud', paket: 'Shared Hemat', why: 'Shared untuk website ringan; Cloud untuk aplikasi dinamis yang butuh database, backup, dan pemantauan.' },
  { id: 'tambah', q: 'Saya butuh fitur atau integrasi tambahan', slug: 'layanan-tambahan', paket: 'Penambahan modul', why: 'Modul baru, integrasi API/pembayaran/kurir, PWA, impor data, atau pelatihan admin: dipilih hanya saat dibutuhkan.' },
];
export interface NeedView { need: KNeed; cat: KCat; item: KItem; promo: string; normal: string | null; hosting: string }
/** Tampilan siap pakai untuk satu kebutuhan: paket awal, harga promo, harga normal (bila kategori pembuatan), dan hosting minimum. */
export function needView(n: KNeed): NeedView {
  const f = findItem(n.slug, n.paket);
  if (!f) throw new Error(`katalog: paket "${n.paket}" tidak ada di ${n.slug}`);
  return { need: n, cat: f.cat, item: f.item, promo: price(f.item), normal: f.group.promo ? normalPrice(f.item) : null, hosting: hostingOf(f.item) };
}
const lowMulai = (t: string) => t.replace(/^Mulai/, 'mulai');
/** Satu kalimat ringkas untuk satu kebutuhan (chatbot): kategori, paket awal, harga promo dan normal. */
export function needText(n: KNeed): string {
  const v = needView(n);
  return `${v.cat.short} (/layanan/${v.cat.slug}), mulai dari ${v.item.n}: ${v.normal ? `promo ${lowMulai(v.promo)}, normal ${lowMulai(v.normal)}` : lowMulai(v.promo)}`;
}
/** Petunjuk harga singkat untuk menu navigasi: kategori pembuatan ditandai "promo". */
export const promoHint = (k: KCat): string => (k.headNormal ? `promo ${k.headline.replace(/^Mulai/, 'mulai')}` : k.headline);
/** Ringkasan harga per kategori untuk teks: kategori pembuatan menyebut promo dan normal. */
export const headlineText = (k: KCat): string => (k.headNormal ? `promo ${k.headline.replace(/^Mulai/, 'mulai')}, normal ${k.headNormal}` : k.headline);
/** Cari item katalog menurut slug kategori dan nama paket (untuk pemilih kebutuhan). */
export function findItem(slug: string, name: string): { cat: KCat; group: KGroup; item: KItem } | null {
  const cat = KATALOG.find(k => k.slug === slug);
  if (!cat) return null;
  for (const group of cat.groups) { const item = group.items.find(i => i.n === name); if (item) return { cat, group, item }; }
  return null;
}
