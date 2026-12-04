// Halaman "Cara kerja & sistem layanan": /cara-kerja
// Menjelaskan alur pemesanan, pilihan paket & hosting, struktur biaya, serta jaminan, lengkap dengan 3 infografis.
// Dirender server (HTML penuh, tanpa JavaScript, tanpa database) seperti /layanan, jadi mudah dibaca crawler.
// Sumber isi: Katalog Layanan & Daftar Harga RUtusdev (Revisi 2026). Skema bayar 50/30/20 diambil dari shared/katalog.ts.
import { PEMBAYARAN, KATALOG, price } from '../shared/katalog';
import { PEMELIHARAAN, PEMELIHARAAN_NOTE } from '../shared/katalog2026';
import { INFOGRAFIS } from './caraKerjaSvg';

import { CARA_PATH } from '../shared/caraKerjaMeta';
export { CARA_PATH };
const TITLE = 'Cara Kerja & Sistem Layanan RUtusdev — Alur, Paket, Biaya | RUtusdev';
const DESC = 'Pahami cara kerja RUtusdev: alur pemesanan 6 langkah, pilihan hosting sesuai kebutuhan, struktur biaya yang terpisah rapi, pembayaran bertahap 50/30/20, serta jaminan data dan garansi 30 hari.';
const H1 = 'Cara kerja & sistem layanan RUtusdev';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const p = (t: string) => `<p>${esc(t)}</p>`;
const h2 = (id: string, t: string) => `<h2 id="${id}">${esc(t)}</h2>`;
const note = (t: string) => `<aside class="kt-note"><span aria-hidden="true">i</span><p>${esc(t)}</p></aside>`;
const table = (head: string[], rows: string[][]) => `<div class="kt-tw" tabindex="0" role="region" aria-label="Tabel"><table class="kt-table"><thead><tr>${head.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => i === 0 ? `<th scope="row">${esc(c)}</th>` : `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;

// Gambar + penjelasan berdampingan di layar lebar; di ponsel gambar di atas, penjelasan di bawah.
// SVG disisipkan inline agar memakai font situs; tautan "buka penuh" mengarah ke berkas SVG yang sama (bisa dicubit/zoom).
const split = (key: string, file: string, label: string, cap: string, side: string) =>
  `<div class="ck-split"><figure class="ck-fig" aria-label="${esc(label)}"><div class="ck-img">${INFOGRAFIS[key]}</div>` +
  `<figcaption>${esc(cap)} <a href="/infografis/${file}.svg" target="_blank" rel="noopener">Buka gambar ukuran penuh ↗</a></figcaption></figure><div class="ck-side">${side}</div></div>`;

const TOC: [string, string][] = [['alur', 'Alur pemesanan'], ['paket', 'Memilih paket & hosting'], ['biaya', 'Struktur biaya'], ['jaminan', 'Data, kode & garansi'], ['faq', 'Pertanyaan umum']];

const STEPS: [string, string][] = [
  ['Konsultasi kebutuhan', 'Anda menceritakan usaha dan proses kerja Anda. Kami memetakan apa yang perlu dibangun.'],
  ['Penawaran tertulis', 'Fitur, biaya, timeline, hosting, dan batas penggunaan ditulis jelas sebelum Anda memutuskan.'],
  ['Persetujuan & uang muka', 'Setelah fitur, jadwal, materi, dan kriteria penerimaan disetujui tertulis, pengerjaan dimulai.'],
  ['Demo & uji coba', 'Anda mencoba hasilnya langsung sesuai ruang lingkup, lalu memberi masukan.'],
  ['Pelunasan', 'Pelunasan dilakukan sebelum website atau aplikasi diluncurkan ke domain utama.'],
  ['Peluncuran & serah terima', 'Website tayang, Anda menerima panduan penggunaan, dan layanan lanjutan bisa dipilih bila perlu.'],
];

// Tarif hosting DITURUNKAN dari shared/katalog.ts (satu sumber harga); di sini hanya pengelompokan dan teks penjelasan.
const HOST = KATALOG.find(k => k.slug === 'hosting-cloud')!.groups[0].items;
const hostItem = (n: string) => HOST.find(i => i.n === n)!;
const rpNums = (n: string) => { const i = hostItem(n); return (price(i).match(/Rp([\d.]+)/g) || []).slice(0, i.hi != null ? 2 : 1).map(x => Number(x.replace(/\D/g, ''))); };
const perBulan = (...names: string[]) => { const v = names.flatMap(rpNums), lo = Math.min(...v), hi = Math.max(...v), f = (n: number) => 'Rp' + n.toLocaleString('id-ID'); return `${lo === hi ? f(lo) : `${f(lo)} – ${f(hi)}`} per bulan`; };

