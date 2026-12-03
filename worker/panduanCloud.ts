// Artikel panduan: "Jasa Pembuatan Website dan Aplikasi dengan Cloud Hosting Sesuai Kebutuhan Traffic dan Pengguna".
// Hanya tampil jika pengunjung membuka alamatnya (kartunya ada di daftar /articles dan landing). Dirender server, tanpa database.
// Harga, paket hosting, dan kuota mengikuti PDF "Katalog Layanan & Daftar Harga — Revisi 2026" (shared/katalog2026.ts).
import { INFOGRAFIS } from './caraKerjaSvg';
import { WEB_PROFIL, WEB_PROFIL_NOTE, WEB_PANEL_TOKO, TOKO_NOTE, APLIKASI, APLIKASI_NOTES, TAMBAHAN, HOSTING, HOSTING_NOTE, PEMELIHARAAN, PEMELIHARAAN_NOTE, HARGA_PROMO, AKHIRI_DINI, BAYAR_HOSTING } from '../shared/katalog2026';
import { PANDUAN_SLUG, PANDUAN_PATH, PANDUAN_LABEL, PANDUAN_TITLE, PANDUAN_COVER } from '../shared/panduanMeta';
export { PANDUAN_SLUG, PANDUAN_PATH, PANDUAN_LABEL };

