// Halaman "Layanan & harga": /layanan (satu pintu) dan /layanan/:slug (halaman anak per kategori). Data di shared/katalog.ts.
// Dirender di server (HTML penuh, tanpa JavaScript) seperti halaman /jasa, jadi tidak membutuhkan database dan mudah dibaca crawler.
// Setiap harga pembuatan tampil sebagai PROMO dan NORMAL berdampingan; tiap halaman punya pemilih kebutuhan dan tabel perbandingan paket.
import { KATALOG_PDF } from '../shared/siteFacts';
import { KATALOG, KATALOG_NOTE, KATALOG_CLOSING, PRINSIP, KEAMANAN, KEAMANAN_NOTE, GARANSI, KETENTUAN, PEMBAYARAN, ALUR, ICON_SVG, TIER_LABELS, TIER_HINTS, KEBUTUHAN,
  PROMO_SHORT, SLUG_LAMA, price, normalPrice, hostingOf, needView, type KCat, type KGroup, type KItem } from '../shared/katalog';

export type KatalogPage = { title: string; desc: string; path: string; body: string; ld: unknown[]; kw?: string[]; wide: true };
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

export const KATALOG_PATHS: string[] = ['/layanan', ...KATALOG.map(k => `/layanan/${k.slug}`)];

/** Alamat lama (/layanan/website-statis dst.) → alamat baru, untuk redirect 301. null bila bukan alamat lama. */
export function katalogRedirect(path: string): string | null {
  const m = path.match(/^\/layanan\/([a-z0-9-]+)$/), to = m && SLUG_LAMA[m[1]];
  return to ? `/layanan/${to}` : null;
}

const crumbs = (name?: string) => `<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Beranda</a><i>›</i>${name ? `<a href="/layanan">Layanan &amp; harga</a><i>›</i><span>${esc(name)}</span>` : '<span>Layanan &amp; harga</span>'}</nav>`;
const cta = (extra = '', slug = '') => `<p class="cta"><a class="btn btn-blue" href="/${slug ? '?pilih=' + slug : ''}#contact">Minta penawaran</a>${extra || '<a class="btn btn-line" href="/layanan">Semua layanan &amp; harga</a>'}</p>`;
const note = (t: string) => `<aside class="kt-note"><span aria-hidden="true">i</span><p>${esc(t)}</p></aside>`;
const hasPromo = (k: KCat) => k.groups.some(g => g.promo);

// Ikon besar samar di pojok kanan bawah kartu.
const wm = (icon: string) => `<svg class="kt-wm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_SVG[icon] || ''}</svg>`;
const tiers = (i: KItem) => i.tiers?.length ? `<details class="kt-more"><summary>Lihat kompleksitas &amp; fitur</summary><ol class="kt-tiers">${i.tiers.map((f, n) => `<li><b>${TIER_LABELS[n] || ''}</b><em>${TIER_HINTS[n] || ''}</em><ul>${f.map(x => `<li>${esc(x)}</li>`).join('')}</ul></li>`).join('')}</ol><p class="kt-tn">Harga akhir ditetapkan setelah analisis kebutuhan.</p></details>` : '';

// Harga promo dan normal berdampingan. Normal = harga tanpa komitmen Cloud 12 bulan; sengaja TIDAK dicoret karena bukan harga "sebelum diskon".
const pn = (promo: string, normal: string) => `<div class="kt-pn"><p class="kt-price"><small>Promo</small>${esc(promo)}</p><p class="kt-norm"><small>Normal</small>${esc(normal)}</p></div>`;
const card = (i: KItem, n: number, icon: string, g: KGroup) => `<li class="kt-card" style="--i:${n}">${wm(icon)}<h3>${esc(i.n)}</h3>` +
  (g.promo ? pn(price(i), normalPrice(i)) : `<p class="kt-price">${esc(price(i))}</p>`) +
  `${i.sub ? `<p class="kt-sub">${esc(i.sub)}</p>` : ''}${i.d ? `<p class="kt-d">${esc(i.d)}</p>` : ''}${tiers(i)}</li>`;
const info = (t: string, d: string, i: number, icon: string) => `<li class="kt-card" style="--i:${i}">${wm(icon)}<h3>${esc(t)}</h3><p class="kt-d">${esc(d)}</p></li>`;
const mini = (i: KItem) => `<li><span>${esc(i.n)}</span><b>${esc(price(i))}</b></li>`;