const HOSTING_FOR: string[][] = [
  ['Website ringan', 'Landing page, company profile, katalog produk', 'Shared Hemat / Pro atau Cloud Lite', perBulan('Shared Hemat', 'Cloud Lite')],
  ['Konten dikelola sendiri', 'Blog, portal berita, website sekolah, Dynamic Basic', 'Shared Pro atau Cloud Business', perBulan('Shared Pro', 'Cloud Business')],
  ['Toko online & panel admin lanjutan', 'Katalog, keranjang, checkout, multi-akun', 'Cloud Business atau Cloud Advanced', perBulan('Cloud Business', 'Cloud Advanced')],
  ['Aplikasi operasional', 'Absensi, pendaftaran, inventaris, keuangan/CRM, sekolah, LMS', 'Cloud Advanced', perBulan('Cloud Advanced')],
  ['Skala besar atau custom', 'Aplikasi sesuai alur kerja khusus', 'Cloud Dedicated', price(hostItem('Cloud Dedicated')).replace('/bulan', ' per bulan')],
];

// [paket, tarif, ringkasan kapasitas] — tarif dan kapasitas dari shared/katalog.ts (spec tiap paket hosting).
const HOSTING_SPEC: string[][] = HOST.map(i => [i.n, price(i), [i.spec?.simpan, i.spec?.backup && `Backup: ${i.spec.backup}`, i.spec?.pengguna && i.spec.pengguna !== '–' ? `Pengguna bersamaan (target): ${i.spec.pengguna}` : ''].filter(Boolean).join('. ') + '.']);

const COSTS: [string, string, string][] = [
  ['Pembuatan', 'Sekali bayar', 'Biaya membangun website atau aplikasi sesuai ruang lingkup. Dibayar bertahap 50% / 30% / 20%.'],
  ['Domain', 'Tahunan', 'Alamat website. Didaftarkan atas nama Anda agar kepemilikan dan perpanjangan jelas. Dibayar terpisah.'],
  ['Hosting & cloud', 'Bulanan atau tahunan', 'Tempat website berjalan. Shared dibayar tahunan di muka, Cloud dibayar bulanan.'],
  ['Pemeliharaan', 'Opsional, bulanan', 'Pengecekan, pembaruan keamanan, dan bantuan teknis dengan jatah jam kerja per bulan.'],
];

const FAQ: [string, string][] = [
  ['Apakah semua website harus memakai cloud berbayar?', 'Tidak. Website ringan seperti landing page atau company profile cukup memakai Shared Hemat/Pro atau Cloud Lite. Cloud terkelola dipakai untuk aplikasi dinamis yang membutuhkan API, database, penyimpanan, backup, dan pemantauan.'],
  ['Apakah angka "pengguna bersamaan" itu jaminan?', 'Bukan. Itu target layanan awal. Kapasitas aktual dipengaruhi ukuran halaman, cache, query database, CPU/RAM, bandwidth, dan pola akses. Kuota disepakati dalam penawaran, dan Anda diberi tahu saat pemakaian mencapai 80%.'],
  ['Apakah biaya naik otomatis jika pengguna bertambah?', 'Tidak. Peningkatan kapasitas dan biaya hanya dilakukan setelah Anda menyetujuinya.'],
  ['Kenapa harga pembuatan bisa berbeda untuk paket yang sama?', 'Harga di tabel katalog adalah harga promo untuk pelanggan Cloud Lite, Business, atau Advanced dengan komitmen 12 bulan pertama. Pelanggan Shared Hemat/Pro atau tanpa komitmen 12 bulan memakai harga normal, yaitu 2 kali harga promo. Harga final dikonfirmasi di penawaran tertulis.'],
  ['Bagaimana jika saya berhenti sebelum 12 bulan?', 'Selisih diskon biaya pembuatan diselesaikan secara proporsional sesuai perjanjian atau penawaran. Simulasi perhitungannya harus diberikan sebelum Anda menyetujui.'],
  ['Bagaimana cara membayar hosting atau langganan?', 'Lewat transfer bank ke rekening resmi RUtusdev, lalu unggah bukti pembayaran di portal atau kanal resmi. Admin mencocokkan dengan mutasi rekening dan mengonfirmasi. Bukti transfer saja tidak otomatis mengaktifkan layanan.'],
  ['Siapa pemilik data dan kode program?', 'Data usaha, database transaksi, daftar pelanggan, dan domain atas nama Anda adalah milik Anda dan dapat diekspor. Paket standar memberi hak pakai aplikasi selama layanan berjalan, sedangkan kode inti tetap milik RUtusdev kecuali ada kesepakatan pengalihan tertulis. Source code penuh dapat dinegosiasikan untuk proyek Custom.'],
  ['Apa yang dicakup garansi 30 hari?', 'Perbaikan fungsi yang tidak sesuai ruang lingkup, selama 30 hari kalender setelah peluncuran. Tidak mencakup fitur baru, perubahan oleh pihak lain, kelalaian pengelolaan akun, atau gangguan pihak ketiga.'],
];