const TITLE = 'Jasa Pembuatan Website & Aplikasi Profesional dengan Cloud Hosting';
const DESC = 'Layanan pembuatan website, company profile, toko online, dan aplikasi web dengan hosting sesuai kebutuhan: Shared Hemat Rp35.000/bulan, Cloud Business, Cloud Advanced, hingga Dedicated. Lengkap dengan daftar harga katalog 2026.';
const H1 = PANDUAN_TITLE;

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const p = (t: string) => `<p>${esc(t)}</p>`;
const ul = (a: string[]) => `<ul>${a.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
const ol = (a: string[]) => `<ol>${a.map(x => `<li>${esc(x)}</li>`).join('')}</ol>`;
const h2 = (id: string, t: string) => `<h2 id="${id}">${esc(t)}</h2>`;
const h3 = (t: string) => `<h3>${esc(t)}</h3>`;
const table = (head: string[], rows: string[][]) => `<div class="kt-tw" tabindex="0" role="region" aria-label="Tabel"><table class="kt-table"><thead><tr>${head.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => i ? `<td>${esc(c)}</td>` : `<th scope="row">${esc(c)}</th>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const note = (t: string) => `<aside class="kt-note"><span aria-hidden="true">i</span><p>${esc(t)}</p></aside>`;
const small = (t: string) => `<p class="kt-small">${esc(t)}</p>`;

// Sampul ringkasan (WebP 836/1672 px, ukuran tetap agar halaman tidak melompat). Teks pendek di gambar dirangkum juga di caption.
const IMG_W = 1672, IMG_H = 941;
const hero = (alt: string, cap: string) => {
  const src = `${PANDUAN_COVER}.webp`;
  return `<figure class="ar-fig"><a href="${src}" target="_blank" rel="noopener" aria-label="Buka gambar ukuran penuh: ${esc(alt)}"><img src="${src}" srcset="${PANDUAN_COVER}-836.webp 836w, ${src} 1672w" sizes="(min-width: 1120px) 1040px, calc(100vw - 40px)" width="${IMG_W}" height="${IMG_H}" alt="${esc(alt)}" fetchpriority="high"></a><figcaption>${esc(cap)}</figcaption></figure>`;
};
// Infografis SVG (sama dengan halaman /cara-kerja) disisipkan inline agar memakai font situs; tautan "buka penuh" ke berkas SVG yang sama.
const split = (key: string, file: string, label: string, cap: string, side: string) =>
  `<div class="ck-split"><figure class="ck-fig" aria-label="${esc(label)}"><div class="ck-img">${INFOGRAFIS[key]}</div>` +
  `<figcaption>${esc(cap)} <a href="/infografis/${file}.svg" target="_blank" rel="noopener">Buka gambar ukuran penuh ↗</a></figcaption></figure><div class="ck-side">${side}</div></div>`;

const FAQ: [string, string][] = [
  ['Apakah website company profile harus menggunakan server berbayar mahal?', 'Tidak. Website ringan seperti landing page atau company profile cukup memakai Shared Hemat (Rp35.000/bulan), Shared Pro (Rp65.000/bulan), atau Cloud Lite (Rp75.000–99.000/bulan). Cloud terkelola dipakai untuk aplikasi dinamis yang membutuhkan API, database, penyimpanan, backup, dan pemantauan.'],
  ['Berapa pengguna bersamaan yang didukung Cloud Business dan Cloud Advanced?', 'Target awal Cloud Business hingga 30 pengguna bersamaan dan Cloud Advanced hingga 100 pengguna bersamaan. Angka ini target layanan, bukan jaminan. Kapasitas aktual bergantung pada ukuran halaman, cache, query database, CPU/RAM, bandwidth, dan pola akses.'],
  ['Apakah 1.000 pengguna harus menggunakan server dedicated?', 'Tidak selalu. Jika pengguna tidak mengakses aplikasi secara bersamaan dan aktivitas database ringan, Cloud Advanced dapat mencukupi. Pengujian beban diperlukan sebelum menentukan kebutuhan server.'],
  ['Apakah kapasitas bisa ditambah? Apakah biaya naik otomatis?', 'Kapasitas bisa ditingkatkan. RUtusdev memberi pemberitahuan saat pemakaian mencapai 80%, dan peningkatan kapasitas atau biaya hanya dilakukan setelah pelanggan menyetujui.'],
  ['Apakah biaya hosting sudah termasuk domain?', 'Tidak. Domain dibayar terpisah dan sebaiknya didaftarkan atas nama pelanggan sendiri agar kepemilikan dan perpanjangannya jelas.'],
  ['Kenapa harga pembuatan bisa berbeda untuk paket yang sama?', HARGA_PROMO],
  ['Bagaimana cara membayar hosting atau langganan?', BAYAR_HOSTING],
  ['Apakah ada garansi jika website mengalami bug atau diretas?', 'Ada garansi perbaikan fungsi selama 30 hari kalender setelah peluncuran untuk ketidaksesuaian terhadap ruang lingkup. Tidak ada sistem yang dijamin 100% kebal peretasan; penanganan insiden dilakukan berdasarkan hasil investigasi dan akar masalah sesuai ketentuan kerja sama.'],
];

const TOC: [string, string][] = [
  ['layanan', 'Jenis layanan website dan aplikasi'], ['kapan-cloud', 'Kapan website membutuhkan cloud atau server?'], ['kapasitas', 'Paket hosting dan kapasitasnya'],
  ['paket', 'Rincian paket hosting'], ['pengguna-bersamaan', 'Pengguna bersamaan vs jumlah akun'], ['storage', 'Penyimpanan dan backup'], ['cloudflare-supabase', 'Cloudflare dan Supabase'],
  ['upgrade', 'Kapan perlu upgrade paket'], ['keamanan', 'Keamanan dan tanggung jawab'], ['harga', 'Daftar harga katalog 2026'], ['alur', 'Alur pemesanan'], ['faq', 'Pertanyaan umum'],
];

export function panduanCloud(origin: string) {
  const path = PANDUAN_PATH;
  const body = [
    `<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Beranda</a><i>›</i><a href="/jasa">Jasa</a><i>›</i><span>Cloud hosting</span></nav>`,
    `<article class="ar"><header class="kt-head"><p class="kt-tag">Panduan</p><h1>${esc(H1)}</h1>`,
    `<p class="lead">Website bukan hanya sarana memperkenalkan bisnis. Saat ini, website dapat menjadi pusat informasi, katalog produk, sistem pemesanan, pengelolaan pelanggan, hingga operasional perusahaan.</p>`,
    `<p class="cta"><a class="btn btn-blue" href="/#contact">Konsultasi &amp; minta estimasi</a><a class="btn btn-line" href="/cara-kerja">Cara kerja &amp; biaya</a></p></header>`,
    hero('Ringkasan paket hosting RUtusdev: Shared Hemat Rp35 ribu per bulan, Cloud Business Rp299 ribu, Cloud Advanced Rp499 ribu, dan Cloud Dedicated mulai Rp750 ribu per bulan', 'Ringkasan paket hosting: Shared Hemat Rp35.000/bulan, Cloud Business Rp299.000/bulan, Cloud Advanced Rp499.000/bulan, dan Cloud Dedicated mulai Rp750.000/bulan ditambah server. Domain dibayar terpisah.'),
    `<nav class="ar-toc" aria-label="Daftar isi"><b>Daftar isi</b><ol>${TOC.map(([id, t]) => `<li><a href="#${id}">${esc(t)}</a></li>`).join('')}</ol></nav>`,

    p('Namun, tidak semua website membutuhkan server dengan kapasitas besar. Website company profile yang hanya menampilkan informasi tentu memiliki kebutuhan infrastruktur berbeda dengan aplikasi absensi, toko online, sistem pendaftaran, atau aplikasi database yang digunakan ratusan hingga ribuan orang.'),
    p('Karena itu, layanan pengembangan website dan aplikasi kami memisahkan biaya pembuatan dari domain, hosting/cloud, dan pemeliharaan. Pelanggan tidak harus membayar cloud mahal apabila website masih dapat berjalan baik di shared hosting atau paket ringan, dan tetap punya jalur peningkatan ketika bisnis berkembang.'),
    p('Kami menyediakan layanan pembuatan website profesional, website dinamis, toko online, dan aplikasi berbasis web dengan pilihan hosting yang mengikuti jenis aplikasi, bukan dipaksakan untuk semua website.'),

    h2('layanan', 'Jenis Layanan Website dan Aplikasi'),
    h3('1. Website Landing Page dan Company Profile'),
    p('Cocok untuk UMKM, kontraktor, bengkel, perusahaan jasa, lembaga pendidikan, organisasi, dan bisnis yang membutuhkan identitas digital profesional. Paket tersedia mulai Rp375.000 (Landing Page Starter) hingga Company Profile Pro dan Katalog Produk mulai Rp1.750.000. Fitur yang dapat disediakan antara lain:'),
    ul(['Profil perusahaan atau usaha.', 'Informasi produk dan layanan.', 'Galeri foto dan portofolio.', 'Halaman kontak dan lokasi.', 'Tombol konsultasi atau pemesanan WhatsApp.', 'Optimasi SEO dasar (Company Profile Pro).', 'Tampilan responsif untuk smartphone dan komputer.']),
    p('Website ringan dengan konten yang tidak terlalu sering berubah umumnya tidak membutuhkan database atau server aplikasi khusus. Hosting yang disarankan adalah Shared Hemat, Shared Pro, atau Cloud Lite.'),
    h3('2. Website Dinamis dan Panel Admin'),
    p('Website dinamis memungkinkan pemilik website memperbarui informasi melalui halaman administrasi tanpa mengubah kode program. Paket mulai Rp2.000.000 (Blog/Portal Berita dan Dynamic Basic) sampai Dynamic Professional mulai Rp5.000.000. Contohnya:'),
    ul(['Website berita dan artikel.', 'Website sekolah.', 'Katalog produk yang dapat diperbarui.', 'Dashboard pengelolaan data.', 'Sistem manajemen konten.', 'Portal informasi pelanggan.']),
    p('Jenis website ini mulai membutuhkan layanan database dan backend. Hosting minimum yang disarankan adalah Shared Pro atau Cloud Business; untuk multi-akun dan hak akses berbasis peran, Cloud Advanced.'),
    h3('3. Toko Online dan E-Commerce'),
    p('Toko online membutuhkan pengelolaan data yang lebih kompleks dibandingkan company profile. Paket Store Starter mulai Rp2.500.000, Store Business mulai Rp4.500.000, Store Professional mulai Rp8.000.000, dan Store Custom mulai Rp25.000.000. Fitur yang dapat dikembangkan meliputi:'),
    ul(['Katalog dan kategori produk.', 'Keranjang belanja dan checkout.', 'Manajemen status pesanan.', 'Pengelolaan stok dan laporan transaksi (Store Professional).', 'Integrasi pembayaran dan pengiriman (biaya pihak ketiga terpisah).']),
    p('Ketika transaksi, pengguna, dan jumlah produk bertambah, kebutuhan database, penyimpanan, dan pemrosesan aplikasi juga meningkat. Karena itu, toko online yang aktif bertransaksi memakai Cloud Business atau Cloud Advanced sesuai paketnya.'),
    h3('4. Aplikasi Web dan Sistem Informasi'),
    p('Kami juga melayani pengembangan aplikasi berbasis web untuk kebutuhan operasional bisnis dan organisasi, mulai Rp4.000.000 (Sistem Absensi) hingga LMS mulai Rp12.500.000 dan Aplikasi Web Custom mulai Rp20.000.000, seperti:'),
    ul(['Sistem absensi online.', 'Sistem pendaftaran online.', 'Sistem inventaris dan stok.', 'Sistem keuangan, CRM, dan manajemen bengkel.', 'Sistem informasi sekolah.', 'Learning Management System (LMS).', 'Aplikasi database dan dashboard khusus.']),
    p('Aplikasi tersebut umumnya membutuhkan backend, database, autentikasi pengguna, pengaturan hak akses, serta mekanisme backup, sehingga hosting minimum yang disarankan adalah Cloud Advanced (Cloud Dedicated untuk aplikasi custom).'),

    h2('kapan-cloud', 'Kapan Website Membutuhkan Cloud Hosting atau Server?'),
    p('Salah satu kesalahpahaman yang sering terjadi adalah menganggap semua website harus menggunakan server berbayar mahal. Padahal, kebutuhan infrastruktur sangat bergantung pada cara website digunakan. Ada empat faktor utama yang menentukan kebutuhan cloud dan server:'),
    h3('1. Traffic website'),
    p('Traffic menunjukkan jumlah kunjungan atau permintaan halaman dalam periode tertentu. Website dengan puluhan ribu pengunjung per bulan belum tentu membutuhkan server besar apabila sebagian besar halamannya statis dan disajikan melalui CDN.'),
    h3('2. Jumlah pengguna aktif'),
    p('Jumlah akun terdaftar tidak sama dengan jumlah pengguna aktif secara bersamaan. Aplikasi dengan 5.000 akun tetapi hanya digunakan 50 orang pada waktu yang sama dapat memiliki kebutuhan berbeda dengan aplikasi yang digunakan 500 orang secara bersamaan.'),
    h3('3. Aktivitas database'),
    p('Aplikasi yang hanya menampilkan informasi memiliki beban berbeda dengan aplikasi yang terus melakukan pencatatan absensi, transaksi, pencarian data, dan pembuatan laporan.'),
    h3('4. Kebutuhan penyimpanan'),
    p('Foto produk, dokumen PDF, hasil scan, video, dan berkas pengguna memerlukan ruang penyimpanan. Semakin banyak file yang diunggah, semakin besar kebutuhan storage dan backup.'),

    h2('kapasitas', 'Paket Hosting dan Kapasitasnya'),
    split('paket', 'pilihan-paket-hosting', 'Infografis pilihan layanan dan hosting RUtusdev',
      'Lima jenis kebutuhan beserta hosting yang disarankan dan kisaran biaya per bulan: website ringan Rp35 ribu–99 ribu, konten kelola sendiri Rp65 ribu–299 ribu, toko online Rp299 ribu–499 ribu, aplikasi operasional Rp499 ribu, dan skala besar mulai Rp750 ribu plus server.',
      p('Shared hosting sesuai untuk website ringan. Cloud terkelola digunakan untuk aplikasi dinamis yang membutuhkan API, database, penyimpanan, backup, dan pemantauan.') +
      note('Angka pengguna bersamaan adalah target layanan awal, bukan jaminan jumlah akun atau pengunjung. Kapasitas aktual dipengaruhi ukuran halaman, cache, query database, CPU/RAM, bandwidth, dan pola akses. Kuota disepakati dalam penawaran.')),
    table(['Paket', 'Tarif', 'Penyimpanan & database', 'Backup', 'Pengguna bersamaan (target)', 'Cocok untuk'], HOSTING),
    small(HOSTING_NOTE),

    h2('paket', 'Rincian Paket Hosting'),
    h3('1. Shared Hemat — Rp35.000/bulan (Rp420.000/tahun)'),
    p('Untuk website sederhana. Penyimpanan 500 MB, SSL jika tersedia, tanpa backup harian otomatis. Contoh penggunaan: landing page, profil usaha, dan halaman promosi. Dibayar tahunan di muka.'),
    h3('2. Shared Pro — Rp65.000/bulan (Rp780.000/tahun)'),
    p('Untuk website ringan yang butuh ruang lebih. Penyimpanan 1,5 GB, database bersama 250 MB, SSL, dan backup bulanan sesuai provider. Cocok untuk Company Profile Pro, Blog/Portal Berita, Website Sekolah, dan Dynamic Basic. Dibayar tahunan di muka.'),
    h3('3. Cloud Lite — Rp75.000–99.000/bulan'),
    p('Untuk website profil atau landing page dengan CDN/SSL dan optimasi sesuai arsitektur. Bukan untuk aplikasi database berat.'),
    h3('4. Cloud Business — Rp299.000/bulan'),
    p('Untuk website dinamis dan toko online yang sudah membutuhkan backend serta database. Alokasi target:'),
    ul(['Database 500 MB dan file 3 GB.', '300 email notifikasi per bulan.', 'Backup mingguan dengan retensi 4 minggu.', 'Target awal hingga 30 pengguna bersamaan.']),
    p('Contoh penggunaan: website sekolah dengan panel admin, portal berita, katalog produk dinamis, Dynamic Business, serta Store Starter dan Store Business.'),
    h3('5. Cloud Advanced — Rp499.000/bulan'),
    p('Untuk aplikasi dengan aktivitas database lebih intensif dan pengguna lebih banyak. Alokasi target:'),
    ul(['Database 1 GB dan file 10 GB.', '1.000 email per bulan.', 'Backup harian dengan retensi 14 hari.', 'Target awal hingga 100 pengguna bersamaan.']),
    p('Contoh penggunaan: sistem absensi, pendaftaran online, inventaris, keuangan/CRM/bengkel, sistem informasi sekolah, LMS, Dynamic Professional, dan Store Professional.'),
    h3('6. Cloud Dedicated — mulai Rp750.000/bulan + server'),
    p('Untuk aplikasi yang membutuhkan resource lebih besar, isolasi database, atau konfigurasi khusus. Pengelolaan teknis mulai Rp750.000 per bulan ditambah server. CPU, RAM, database, storage, backup, dan bandwidth ditentukan lewat asesmen teknis, termasuk untuk Store Custom dan Aplikasi Web Custom.'),
    note('Kapasitas aktual ditentukan melalui analisis dan pengujian beban. Harga mulai Rp750.000 per bulan bukan berarti seluruh kebutuhan server besar sudah termasuk tanpa batas; biaya server dihitung berdasarkan spesifikasi aktual.'),

    h2('pengguna-bersamaan', 'Mengapa Jumlah Pengguna Bersamaan Lebih Penting daripada Jumlah Akun?'),
    p('Sebagai contoh, sebuah aplikasi sekolah memiliki 1.500 akun siswa, 100 akun guru, dan 10 akun admin. Apakah aplikasi tersebut otomatis membutuhkan server besar? Belum tentu.'),
    p('Jika sebagian besar siswa hanya membuka aplikasi pada waktu berbeda, beban server dapat relatif ringan. Namun, apabila 1.000 siswa melakukan login dan mengirim data absensi pada menit yang sama, beban backend dan database dapat meningkat tajam.'),
    table(['Kondisi', 'Akun terdaftar', 'Pengguna bersamaan', 'Paket yang relevan'], [
      ['Website profil', '0', '50 pengunjung', 'Shared Hemat / Cloud Lite'], ['Portal sekolah', '500', '20 pengguna', 'Cloud Business (target hingga 30)'],
      ['Aplikasi absensi', '1.500', '100 pengguna', 'Cloud Advanced (target hingga 100)'], ['Sistem transaksi besar', '5.000', '500 pengguna', 'Evaluasi Cloud Dedicated'],
    ]),
    small('Angka tersebut merupakan contoh klasifikasi awal. Penentuan paket akhir tetap membutuhkan pengujian performa dan analisis pola penggunaan.'),

    h2('storage', 'Penyimpanan File, Database, dan Backup'),
    p('Selain database, aplikasi juga dapat membutuhkan ruang penyimpanan untuk dokumen dan media. Database dan file storage merupakan dua komponen berbeda.'),
    p('Database digunakan untuk menyimpan data terstruktur seperti data pelanggan, data siswa, riwayat transaksi, data absensi, status pesanan, dan informasi produk. File storage digunakan untuk foto profil, foto produk, dokumen pendaftaran, file PDF, hasil scan, bukti pembayaran, dan lampiran laporan.'),
    p('Sebagai contoh, sistem pendaftaran online dengan 1.000 pendaftar mungkin hanya membutuhkan database yang relatif kecil, tetapi dapat memerlukan storage cukup besar apabila setiap peserta mengunggah beberapa dokumen.'),
    h3('Kapasitas dan backup per paket'),
    table(['Paket', 'Penyimpanan / database', 'Backup'], HOSTING.map(r => [r[0], r[2], r[3]])),
    p('Untuk menghemat biaya, file dapat dikompresi, gambar dioptimalkan ke format WebP, ukuran unggahan dibatasi, dan file lama dapat diarsipkan sesuai kebijakan pelanggan. Backup bukan pengganti ekspor data dan uji pemulihan; jadwal dan retensi ditulis di penawaran.'),

    h2('cloudflare-supabase', 'Mengapa Cloudflare dan Supabase Digunakan?'),
    p('Infrastruktur aplikasi dapat menggunakan beberapa layanan cloud yang memiliki fungsi berbeda. Cloudflare dapat digunakan untuk:'),
    ul(['Menyajikan halaman website melalui CDN.', 'Mengelola DNS.', 'Menggunakan SSL/TLS.', 'Menjalankan backend melalui Workers.', 'Membantu melindungi dan mengatur lalu lintas aplikasi.', 'Mengelola cache dan distribusi konten.']),
    p('Supabase dapat digunakan untuk:'),
    ul(['Database PostgreSQL.', 'Autentikasi pengguna.', 'Penyimpanan file.', 'Realtime.', 'Backend API.', 'Pengaturan akses data melalui Row Level Security (RLS).']),
    p('Kombinasi keduanya memungkinkan website dan aplikasi dikembangkan secara fleksibel. Website statis tidak perlu menggunakan database jika memang tidak membutuhkannya, sementara aplikasi yang mengelola banyak data dapat menggunakan backend dan database sesuai kebutuhan. Pemilihan arsitektur tidak hanya berdasarkan jumlah pengunjung, tetapi juga kebutuhan keamanan, kompleksitas aplikasi, dan intensitas transaksi.'),

    h2('upgrade', 'Kapan Pelanggan Harus Upgrade Paket Cloud?'),
    p('Upgrade direkomendasikan apabila terjadi salah satu kondisi berikut:'),
    ol(['Traffic aktual secara konsisten mendekati atau melewati target paket.', 'Pengguna aktif bersamaan sering melebihi kapasitas yang ditetapkan.', 'Database mendekati batas penyimpanan.', 'File storage semakin penuh.', 'Aplikasi mengalami perlambatan karena beban database atau backend.', 'Proses laporan, pencarian, dan transaksi membutuhkan resource lebih besar.', 'Aplikasi memerlukan pemisahan database atau infrastruktur khusus.']),
    note('RUtusdev memberi pemberitahuan saat pemakaian mencapai 80%. Kami tidak akan otomatis menaikkan paket dan membebankan biaya tambahan: peningkatan kapasitas atau biaya hanya dilakukan setelah pelanggan menyetujui.'),

    h2('keamanan', 'Keamanan Website dan Tanggung Jawab Pemeliharaan'),
    p('Selain kapasitas, keamanan merupakan bagian penting dalam pengembangan website dan aplikasi. SSL bukan jaminan keamanan menyeluruh. Implementasi keamanan disesuaikan dengan karakteristik proyek, antara lain:'),
    ul(['Validasi data dan input pengguna.', 'Pengaturan autentikasi dan hak akses.', 'Pengamanan endpoint backend.', 'Penggunaan environment variable untuk menyimpan secret.', 'Pembatasan akses database.', 'Penerapan Row Level Security (RLS) jika menggunakan Supabase.', 'Rate limiting pada endpoint yang sesuai.', 'Pembaruan dependency dan pemeriksaan konfigurasi.', 'Backup sesuai paket yang disepakati.']),
    p('Garansi perbaikan fungsi berlaku 30 hari kalender setelah peluncuran untuk ketidaksesuaian terhadap ruang lingkup. Garansi tidak mencakup fitur baru, perubahan pihak lain, kelalaian pengelolaan akun, atau gangguan pihak ketiga. Data usaha, database transaksi, daftar pelanggan, dan domain atas nama pelanggan adalah milik pelanggan dan dapat diekspor sesuai mekanisme layanan.'),
    p('Untuk perawatan berkelanjutan tersedia paket pemeliharaan bulanan dengan jatah jam kerja (lihat tabel harga di bawah).'),
    `<p class="kt-small"><a href="/layanan/keamanan-garansi">Baca selengkapnya: keamanan, garansi bug &amp; tanggung jawab →</a></p>`,

    h2('harga', 'Daftar Harga Katalog 2026'),
    split('biaya', 'struktur-biaya', 'Infografis struktur biaya RUtusdev',
      'Biaya pembuatan (sekali bayar, 50/30/20), domain (tahunan), hosting & cloud (bulanan atau tahunan, Rp35 ribu–499 ribu), dan pemeliharaan opsional (Rp250 ribu–1 juta per bulan), ditambah biaya pihak ketiga dan aturan harga promo.',
      p('Biaya pembuatan dipisahkan dari domain, hosting/cloud, dan pemeliharaan. Biaya pihak ketiga seperti payment gateway, SMS, WhatsApp API, dan lisensi dibayar terpisah ke penyedia masing-masing.') +
      note(HARGA_PROMO) + `<p class="kt-small">Ingin langsung memilih? <a href="/layanan">Layanan &amp; harga: pilih sesuai kebutuhan usaha →</a> · Tarif hosting per paket: <a href="/layanan/hosting-cloud">Hosting &amp; cloud bulanan →</a></p>`),
    h3('1. Pembuatan website & company profile'),
    table(['Paket', 'Harga promo', 'Harga normal', 'Hosting disarankan', 'Cakupan standar'], WEB_PROFIL),
    small(WEB_PROFIL_NOTE),
    h3('2. Website dengan panel admin & toko online'),
    table(['Paket', 'Harga promo', 'Harga normal', 'Hosting minimum', 'Cakupan standar'], WEB_PANEL_TOKO),
    small(TOKO_NOTE),
    h3('3. Aplikasi web & sistem informasi operasional'),
    table(['Jenis aplikasi', 'Harga promo', 'Harga normal', 'Cloud minimum', 'Fitur standar'], APLIKASI),
    ...APLIKASI_NOTES.map(small),
    h3('Layanan tambahan'),
    table(['Layanan', 'Biaya'], TAMBAHAN),
    h3('Pemeliharaan & bantuan teknis (opsional)'),
    table(['Paket', 'Biaya', 'Jatah jam', 'Isi', 'Balasan awal'], PEMELIHARAAN),
    small(PEMELIHARAAN_NOTE),
    h3('Ketentuan harga dan pembayaran'),
    p(AKHIRI_DINI),
    p('Pembayaran biaya pembuatan dilakukan bertahap: 50% uang muka saat proyek dimulai, 30% setelah demo, dan 20% pelunasan sebelum peluncuran ke domain utama. ' + BAYAR_HOSTING),
    p('Harga di halaman ini adalah panduan harga awal. Domain, lisensi, email/SMS/WhatsApp API, payment gateway, dan layanan eksternal dibayar terpisah. Harga final dan ruang lingkup dikonfirmasi dalam penawaran tertulis setelah analisis kebutuhan.'),
    `<p class="kt-small"><a href="/cara-kerja">Cara kerja &amp; struktur biaya →</a> · <a href="/layanan">Katalog layanan →</a> · <a href="/layanan/ketentuan">Ketentuan kerja sama →</a></p>`,

    h2('alur', 'Alur Pemesanan: dari Konsultasi sampai Peluncuran'),
    split('alur', 'alur-pemesanan', 'Infografis alur pemesanan RUtusdev',
      'Enam langkah pemesanan. Tahap berwarna oranye adalah tahap pembayaran biaya pembuatan: 50%, 30%, lalu 20%.',
      ol(['Konsultasi kebutuhan dan pemetaan proses usaha.', 'Penawaran tertulis: fitur, biaya, timeline, hosting, dan batas penggunaan.', 'Persetujuan dan pembayaran uang muka 50%; pengerjaan dimulai.', 'Pengerjaan, demo, dan pengujian bersama pelanggan (pembayaran 30%).', 'Pelunasan 20% sebelum peluncuran ke domain utama.', 'Serah terima, panduan penggunaan, garansi 30 hari, dan layanan lanjutan bila dipilih.']) +
      p('Pengerjaan dimulai setelah fitur, jadwal, materi, dan kriteria penerimaan disetujui tertulis.')),
    p('Setiap bisnis memiliki kebutuhan digital yang berbeda. Kami membantu menentukan jenis website, fitur, database, kapasitas storage, serta hosting berdasarkan skala penggunaan yang sebenarnya, sehingga Anda tidak membayar infrastruktur yang belum dibutuhkan.'),
    `<p class="cta"><a class="btn btn-blue" href="/#contact">Minta penawaran</a><a class="btn btn-line" href="/jasa">Semua layanan &amp; wilayah</a></p>`,

    h2('faq', 'Pertanyaan Umum (FAQ)'),
    `<div class="faq">${FAQ.map(([q, a], i) => `<h3>${i + 1}. ${esc(q)}</h3><p>${esc(a)}</p>`).join('')}</div></article>`,
  ].join('');

  const ld = [
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Beranda', item: origin + '/' }, { '@type': 'ListItem', position: 2, name: 'Jasa', item: origin + '/jasa' },
      { '@type': 'ListItem', position: 3, name: 'Cloud hosting', item: origin + path }] },
    { '@context': 'https://schema.org', '@type': 'Article', headline: H1, description: DESC, mainEntityOfPage: origin + path, inLanguage: 'id', dateModified: '2026-11-29',
      image: [`${origin}${PANDUAN_COVER}.webp`],
      author: { '@id': origin + '/#organization' }, publisher: { '@id': origin + '/#organization' } },
    { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
  ];
  return { title: TITLE, desc: DESC, path, body, ld, wide: true as const,
    kw: ['jasa pembuatan website', 'jasa pembuatan aplikasi web', 'cloud hosting', 'harga hosting website', 'hosting website bisnis', 'website company profile', 'website dinamis', 'aplikasi database online', 'cloud server Indonesia', 'hosting toko online', 'sistem informasi berbasis web', 'daftar harga pembuatan website'] };
}