const table = (head: string[], rows: string[][], cap: string) => `<div class="kt-tw" tabindex="0" role="region" aria-label="${esc(cap)}"><table class="kt-table"><thead><tr>${head.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${
  rows.map(r => `<tr>${r.map((c, n) => (n === 0 ? `<th scope="row">${esc(c)}</th>` : `<td>${esc(c)}</td>`)).join('')}</tr>`).join('')}</tbody></table></div>`;

// Tabel perbandingan paket di setiap halaman harga (kolom menyesuaikan jenis kategori).
function compare(k: KCat): string {
  const items = k.groups.flatMap(g => g.items.map(i => ({ i, g })));
  if (k.slug === 'hosting-cloud')
    return `<h2>Perbandingan paket hosting</h2>` + table(['Paket', 'Tarif', 'Penyimpanan & database', 'Backup', 'Pengguna bersamaan (target)', 'Cocok untuk'],
      items.map(({ i }) => [i.n, price(i), i.spec?.simpan ?? '', i.spec?.backup ?? '', i.spec?.pengguna ?? '', i.spec?.cocok ?? '']), 'Perbandingan paket hosting');
  if (k.slug === 'pemeliharaan')
    return `<h2>Perbandingan paket pemeliharaan</h2>` + table(['Paket', 'Biaya', 'Jatah jam', 'Isi', 'Balasan awal'],
      items.filter(({ i }) => i.spec?.nama).map(({ i }) => [i.spec!.nama, price(i), i.spec!.jatah, i.spec!.isi, i.spec!.balasan]), 'Perbandingan paket pemeliharaan');
  if (hasPromo(k))
    return `<h2>Perbandingan paket</h2><p class="kt-intro">Harga promo berlaku dengan komitmen Cloud 12 bulan; harga normal untuk pelanggan tanpa komitmen atau memakai Shared hosting.</p>` +
      table(['Paket', 'Promo', 'Normal', 'Hosting minimum', 'Cakupan'], items.filter(({ g }) => g.promo).map(({ i }) => [i.n, price(i), normalPrice(i), hostingOf(i), i.d ?? '']), 'Perbandingan paket: harga promo, harga normal, hosting, dan cakupan');
  return '';
}

// Pemilih kebutuhan versi tanpa JavaScript: daftar "usaha saya butuh apa?" yang langsung menuju halaman yang tepat. `current` menandai kategori yang sedang dibuka.
function picker(current = '', lead = 'Pilih yang paling mirip dengan situasi Anda. Kami tunjukkan halaman, paket awal, dan harganya.'): string {
  return `<section class="kt-pick" aria-labelledby="kt-pick-h"><h2 id="kt-pick-h">Usaha saya butuh apa?</h2><p class="kt-intro">${esc(lead)}</p><ul class="kt-need">${KEBUTUHAN.map(n => {
    const v = needView(n), on = n.slug === current;
    return `<li${on ? ' class="on"' : ''}><a href="/layanan/${n.slug}"${on ? ' aria-current="page"' : ''}><b>${esc(n.q)}</b><span>${esc(v.cat.short)} · mulai dari ${esc(v.item.n)}</span><em>${v.normal ? `Promo ${esc(v.promo)} · Normal ${esc(v.normal)}` : esc(v.promo)}</em></a></li>`;
  }).join('')}</ul><p class="kt-small">Belum yakin? <a href="/booking">Ceritakan kebutuhan Anda</a> dan kami bantu memilih.</p></section>`;
}

const factsFor = (k: KCat): string => {
  const promo = hasPromo(k)
    ? '<li>Harga pembuatan tampil sebagai <b>promo</b> (komitmen Cloud 12 bulan) dan <b>normal</b> (tanpa komitmen, 2 kali harga promo). Harga final tertulis di penawaran.</li>'
    : k.slug === 'hosting-cloud' || k.slug === 'pemeliharaan' ? '<li>Tarif di halaman ini adalah <b>tarif tetap per periode</b>. Skema promo/normal hanya berlaku untuk biaya pembuatan.</li>' : '';
  return `<h2>Yang perlu Anda ketahui</h2><ul class="kt-facts"><li>Biaya pembuatan dibayar sesuai ruang lingkup yang disepakati, bertahap <b>50% / 30% / 20%</b>.</li>${promo}<li><b>Domain</b> dibeli terpisah, idealnya atas nama dan akun Anda.</li><li><b>Hosting/cloud</b> dipilih sesuai kebutuhan teknis, bukan dipaksakan: Shared dibayar tahunan di muka, Cloud dibayar bulanan.</li><li>Biaya <b>pihak ketiga</b> (lisensi, payment gateway, WhatsApp/email/SMS API) dibayar sesuai tagihan penyedia.</li></ul>`;
};