export function caraKerja(origin: string) {
  const path = CARA_PATH;
  const alurSide = `<ol class="ck-steps">${STEPS.map(([t, d], i) => `<li><i>${i + 1}</i><div><h3>${esc(t)}</h3><p>${esc(d)}</p></div></li>`).join('')}</ol>`;
  const pay = `<h3 class="ck-h3">Pembayaran biaya pembuatan</h3><div class="kt-pay" role="list">${PEMBAYARAN.map(([t, pc, d]) => `<div role="listitem" style="flex:${pc}"><b>${pc}%</b><span>${esc(t)}</span><small>${esc(d)}</small></div>`).join('')}</div>`;

  const paketSide = p('Hosting dipilih sesuai jenis aplikasi, bukan dipaksakan untuk semua website. Shared hosting sesuai untuk website ringan. Cloud terkelola dipakai untuk aplikasi yang membutuhkan API, database, penyimpanan, backup, dan pemantauan.') +
    note('Angka pengguna bersamaan adalah target layanan awal, bukan jaminan jumlah akun atau pengunjung. Anda diberi pemberitahuan saat pemakaian 80%, dan peningkatan kapasitas hanya setelah persetujuan Anda.');

  const costSide = `<ul class="ck-cost">${COSTS.map(([t, tag, d]) => `<li><span class="ck-tag">${esc(tag)}</span><h3>${esc(t)}</h3><p>${esc(d)}</p></li>`).join('')}</ul>` +
    note('Domain, lisensi, email/SMS/WhatsApp API, payment gateway, dan layanan eksternal lainnya dibayar terpisah.');

  const promo = `<h3 class="ck-h3">Harga pembuatan bergantung komitmen</h3><div class="ck-promo"><div class="on"><b>Promo</b><span>Pelanggan Cloud Lite, Business, atau Advanced dengan komitmen 12 bulan pertama.</span><small>Harga sesuai tabel katalog</small></div><div><b>Normal</b><span>Pelanggan Shared Hemat/Pro, atau tanpa komitmen 12 bulan.</span><small>2 kali harga promo</small></div></div>` +
    p('Jika Anda mengakhiri langganan Cloud sebelum 12 bulan, selisih diskon biaya pembuatan diselesaikan secara proporsional. Simulasi perhitungan diberikan sebelum Anda menyetujui penawaran.');

  const guarantee = [
    ['Data milik Anda', 'Data usaha, database transaksi, daftar pelanggan, dan domain atas nama Anda dapat diekspor sesuai mekanisme layanan.'],
    ['Hak pakai aplikasi', 'Paket standar memberi hak pakai selama layanan berjalan. Kode inti tetap milik RUtusdev kecuali ada pengalihan tertulis. Proyek Custom bisa menegosiasikan source code.'],
    ['Garansi 30 hari', 'Perbaikan fungsi yang tidak sesuai ruang lingkup selama 30 hari kalender setelah peluncuran.'],
    ['Keamanan menyeluruh', 'SSL bukan jaminan keamanan penuh. Keamanan juga mencakup kontrol akses, pembaruan, backup, kredensial, dan praktik pengguna.'],
    ['Backup & pemulihan', 'Jadwal dan lama penyimpanan backup ditulis di penawaran. Backup bukan pengganti ekspor data dan uji pemulihan.'],
    ['Skala tanpa klaim unlimited', 'Peningkatan kapasitas berdasarkan metrik dan persetujuan Anda, bukan klaim tanpa batas.'],
  ];

  const body = [
    `<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Beranda</a><i>›</i><span>Cara kerja</span></nav>`,
    `<header class="kt-head"><p class="kt-tag">Informasi penting</p><h1>${esc(H1)}</h1>`,
    `<p class="lead">Sebelum memesan, kenali alur kerja, pilihan hosting, dan rincian biaya kami. Semua dijelaskan dengan gambar dan bahasa sederhana agar Anda tahu persis apa yang dibayar dan apa yang didapat.</p>`,
    `<ul class="ck-sum"><li><a href="#alur"><b>6 langkah</b><span>dari konsultasi sampai peluncuran</span></a></li><li><a href="#paket"><b>Hosting pas</b><span>sesuai jenis dan skala aplikasi</span></a></li><li><a href="#biaya"><b>Biaya terpisah</b><span>pembuatan, domain, hosting, perawatan</span></a></li></ul>`,
    `<p class="cta"><a class="btn btn-blue" href="/#contact">Konsultasi &amp; minta penawaran</a><a class="btn btn-line" href="/layanan">Layanan &amp; harga</a></p></header>`,
    `<nav class="ar-toc" aria-label="Daftar isi"><b>Isi halaman</b><ol>${TOC.map(([id, t]) => `<li><a href="#${id}">${esc(t)}</a></li>`).join('')}</ol></nav>`,

    h2('alur', 'Alur pemesanan: dari konsultasi sampai peluncuran'),
    p('Setiap proyek mengikuti urutan yang sama, sehingga Anda selalu tahu tahap berikutnya. Pengerjaan baru dimulai setelah ruang lingkup disetujui tertulis.'),
    split('alur', 'alur-pemesanan', 'Infografis alur pemesanan RUtusdev', 'Enam langkah pemesanan. Tahap berwarna oranye adalah tahap pembayaran biaya pembuatan: 50%, 30%, lalu 20%.', alurSide + pay),

    h2('paket', 'Memilih paket dan hosting yang tepat'),
    split('paket', 'pilihan-paket-hosting', 'Infografis pilihan layanan dan hosting', 'Lima jenis kebutuhan beserta hosting yang disarankan dan kisaran biaya per bulan. Domain dibayar terpisah.', paketSide),
    table(['Kebutuhan', 'Contoh', 'Hosting disarankan', 'Biaya hosting'], HOSTING_FOR),
    `<h3 class="ck-h3">Rincian paket hosting</h3>`,
    table(['Paket', 'Tarif', 'Isi & kapasitas'], HOSTING_SPEC),
    `<p class="kt-small">Kuota di atas adalah alokasi layanan RUtusdev dan tetap tunduk pada batas provider. Tarif belum termasuk domain.</p>`,

    h2('biaya', 'Struktur biaya: apa saja yang dibayar'),
    split('biaya', 'struktur-biaya', 'Infografis struktur biaya RUtusdev', 'Biaya pembuatan, domain, hosting, dan pemeliharaan dipisahkan, ditambah biaya pihak ketiga dan aturan harga promo.', costSide),
    promo,
    `<h3 class="ck-h3">Pemeliharaan bulanan (opsional)</h3>`,
    table(['Paket', 'Biaya', 'Jatah', 'Balasan awal'], PEMELIHARAAN.map(r => [r[0], r[1], r[2], r[4]])),
    `<p class="kt-small">${esc(PEMELIHARAAN_NOTE)}</p>`,

    h2('jaminan', 'Data, kode program, dan garansi'),
    `<ul class="kt-grid kt-grid-s">${guarantee.map(([t, d], i) => `<li class="kt-card" style="--i:${i}"><h3>${esc(t)}</h3><p class="kt-d">${esc(d)}</p></li>`).join('')}</ul>`,
    `<p class="kt-small"><a href="/layanan/keamanan-garansi">Baca selengkapnya: keamanan &amp; garansi →</a> · <a href="/layanan/ketentuan">Ketentuan kerja sama →</a></p>`,

    h2('faq', 'Pertanyaan umum'),
    `<div class="kt-acc">${FAQ.map(([q, a], i) => `<details${i < 2 ? ' open' : ''}><summary><i>${i + 1}</i><span>${esc(q)}</span></summary><p>${esc(a)}</p></details>`).join('')}</div>`,
    `<p class="cta"><a class="btn btn-blue" href="/#contact">Minta penawaran</a><a class="btn btn-line" href="/booking">Booking konsultasi</a></p>`,
    note('Halaman ini adalah panduan awal. Harga final dan ruang lingkup dikonfirmasi dalam penawaran tertulis setelah analisis kebutuhan teknis.'),
  ].join('');

  const ld = [
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Beranda', item: origin + '/' }, { '@type': 'ListItem', position: 2, name: 'Cara kerja', item: origin + path }] },
    { '@context': 'https://schema.org', '@type': 'WebPage', name: H1, description: DESC, url: origin + path, inLanguage: 'id', isPartOf: { '@id': origin + '/#website' }, about: { '@id': origin + '/#organization' } },
    { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
  ];
  return { title: TITLE, desc: DESC, path, body, ld, wide: true as const,
    kw: ['cara kerja jasa website', 'alur pemesanan website', 'biaya pembuatan website', 'pilihan hosting website', 'harga hosting cloud', 'RUtusdev'] };
}