function pricePage(k: KCat): string {
  const groups = k.groups.map(g => `${g.title ? `<h2>${esc(g.title)}</h2>` : ''}${g.intro ? `<p class="kt-intro">${esc(g.intro)}</p>` : ''}` +
    (k.slug === 'layanan-tambahan' ? `<ul class="kt-list">${g.items.map(mini).join('')}</ul>` : `<ul class="kt-grid">${g.items.map((x, n) => card(x, n, k.icon, g)).join('')}</ul>`)).join('');
  const others = KATALOG.filter(x => x.slug !== k.slug).map(x => `<a href="/layanan/${x.slug}">${esc(x.short)}</a>`).join('');
  const hl = hasPromo(k)
    ? `<p class="kt-hl"><span>Promo</span><b>${esc(k.headline)}</b><span>Normal</span><b class="kt-hn">${esc(k.headNormal)}</b></p>`
    : `<p class="kt-hl"><span>Estimasi</span><b>${esc(k.headline)}</b></p>`;
  const extra = k.tambahan?.length ? `<h2>Perlu tambahan?</h2><p class="kt-intro">Layanan tambahan yang sering dipakai bersama paket ini. Harganya ada di satu halaman agar tidak membingungkan.</p><p class="chips kt-chips">${k.tambahan.map(t => `<span>${esc(t)}</span>`).join('')}</p><p class="kt-small"><a href="/layanan/layanan-tambahan">Lihat harga layanan tambahan →</a></p>` : '';
  return `${crumbs(k.short)}<header class="kt-head"><p class="kt-tag">Bagian ${k.no} katalog</p><h1>${esc(k.title)}</h1><p class="lead">${esc(k.summary)}</p>` +
    `${hl}${cta('', k.slug)}` +
    (['hosting-cloud', 'pemeliharaan'].includes(k.slug) ? `<p class="kt-small"><a href="/portal/paket">Pesan paket bulanan lewat portal pelanggan (daftar / masuk dulu) →</a></p>` : '') + `</header>` +
    (k.audience ? `<p class="kt-aud"><b>Cocok untuk:</b> ${esc(k.audience)}</p>` : '') +
    groups + compare(k) + extra + k.notes.map(note).join('') +
    (k.slug === 'hosting-cloud' ? `<p class="kt-small"><a href="/jasa/jasa-pembuatan-website-aplikasi-cloud-hosting">Panduan lengkap: batas traffic, pengguna, database, dan storage tiap paket →</a></p>` : '') +
    factsFor(k) +
    `<p class="kt-small">${esc(KATALOG_NOTE)} <a href="/layanan/ketentuan">Baca ketentuan kerja sama</a>.</p>` +
    picker(k.slug, 'Bukan yang Anda cari? Pilih situasi yang paling mirip, dan kami arahkan ke halaman yang tepat.') +
    `<h2>Layanan lainnya</h2><p class="rel">${others}</p>${cta('', k.slug)}`;
}

function securityPage(k: KCat): string {
  return `${crumbs(k.short)}<header class="kt-head"><p class="kt-tag">Bagian ${k.no} katalog</p><h1>${esc(k.title)}</h1><p class="lead">${esc(k.summary)}</p><p class="kt-hl"><span>Komitmen</span><b>${esc(k.headline)}</b></p>${cta()}</header>` +
    `<h2>Standar keamanan yang diterapkan</h2><ul class="kt-grid kt-grid-s">${KEAMANAN.map(([t, d], i) => info(t, d, i, 'lock')).join('')}</ul>${note(KEAMANAN_NOTE)}` +
    `<h2>Jaminan bug, keamanan &amp; tanggung jawab</h2><div class="kt-acc">${GARANSI.map(([c, t, d], i) => `<details${i < 2 ? ' open' : ''}><summary><i>${c}</i><span>${esc(t)}</span></summary><p>${esc(d)}</p></details>`).join('')}</div>` +
    `<h2>Prinsip layanan</h2><ul class="kt-grid kt-grid-s">${PRINSIP.map(([t, d], i) => info(t, d, i, 'shield')).join('')}</ul>` +
    `<p class="kt-small"><a href="/layanan/ketentuan">Ketentuan kerja sama &amp; alur pengembangan →</a></p>${cta()}`;
}

function termsPage(k: KCat): string {
  return `${crumbs(k.short)}<header class="kt-head"><p class="kt-tag">Bagian ${k.no} katalog</p><h1>${esc(k.title)}</h1><p class="lead">${esc(k.summary)}</p><p class="kt-hl"><span>Pembayaran pembuatan</span><b>${esc(k.headline)}</b></p>${cta()}</header>` +
    `<h2>Harga promo dan harga normal</h2>${note(PROMO_SHORT)}` +
    `<h2>Alur pemesanan</h2><ol class="kt-flow">${ALUR.map(([t, d], i) => `<li style="--i:${i}"><i>${i + 1}</i><h3>${esc(t)}</h3><p>${esc(d)}</p></li>`).join('')}</ol>` +
    `<h2>Skema pembayaran pembuatan</h2><div class="kt-pay" role="list">${PEMBAYARAN.map(([t, p, d]) => `<div role="listitem" style="flex:${p}"><b>${p}%</b><span>${esc(t)}</span><small>${esc(d)}</small></div>`).join('')}</div>` +
    `<h2>Ketentuan kerja sama</h2><ol class="kt-terms">${KETENTUAN.map(t => `<li>${esc(t)}</li>`).join('')}</ol>${note(KATALOG_CLOSING)}` +
    `<p class="kt-small"><a href="/layanan/keamanan-garansi">Jaminan keamanan &amp; garansi bug →</a></p>${cta()}`;
}

// Kartu hub: kategori pembuatan menampilkan promo dan normal berdampingan.
const hubCard = (k: KCat, i: number) => `<li style="--i:${i}"><a href="/layanan/${k.slug}">${wm(k.icon)}<span class="kt-no">${k.no}</span><h3>${esc(k.short)}</h3>` +
  (k.headNormal ? `<p class="kt-hp"><small>Promo</small>${esc(k.headline)}</p><p class="kt-hn"><small>Normal</small>${esc(k.headNormal)}</p>` : `<p class="kt-hp">${esc(k.headline)}</p>`) +
  `<p>${esc(k.summary)}</p><span class="kt-go">Lihat detail <i>→</i></span></a></li>`;

export function katalogPage(path: string, origin: string): KatalogPage | null {
  const bc = (name?: string, p?: string) => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Beranda', item: origin + '/' }, { '@type': 'ListItem', position: 2, name: 'Layanan & harga', item: origin + '/layanan' },
    ...(name ? [{ '@type': 'ListItem', position: 3, name, item: origin + p }] : []) ] });
  const org = { '@id': origin + '/#organization' };

  if (path === '/layanan') {
    const priced = KATALOG.filter(k => k.kind === 'price');
    const grp = (g: KCat['group']) => KATALOG.filter(k => k.group === g);
    let n = 0;
    const body = `${crumbs()}<header class="kt-head"><p class="kt-tag">Layanan &amp; harga</p><h1>Layanan Website &amp; Aplikasi</h1><p class="lead">Satu halaman untuk semua pilihan: pembuatan, hosting &amp; cloud, pemeliharaan, serta jaminan keamanan. Harga promo dan harga normal selalu tertulis berdampingan.</p>${cta(`<a class="btn btn-line" href="${KATALOG_PDF.url}" target="_blank" rel="noopener">${KATALOG_PDF.label} (PDF)</a><a class="btn btn-line" href="/layanan/ketentuan">Ketentuan kerja sama</a>`)}</header>` +
      picker() +
      `<h2>Cara membaca harga</h2><div class="ck-promo"><div class="on"><b>Promo</b><span>Pelanggan Cloud Lite, Business, atau Advanced dengan komitmen 12 bulan pertama.</span><small>Harga yang tertulis di tabel katalog</small></div><div><b>Normal</b><span>Tanpa komitmen 12 bulan, atau memakai Shared Hemat/Pro.</span><small>2 kali harga promo</small></div></div>` +
      `<h2>Pembuatan website &amp; aplikasi</h2><p class="kt-intro">Biaya sekali bayar untuk membangun. Pilih satu jenis yang paling dekat dengan kebutuhan Anda.</p><ul class="kt-hub">${grp('buat').map(k => hubCard(k, n++)).join('')}</ul>` +
      `<h2>Setelah website live</h2><p class="kt-intro">Biaya berulang dan layanan lanjutan. Dipilih sesuai kebutuhan, tidak dipaksakan untuk semua website.</p><ul class="kt-hub">${grp('setelah').map(k => hubCard(k, n++)).join('')}</ul>` +
      `<h2>Jaminan &amp; ketentuan</h2><p class="kt-intro">Bukan daftar harga, tetapi penting dibaca sebelum memesan.</p><ul class="kt-hub kt-hub-s">${grp('jaminan').map(k => hubCard(k, n++)).join('')}</ul>` +
      `<h2>Halaman mana yang perlu dibuka?</h2><ul class="kt-guide"><li><a href="/cara-kerja"><b>Cara kerja</b><span>Alur pemesanan, struktur biaya, dan pilihan hosting dengan gambar. Cocok bila baru pertama memesan.</span></a></li>` +
      `<li><a href="/jasa/jasa-pembuatan-website-aplikasi-cloud-hosting"><b>Panduan cloud &amp; kapasitas</b><span>Batas traffic, pengguna, database, dan storage tiap paket hosting.</span></a></li>` +
      `<li><a href="/jasa"><b>Layanan per wilayah</b><span>Halaman untuk Batang, Pekalongan, Kendal, dan wilayah Jawa Tengah lainnya. Harga tetap sama dengan halaman ini.</span></a></li></ul>` +
      `<h2>Penawaran yang transparan</h2><p class="kt-intro">Setiap proyek memiliki rincian biaya pembuatan, domain, hosting/cloud, layanan pihak ketiga, dan pemeliharaan secara terpisah. Dengan begitu Anda mengetahui apa yang dibayar, apa yang dijamin, serta kapan perlu meningkatkan paket.</p>${note(KATALOG_NOTE)}${cta()}`;
    return { title: 'Layanan & Harga Website, Aplikasi, Hosting — Promo & Normal | RUtusdev', path, wide: true, body,
      desc: 'Daftar layanan dan harga website, toko online, aplikasi web, hosting cloud, dan pemeliharaan dari RUtusdev. Harga promo dan harga normal berdampingan, plus garansi 30 hari dan ketentuan kerja sama yang jelas.',
      kw: ['harga pembuatan website', 'biaya pembuatan aplikasi web', 'jasa website murah', 'layanan dan harga website', 'harga toko online', 'maintenance website'],
      ld: [bc(), { '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'Layanan & Harga RUtusdev', url: origin + path, isPartOf: { '@id': origin + '/#website' }, about: org },
        { '@context': 'https://schema.org', '@type': 'ItemList', itemListElement: priced.map((k, i) => ({ '@type': 'ListItem', position: i + 1, name: k.title, url: `${origin}/layanan/${k.slug}` })) }] };
  }

  const m = path.match(/^\/layanan\/([a-z0-9-]+)$/), k = m && KATALOG.find(x => x.slug === m[1]);
  if (!k) return null;
  const body = k.kind === 'security' ? securityPage(k) : k.kind === 'terms' ? termsPage(k) : pricePage(k);
  const offers = k.groups.flatMap(g => g.items.map(i => ({ i, g }))).filter(({ i }) => i.lo != null).map(({ i, g }) => ({ '@type': 'Offer', priceCurrency: 'IDR', itemOffered: { '@type': 'Service', name: i.n, ...(i.d ? { description: i.d } : {}) },
    ...(g.promo ? { description: `Harga promo (komitmen Cloud 12 bulan); harga normal ${normalPrice(i)}` } : {}),
    priceSpecification: { '@type': 'PriceSpecification', priceCurrency: 'IDR', minPrice: i.lo, ...(i.hi != null ? { maxPrice: i.hi } : {}) } }));
  return { title: k.seo.title, desc: k.seo.desc, path, wide: true, body, kw: [k.short.toLowerCase(), `harga ${k.short.toLowerCase()}`, 'RUtusdev'],
    ld: [bc(k.short, path), { '@context': 'https://schema.org', '@type': 'Service', '@id': `${origin}${path}#service`, name: k.title, description: k.seo.desc, url: origin + path, provider: org,
      areaServed: { '@type': 'AdministrativeArea', name: 'Jawa Tengah' }, serviceType: k.short, ...(offers.length ? { hasOfferCatalog: { '@type': 'OfferCatalog', name: k.title, itemListElement: offers } } : {}) }] };
}
