// Templat HTML halaman publik (SSR). Semua teks dari database di-escape; konten Markdown lewat md() yang aman.
import { ARTICLE_LABEL, BRAND, CATEGORY_GROUPS, CHANGE_LABEL, REGION_LABEL, SOURCE_LABEL, TOURIST_SLUGS, docDateLabel } from '../../shared/jm';
import { esc, md, plain, renderMd, wordCount, type JmEnv, type MdHeading } from './util';
import { placeAds, type AdCfg } from './ads';
import { hikeMapPoints, hikeSection } from './hike';
import { mediaPath } from '../../shared/media';
import { SOCIALS, normSocial } from '../../shared/social';
import type { ArticleCard, CatRow, HistoryEntry, MediaInfo, PlaceCard, PlaceFull, RegionRow } from './store';

export type Ctx = { env: JmEnv; origin: string; path: string; settings: Record<string, Record<string, string>>; ads?: AdCfg | null; nonce?: string };
type Crumb = [string, string?];
export type Page = {
  title: string; desc?: string; canonical?: string; image?: string; imageAlt?: string; noindex?: boolean; type?: 'website' | 'article';
  ld?: unknown[]; body: string; map?: boolean; globe?: boolean; crumbs?: Crumb[]; status?: number; active?: string; extraHead?: string;
  adSlots?: number; // jumlah slot iklan yang dirender di halaman ini (memicu CSP ketat + nonce di public.ts)
};

const NAV: [string, string, string][] = [['/', 'Beranda', 'home'], ['/peta', 'Peta', 'peta'], ['/tempat', 'Tempat', 'tempat'], ['/destinasi', 'Destinasi', 'destinasi'], ['/pendakian', 'Pendakian', 'pendakian'], ['/sejarah', 'Sejarah', 'sejarah'], ['/tempat-unik', 'Tempat Unik', 'unik'], ['/artikel', 'Artikel', 'artikel']];
const ld = (o: unknown) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
export const qs = (p: Record<string, string | number | undefined | null>) => {
  const s = Object.entries(p).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join('&');
  return s ? '?' + s : '';
};
const dateId = (iso: string | null | undefined) => (iso ? docDateLabel(iso.slice(0, 10), 'day', Number(iso.slice(0, 4))) : '');
const WIDTHS = [320, 640, 960, 1280];
// eager: gambar LCP (fetchpriority tinggi). near: tampil di layar pertama tapi bukan LCP (dimuat langsung, prioritas normal).
// Selain itu lazy. Lazy pada gambar di atas lipatan memperburuk LCP, jadi baris pertama kartu daftar memakai near.
export function img(key: string | null | undefined, alt: string | null | undefined, o: { w?: number | null; h?: number | null; sizes?: string; eager?: boolean; near?: boolean; cls?: string; name?: string | null } = {}): string {
  if (!key) return '';
  const load = o.eager ? 'fetchpriority="high"' : o.near ? 'decoding="async"' : 'loading="lazy" decoding="async"';
  const dim = o.w && o.h ? ` width="${o.w}" height="${o.h}"` : '';
  // .im: penanda gambar konten (skeleton & penanda termuat di /jm.css + /jm-t.js); ikon/logo tidak memakainya.
  const cls = ` class="im${o.cls ? ' ' + o.cls : ''}"`;
  // Aset demo ikut disimpan di static assets agar landing contoh langsung tampil tanpa unggah R2.
  // Saat gambar diganti lewat panel admin, key uploads/... tetap dilayani endpoint /media seperti biasa.
  if (/^demo\/[a-z0-9-]+\.webp$/.test(key)) return `<img${cls} src="/${key}" alt="${esc(alt || '')}"${dim} ${load}>`;
  const base = mediaPath(key, o.name || alt); // nama berkas dari teks alt (SEO)
  const set = WIDTHS.map(w => `${base}?w=${w} ${w}w`).join(', ');
  return `<img${cls} src="${base}?w=960" srcset="${set}" sizes="${o.sizes || '(min-width:900px) 33vw, 100vw'}" alt="${esc(alt || '')}"${dim} ${load}>`;
}
const ogImg = (c: Ctx, key?: string | null, alt?: string | null) => `${c.origin}${key ? (/^demo\/[a-z0-9-]+\.webp$/.test(key) ? `/${key}` : `${mediaPath(key, alt)}?w=1200&f=jpg`) : '/og-image.png'}`;

export function layout(c: Ctx, p: Page): string {
  const site = c.settings.site || {}, name = BRAND.name;
  const full = p.title.includes(name) ? p.title : `${p.title} | ${name}`;
  const desc = p.desc || site.description || BRAND.description;
  const canon = `${c.origin}${p.canonical ?? c.path}`;
  const crumbs = p.crumbs?.length ? [['Beranda', '/'], ...p.crumbs] as Crumb[] : [];
  const ldAll = [...(p.ld || [])];
  if (crumbs.length) ldAll.push({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: crumbs.map(([n, u], i) => ({ '@type': 'ListItem', position: i + 1, name: n, ...(u ? { item: c.origin + u } : {}) })) });
  const head = `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(full)}</title><meta name="description" content="${esc(plain(desc, 200))}"><link rel="canonical" href="${esc(canon)}">
${p.noindex ? '<meta name="robots" content="noindex,follow">' : '<meta name="robots" content="index,follow,max-image-preview:large">'}
<meta name="theme-color" content="${BRAND.color}">
<meta property="og:type" content="${p.type || 'website'}"><meta property="og:site_name" content="${name}"><meta property="og:locale" content="id_ID"><meta property="og:title" content="${esc(full)}"><meta property="og:description" content="${esc(plain(desc, 200))}"><meta property="og:url" content="${esc(canon)}"><meta property="og:image" content="${esc(p.image || ogImg(c))}">${p.imageAlt ? `<meta property="og:image:alt" content="${esc(p.imageAlt)}">` : ''}
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(full)}"><meta name="twitter:description" content="${esc(plain(desc, 200))}"><meta name="twitter:image" content="${esc(p.image || ogImg(c))}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="icon" href="/favicon-32x32.png" sizes="32x32" type="image/png"><link rel="icon" href="/favicon.ico" sizes="48x48"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><link rel="manifest" href="/site.webmanifest">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap">
<link rel="stylesheet" href="/jm.css?v=22"><link rel="stylesheet" href="/jm-embed.css?v=1">${p.map && p.active !== 'home' ? '<link rel="stylesheet" href="/jm-map.css">' : ''}
<link rel="alternate" type="application/rss+xml" title="${esc(name)} — Artikel (RSS)" href="/feed.xml"><link rel="alternate" type="application/atom+xml" title="${esc(name)} — Artikel (Atom)" href="/atom.xml">${c.ads ? `<meta name="google-adsense-account" content="${esc(c.ads.client)}">` : ''}${p.extraHead || ''}
${ldAll.map(ld).join('\n')}</head>`;
  const nav = NAV.map(([h, l, k]) => `<a href="${h}"${p.active === k ? ' aria-current="page" class="on"' : ''}>${l}</a>`).join('');
  const bc = crumbs.length > 1 ? `<nav class="bc" aria-label="Jejak halaman">${crumbs.map(([n, u], i) => (u && i < crumbs.length - 1 ? `<a href="${u}">${esc(n)}</a>` : `<span aria-current="page">${esc(n)}</span>`)).join('<i>›</i>')}</nav>` : '';
  const nn = c.nonce ? ` nonce="${esc(c.nonce)}"` : '';
  const beacon = c.env.CF_BEACON_TOKEN ? `<script defer${nn} src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='${esc(JSON.stringify({ token: c.env.CF_BEACON_TOKEN }))}'></script>` : '';
  const adsJs = c.ads ? `<script src="/jm-ads.js" defer${nn} data-client="${esc(c.ads.client)}"></script>` : '';
  return `${head}<body${p.active === 'home' ? ' class="home"' : ''}><a class="skip" href="#isi">Lewati ke konten</a>
<header class="hd"><div class="wrap hd-in"><a class="brand" href="/" aria-label="${name} — Beranda"><img src="/logo-mark.svg" width="36" height="36" alt=""><span>Jendela<b>-maps</b></span></a>
<input type="checkbox" id="mn-t" class="mn-t" aria-label="Buka menu" aria-controls="nv"><label class="mn-b" for="mn-t" aria-hidden="true"><span></span></label>
<nav class="nv" id="nv" aria-label="Utama">${nav}</nav></div></header>
<div class="sbar"><div class="wrap"><form class="sr" action="/tempat" method="get" role="search"><input type="search" name="q" placeholder="Cari tempat di Nusantara…" aria-label="Cari tempat" maxlength="80" autocomplete="off"><button aria-label="Cari">⌕</button></form></div></div>
<main id="isi">${p.body.startsWith('<section class="hero"') ? '' : `<div class="wrap">${bc}</div>`}${p.body}</main>
<footer class="ft"><div class="wrap ft-in"><div><a class="brand" href="/"><img src="/logo-mark.svg" width="32" height="32" alt=""><span>Jendela<b>-maps</b></span></a><p>${esc(BRAND.principle)}</p>${site.footer_note ? `<p class="dim">${esc(site.footer_note)}</p>` : ''}<p class="ft-mail">Email: <a href="mailto:${BRAND.email}">${BRAND.email}</a></p></div>
<nav aria-label="Jelajahi"><b>Jelajahi</b><a href="/peta">Peta Nusantara</a><a href="/tempat">Direktori tempat</a><a href="/destinasi">Destinasi</a><a href="/pendakian">Pendakian gunung</a><a href="/sejarah">Sejarah</a><a href="/tempat-unik">Tempat unik</a></nav>
<nav aria-label="Lainnya"><b>Lainnya</b><a href="/artikel">Artikel</a><a href="/wilayah">Wilayah</a><a href="/feed.xml">Umpan RSS</a><a href="/sitemap.xml">Peta situs</a></nav></div>
<div class="wrap ft-mid">${socialHtml(c.settings.social)}<div class="ft-bar"><p class="ft-c">© ${new Date().getUTCFullYear()} ${name}</p><nav class="ft-l" aria-label="Info"><a href="/kebijakan-privasi">Kebijakan Privasi</a><a href="mailto:${BRAND.email}">Hubungi kami</a>${c.ads ? '<button type="button" class="lk js-consent">Atur persetujuan iklan</button>' : ''}</nav></div></div>
<div class="wrap cred"><svg class="cred-ic" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m8 7-5 5 5 5"/><path d="m16 7 5 5-5 5"/><path d="m14 4-4 16"/></svg><span>developed by</span> <a href="https://rutusdev.com" rel="noopener" aria-label="Dikembangkan oleh @hndx07 — rutusdev.com">@hndx07</a></div>
<div class="ft-mark" aria-hidden="true"><span>Jendela-maps</span></div></footer>
<script src="/jm-t.js" defer${nn}></script><script src="/jm-embed.js?v=1" defer${nn}></script>${adsJs}${beacon}${p.map ? `<script type="module"${nn} src="/jm-map.js"></script>` : ''}${p.globe ? `<script type="module"${nn} src="/jm-globe.js"></script>` : ''}${p.globe ? `<script src="/jm-fx.js?v=2" defer${nn}></script>` : ''}${p.globe ? `<script src="/jm-slide.js?v=4" defer${nn}></script><script src="/jm-rail.js?v=4" defer${nn}></script>` : ''}</body></html>`;
}

// ---------- potongan umum ----------
export function placeCard(c: PlaceCard, near = false): string {
  const cats = c.cats.slice(0, 2).map(x => `<span class="chip">${esc(x.name)}</span>`).join('');
  return `<article class="card"><a class="cov" href="/tempat/${c.slug}" tabindex="-1" aria-hidden="true">${c.cover_key ? img(c.cover_key, c.cover_alt || c.title, { w: c.cover_w, h: c.cover_h, near }) : '<span class="ph" aria-hidden="true"></span>'}</a>
<div class="cb"><div class="chips">${cats}</div><h3><a href="/tempat/${c.slug}">${esc(c.title)}</a></h3>${c.region_name ? `<p class="rg">${esc(c.region_name)}</p>` : ''}${c.summary ? `<p>${esc(plain(c.summary, 120))}</p>` : ''}${c.history_count ? `<p class="hs"><a href="/tempat/${c.slug}/riwayat">${c.history_count} catatan dokumentasi</a></p>` : ''}</div></article>`;
}
export function articleCard(a: ArticleCard, near = false): string {
  return `<article class="card"><a class="cov" href="/artikel/${a.slug}" tabindex="-1" aria-hidden="true">${a.cover_key ? img(a.cover_key, a.cover_alt || a.title, { w: a.cover_w, h: a.cover_h, near }) : '<span class="ph" aria-hidden="true"></span>'}</a>
<div class="cb"><div class="chips"><span class="chip">${esc(ARTICLE_LABEL[a.article_type] || a.article_type)}</span></div><h3><a href="/artikel/${a.slug}">${esc(a.title)}</a></h3>${a.excerpt ? `<p>${esc(plain(a.excerpt, 130))}</p>` : ''}<p class="dim">${a.published_at ? dateId(a.published_at) : ''}</p></div></article>`;
}
// Ikon media sosial di footer: muncul otomatis hanya untuk kolom yang diisi di Admin → Pengaturan; URL divalidasi ulang saat render.
const socialHtml = (s: Record<string, string> = {}): string => {
  const items = SOCIALS.map(x => { const u = normSocial(x.key, s[x.key]); return u ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer me" aria-label="${x.label} ${BRAND.name}" title="${x.label}">${x.svg}</a>` : ''; }).join('');
  return items ? `<div class="ft-soc" role="group" aria-label="Media sosial">${items}</div>` : '';
};

export function pager(base: string, params: Record<string, string | number | undefined>, page: number, total: number, per: number): string {
  const pages = Math.max(1, Math.ceil(total / per)); if (pages <= 1) return '';
  const href = (n: number) => base + qs({ ...params, page: n > 1 ? n : undefined });
  const nums = [...new Set([1, page - 1, page, page + 1, pages])].filter(n => n >= 1 && n <= pages).sort((a, b) => a - b);
  let last = 0; const items = nums.map(n => { const gap = n - last > 1 ? '<span class="gap">…</span>' : ''; last = n; return `${gap}${n === page ? `<span class="cur" aria-current="page">${n}</span>` : `<a href="${href(n)}">${n}</a>`}`; }).join('');
  return `<nav class="pg" aria-label="Halaman">${page > 1 ? `<a rel="prev" href="${href(page - 1)}">← Sebelumnya</a>` : ''}${items}${page < pages ? `<a rel="next" href="${href(page + 1)}">Berikutnya →</a>` : ''}</nav>`;
}
const empty = (t: string) => `<p class="empty">${esc(t)}</p>`;
const mapBox = (c: Ctx, o: { kategori?: string; wilayah?: string; focus?: string; compact?: boolean; points?: unknown[] } = {}) =>
  `<div id="jm-map" class="jm-map${o.compact ? ' compact' : ''}" data-api="/api/jm/map" data-style="${esc(c.env.MAP_STYLE_URL || '')}" data-kategori="${esc(o.kategori || '')}" data-wilayah="${esc(o.wilayah || '')}" data-focus="${esc(o.focus || '')}"${o.points ? ` data-titik="${esc(JSON.stringify(o.points))}"` : ''} role="region" aria-label="Peta interaktif" aria-busy="true"></div>`;

// Tempat pilihan: daftar ringkas di kiri, slide besar di kanan (yang terbesar/pertama = terbaru). Tata letak sama di ponsel, tablet, dan PC.
export function featuredBlock(rows: PlaceCard[]): string {
  const slides = rows.slice(0, 6);
  const cat = (r: PlaceCard) => (r.cats[0] ? `<span class="fp-k">${esc(r.cats[0].name)}</span>` : '');
  const sl = slides.map((r, i) => `<li class="fp-sl" id="fp-${i + 1}" role="group" aria-roledescription="slide" aria-label="${i + 1} dari ${slides.length}"><a class="fp-m" href="/tempat/${r.slug}" tabindex="-1" aria-hidden="true">${r.cover_key ? img(r.cover_key, r.cover_alt || r.title, { w: r.cover_w, h: r.cover_h, sizes: '(min-width:1100px) 680px, 62vw' }) : '<span class="ph" aria-hidden="true"></span>'}</a>
<div class="fp-b">${cat(r)}<h3><a href="/tempat/${r.slug}">${esc(r.title)}</a></h3>${r.summary ? `<p class="fp-s2">${esc(plain(r.summary, 160))}</p>` : ''}<p class="fp-meta">${[r.region_name ? esc(r.region_name) : '', r.history_count ? `${r.history_count} catatan dokumentasi` : ''].filter(Boolean).join(' • ')}</p></div></li>`).join('');
  const dots = slides.length > 1 ? `<div class="fp-ctl"><button type="button" class="fp-nav fp-prev" aria-label="Tempat sebelumnya" hidden>‹</button><div class="fp-dots" role="group" aria-label="Pilih slide">${slides.map((_, i) => `<button type="button" aria-label="Slide ${i + 1}"${i === 0 ? ' aria-current="true"' : ''}></button>`).join('')}</div><button type="button" class="fp-nav fp-next" aria-label="Tempat berikutnya" hidden>›</button></div>` : '';
  // Thumbnail adalah tautan langsung ke halaman tempat (bukan tombol); data-fp-thumb hanya dipakai skrip untuk menandai slide yang sedang tampil.
  const ls = slides.map((r, i) => `<li><a class="fp-i" href="/tempat/${r.slug}" data-fp-thumb="${i}"${i === 0 ? ' aria-current="true"' : ''}><span class="fp-t">${r.cover_key ? img(r.cover_key, r.cover_alt, { w: r.cover_w, h: r.cover_h, sizes: '120px' }) : '<span class="ph" aria-hidden="true"></span>'}</span><span class="fp-x"><b>${esc(r.title)}</b>${r.region_name ? `<small>${esc(r.region_name)}</small>` : ''}</span></a></li>`).join('');
  return `<div class="fp${slides.length ? '' : ' solo'}" data-fp>${slides.length ? `<ol class="fp-l">${ls}</ol>` : ''}<div class="fp-s" role="region" aria-roledescription="carousel" aria-label="Tempat terbaru"><ul class="fp-tr" tabindex="0">${sl}</ul>${dots}</div></div>`;
}

// Spotlight: tempat paling sering dikunjungi. Teks + kendali di kiri, kartu tegak yang bisa digeser di kanan. Filter kategori & tombol digeser oleh /jm-rail.js (tanpa JS tetap bisa digeser).
export function spotlightBlock(rows: PlaceCard[], title: string): string {
  const items = rows.slice(0, 8); if (!items.length) return '';
  const cats = new Map<string, string>(); items.forEach(r => r.cats.forEach(x => { if (!cats.has(x.slug)) cats.set(x.slug, x.name); }));
  const chips = cats.size > 1 ? `<div class="rx-f sp-f" role="group" aria-label="Filter kategori" hidden><button type="button" data-f="" aria-pressed="true">Semua</button>${[...cats].map(([k, n]) => `<button type="button" data-f="${esc(k)}" aria-pressed="false">${esc(n)}</button>`).join('')}</div>` : '';
  const cards = items.map(r => `<li class="rx-c sp-c" data-k="${esc(r.cats.map(x => x.slug).join(' '))}"><a class="sp-a" href="/tempat/${r.slug}" aria-label="${esc(r.title)}">${r.cover_key ? img(r.cover_key, r.cover_alt || r.title, { w: r.cover_w, h: r.cover_h, sizes: '(min-width:900px) 330px, 70vw' }) : '<span class="ph" aria-hidden="true"></span>'}<span class="sp-o">${r.cats[0] ? `<small class="sp-t">${esc(r.cats[0].name)}</small>` : ''}<b>${esc(r.title)}</b>${r.region_name ? `<em>${esc(r.region_name)}</em>` : ''}${r.summary ? `<span class="sp-s">${esc(plain(r.summary, 120))}</span>` : ''}</span></a></li>`).join('');
  return `<section class="sp-full" aria-labelledby="sp-h"><i class="corners top" aria-hidden="true"></i><div class="wrap wide sp-in" data-rail>${chips}<div class="sp-grid"><div class="sp-l"><p class="sp-k">Spotlight</p><h2 id="sp-h">${esc(title)}</h2><p class="sp-d">Tempat yang paling banyak dibuka pengunjung dalam 90 hari terakhir.</p><a class="btn sp-btn" href="/tempat">Lihat semua tempat <span aria-hidden="true">→</span></a></div>
<div class="sp-r"><ul class="rx-tr" tabindex="0" aria-label="Tempat paling sering dikunjungi">${cards}</ul></div>
<div class="sp-ctl"><div class="rx-p" aria-hidden="true"><i></i></div><div class="sp-row"><p class="rx-n" aria-live="polite"><b>1</b><span> / ${items.length}</span></p><div class="sp-bt"><button type="button" class="rx-nav rx-prev" aria-label="Sebelumnya" hidden>${CHEV_L}</button><button type="button" class="rx-nav rx-next" aria-label="Berikutnya" hidden>${CHEV_R}</button></div></div></div></div></div></section>`;
}
const CHEV_L = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
const CHEV_R = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
const ARROW = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

// Artikel terbaru: tab jenis (pil) + kartu membulat yang bisa digeser, tombol panah di tepi gambar.
export function articleRail(rows: ArticleCard[]): string {
  const types = [...new Set(rows.map(a => a.article_type))];
  const tabs = types.length > 1 ? `<div class="rx-f ar-tabs" role="group" aria-label="Filter jenis artikel" hidden><button type="button" data-f="" aria-pressed="true">Semua</button>${types.map(t => `<button type="button" data-f="${esc(t)}" aria-pressed="false">${esc(ARTICLE_LABEL[t] || t)}</button>`).join('')}</div>` : '';
  const cards = rows.map((a, i) => { const lb = ARTICLE_LABEL[a.article_type] || a.article_type;
    return `<li class="rx-c ar-c" data-k="${esc(a.article_type)}"><article class="ar-card"><a class="ar-m" href="/artikel/${a.slug}" tabindex="-1" aria-hidden="true">${a.cover_key ? img(a.cover_key, a.cover_alt || a.title, { w: a.cover_w, h: a.cover_h, near: i < 2, sizes: '(min-width:900px) 400px, 80vw' }) : '<span class="ph" aria-hidden="true"></span>'}<span class="ar-tag"><img src="/logo-mark.svg" width="30" height="30" alt="" loading="lazy" decoding="async"></span></a>
<div class="ar-b"><div class="ar-tx"><h3><a href="/artikel/${a.slug}">${esc(a.title)}</a></h3><p class="ar-x">${[esc(lb), a.published_at ? dateId(a.published_at) : ''].filter(Boolean).join(' · ')}</p></div><a class="ar-go" href="/artikel/${a.slug}" aria-label="Baca: ${esc(a.title)}">${ARROW}</a></div></article></li>`; }).join('');
  return `<div class="ar-in" data-rail>${tabs}<div class="rx-v"><button type="button" class="rx-nav rx-prev ar-nav" aria-label="Artikel sebelumnya" hidden>${CHEV_L}</button><ul class="rx-tr ar-tr" tabindex="0" aria-label="Artikel terbaru">${cards}</ul><button type="button" class="rx-nav rx-next ar-nav" aria-label="Artikel berikutnya" hidden>${CHEV_R}</button></div></div>`;
}

// Panduan singkat memakai peta (beranda: ringkas; halaman Peta: lengkap dengan filter). <details> tertutup; hanya terbuka bila pengunjung membukanya.
export function mapGuide(full: boolean): string {
  const steps = [
    `<b>Geser dan perbesar.</b> Seret peta untuk berpindah, pakai tombol + / − di kanan atas, atau cubit layar.${full ? '' : ' Di beranda, geser dengan dua jari (ponsel) atau tahan Ctrl sambil menggulir (komputer) agar halaman tetap bisa digulir.'}`,
    `<b>Baca penandanya.</b> <span class="mg-sw" aria-hidden="true"><i class="mg-cl">12</i></span> lingkaran biru bernomor berisi beberapa tempat sekaligus; ketuk untuk memperbesar sampai terpisah. <span class="mg-sw" aria-hidden="true"><i class="mg-pt"></i></span> titik biru tua adalah satu tempat.`,
    `<b>Ketuk titik untuk membuka tempat.</b> Kartu kecil menampilkan nama, kategori, dan wilayah; pilih <em>Buka tempat</em> untuk melihat halaman lengkapnya: ringkasan, dokumentasi perubahan dari tahun ke tahun, sumber, dan info kunjungan.`,
    ...(full ? [`<b>Saring dengan Kategori dan Wilayah</b> di atas peta lalu tekan <em>Terapkan</em>, misalnya hanya wisata alam di satu provinsi. Daftar tempat di bawah peta memuat isi yang sama dalam bentuk teks.`, `<b>Dari halaman tempat atau wilayah</b>, tautan <em>Lihat di peta</em> langsung membawa Anda ke lokasinya.`] : []),
  ];
  return `<details class="mg"><summary>Cara memakai peta</summary><p class="mg-lead">Peta ini cara tercepat menemukan tempat dan tulisan yang sudah dibuat di Jendela Maps: temukan lokasinya dulu, lalu buka halamannya.</p><ol class="mg-l">${steps.map(x => `<li>${x}</li>`).join('')}</ol>${full ? '' : '<p class="mg-more"><a href="/peta">Buka peta penuh dengan filter kategori dan wilayah →</a></p>'}</details>`;
}

// ---------- Beranda ----------
// Judul <title> beranda: deskriptif (bukan hanya nama merek). Bisa diganti di Admin → Pengaturan → "Judul SEO beranda".
export const HOME_TITLE = `${BRAND.name} — Peta, Sejarah, dan Tempat Menarik di Nusantara`;
export function home(c: Ctx, d: { featured: PlaceCard[]; spotlight: PlaceCard[]; articles: ArticleCard[]; history: any[]; cats: CatRow[]; counts: { places: number; history: number; regions: number }; mappable: boolean }): Page {
  const s = c.settings.site || {};
  const stats = [[d.counts.places, 'tempat'], [d.counts.history, 'catatan dokumentasi'], [d.counts.regions, 'wilayah']].filter(x => Number(x[0]) > 0)
    .map(([n, l]) => `<li><b>${Number(n).toLocaleString('id-ID')}</b><span>${l}</span></li>`).join('');
  const tiles = [['/peta', s.tile_1_title || 'Peta interaktif', s.tile_1_desc || 'Eksplorasi seluruh Nusantara', 'peta'], ['/sejarah', s.tile_2_title || 'Warisan sejarah', s.tile_2_desc || 'Telusuri jejak masa lalu', 'sejarah'], ['/tempat', s.tile_3_title || 'Dokumentasi tahunan', s.tile_3_desc || 'Lihat perubahan dari tahun ke tahun', 'dokumentasi'], ['/destinasi', s.tile_4_title || 'Destinasi wisata', s.tile_4_desc || 'Temukan tempat terbaik', 'destinasi']]
    .map(([h, t, x, ic]) => `<a class="tile" href="${h}"><img class="ti" src="/jm-ic-${ic}.png" width="56" height="56" alt="" loading="lazy" decoding="async"><b>${esc(t)}</b><span>${esc(x)}</span></a>`).join('');
  const body = `<section class="hero"><div class="hero-ww" id="jm-globe" aria-hidden="true"></div><div class="wrap hero-in"><h1>${esc(s.hero_title || BRAND.name)}</h1><p class="lead">${esc(s.hero_subtitle || BRAND.tagline)}</p>
<p class="sub">${esc(s.hero_intro || 'Jelajahi destinasi wisata, warisan sejarah, budaya, dan tempat unik di Indonesia, lengkap dengan dokumentasi perubahan dari tahun ke tahun.')}</p>
<div class="cta"><a class="btn" href="/peta">Jelajahi Peta</a><a class="btn alt" href="/tempat">Lihat Semua Tempat →</a></div>${stats ? `<ul class="stats">${stats}</ul>` : ''}</div><i class="corners bottom" aria-hidden="true"></i></section>
<div class="wrap"><div class="tiles">${tiles}</div>
${d.cats.some(x => x.n) ? `<section class="sec"><h2>${esc(s.categories_title || 'Jelajahi menurut kategori')}</h2><div class="chips big">${d.cats.filter(x => x.n).map(x => `<a class="chip" href="/tempat?kategori=${x.slug}">${esc(x.name)} <small>${x.n}</small></a>`).join('')}</div></section>` : ''}
${d.mappable ? `<section class="sec"><div class="sec-h"><h2>${esc(s.map_title || 'Peta Nusantara')}</h2><a href="/peta">Buka peta penuh →</a></div>${mapGuide(false)}${mapBox(c, { compact: true })}</section>` : ''}
<section class="sec"><div class="sec-h"><h2>${esc(s.featured_title || 'Tempat pilihan')}</h2><a href="/tempat">Semua tempat →</a></div>${d.featured.length ? featuredBlock(d.featured) : empty('Belum ada tempat yang diterbitkan.')}</section>
${d.history.length ? `<section class="sec"><div class="sec-h"><h2>${esc(s.history_title || 'Dokumentasi perubahan terbaru')}</h2></div><div class="hl">${d.history.map(h => `<a class="hi" href="/tempat/${h.place_slug}/riwayat">${h.photo ? img(h.photo, h.photo_alt || `${h.title} — ${h.place_title}`, { sizes: '120px' }) : '<span class="ph"></span>'}<span><small>${esc(docDateLabel(h.documented_at, h.date_precision, h.year))} · ${esc(CHANGE_LABEL[h.change_type] || '')}</small><b>${esc(h.title)}</b><em>${esc(h.place_title)}</em></span></a>`).join('')}</div></section>` : ''}
${d.articles.length ? `<section class="sec"><div class="sec-h"><h2>${esc(s.articles_title || 'Artikel terbaru')}</h2><a href="/artikel">Semua artikel →</a></div>${articleRail(d.articles)}</section>` : ''}</div>
${spotlightBlock(d.spotlight, s.spotlight_title || 'Paling sering dikunjungi')}`;
  return { title: s.seo_title || HOME_TITLE, desc: s.description || BRAND.description, active: 'home', body, map: d.mappable, globe: true, canonical: '/',
    ld: [{ '@context': 'https://schema.org', '@type': 'WebSite', name: BRAND.name, url: c.origin, description: BRAND.description, inLanguage: 'id', potentialAction: { '@type': 'SearchAction', target: `${c.origin}/tempat?q={search_term_string}`, 'query-input': 'required name=search_term_string' } },
      { '@context': 'https://schema.org', '@type': 'Organization', name: BRAND.name, url: c.origin, logo: `${c.origin}/android-chrome-512x512.png` }] };
}

// ---------- Direktori & kurasi ----------
export function directory(c: Ctx, d: { title: string; intro: string; base: string; active: string; list: { rows: PlaceCard[]; total: number; page: number; per: number }; cats: CatRow[]; regions: RegionRow[];
  f: { q?: string; kategori?: string; wilayah?: string; sort?: string }; groupCats?: CatRow[]; showFilter?: boolean; mapCat?: string }): Page {
  const f = d.f, filtered = !!(f.q || f.kategori || f.wilayah || (f.sort && f.sort !== 'terbaru'));
  const opt = (v: string, l: string, cur?: string) => `<option value="${esc(v)}"${cur === v ? ' selected' : ''}>${esc(l)}</option>`;
  const catList = d.groupCats || d.cats;
  const form = d.showFilter === false ? '' : `<form class="flt" action="${d.base}" method="get"><label>Cari<input type="search" name="q" value="${esc(f.q || '')}" maxlength="80" placeholder="Nama atau alamat"></label>
<label>Kategori<select name="kategori"><option value="">Semua kategori</option>${catList.map(x => opt(x.slug, x.name, f.kategori)).join('')}</select></label>
<label>Wilayah<select name="wilayah"><option value="">Seluruh Nusantara</option>${d.regions.map(x => opt(x.slug, x.type === 'provinsi' ? x.name : `${x.name} (${REGION_LABEL[x.type] || x.type})`, f.wilayah)).join('')}</select></label>
<label>Urutkan<select name="sort">${opt('terbaru', 'Terbaru', f.sort)}${opt('nama', 'Nama A–Z', f.sort)}${opt('diperbarui', 'Diperbarui', f.sort)}</select></label><button>Terapkan</button>${filtered ? `<a class="rst" href="${d.base}">Atur ulang</a>` : ''}</form>`;
  const params = { q: f.q, kategori: f.kategori, wilayah: f.wilayah, sort: f.sort && f.sort !== 'terbaru' ? f.sort : undefined };
  const catName = catList.find(x => x.slug === f.kategori)?.name, regName = d.regions.find(x => x.slug === f.wilayah)?.name;
  const title = [d.title, catName, regName].filter(Boolean).join(' — ') + (d.list.page > 1 ? ` (halaman ${d.list.page})` : '');
  const body = `<div class="wrap"><header class="ph-h"><h1>${esc(d.title)}</h1><p class="lead2">${esc(d.intro)}</p></header>${form}
${d.mapCat ? mapBox(c, { kategori: d.mapCat, wilayah: f.wilayah }) : ''}
<p class="count">${d.list.total.toLocaleString('id-ID')} tempat ditemukan</p>
${d.list.rows.length ? `<div class="grid">${d.list.rows.map((x, i) => placeCard(x, i < 3)).join('')}</div>` : empty(filtered ? 'Tidak ada tempat yang cocok dengan penelusuran ini.' : 'Belum ada tempat yang diterbitkan.')}
${pager(d.base, params, d.list.page, d.list.total, d.list.per)}</div>`;
  const cleanParams = { kategori: f.kategori, wilayah: f.wilayah, page: d.list.page > 1 ? d.list.page : undefined };
  return { title, desc: d.intro, active: d.active, body, map: !!d.mapCat, noindex: !!f.q || !!f.sort && f.sort !== 'terbaru', canonical: d.base + qs(cleanParams), crumbs: [[d.title]],
    ld: d.list.rows.length ? [{ '@context': 'https://schema.org', '@type': 'ItemList', itemListElement: d.list.rows.map((r, i) => ({ '@type': 'ListItem', position: (d.list.page - 1) * d.list.per + i + 1, url: `${c.origin}/tempat/${r.slug}`, name: r.title })) }] : [] };
}

// ---------- Detail tempat ----------
const visitRows = (p: PlaceFull) => [['Jam buka', p.visit_hours], ['Tiket', p.visit_ticket], ['Akses', p.visit_access], ['Fasilitas', p.visit_facilities], ['Kontak', p.visit_contact]].filter(x => x[1]);
export function placeDetail(c: Ctx, d: { p: PlaceFull; chain: RegionRow[]; gallery: any[]; sources: any[]; history: HistoryEntry[]; related: PlaceCard[]; articles: ArticleCard[] }): Page {
  const { p } = d, url = `/tempat/${p.slug}`;
  const visit = visitRows(p);
  const tourist = p.cats.some(x => TOURIST_SLUGS.includes(x.slug));
  const recent = d.history.slice(-3).reverse();
  const trail = hikeMapPoints(p);
  const hike = hikeSection(p, trail.length ? mapBox(c, { points: trail }) : '', dateId(p.hike_updated_at));
  const body = `<article class="wrap det"><header><div class="chips">${p.cats.map(x => `<a class="chip" href="/tempat?kategori=${x.slug}">${esc(x.name)}</a>`).join('')}</div><h1>${esc(p.title)}</h1>
${p.region_name ? `<p class="rg">${d.chain.map(r => `<a href="/wilayah/${r.slug}">${esc(r.name)}</a>`).join(', ')}</p>` : ''}
${p.verified_at ? `<p class="dim">Terakhir diverifikasi: ${dateId(p.verified_at)}</p>` : ''}</header>
${p.summary ? `<p class="lead2 place-summary">${esc(p.summary)}</p>` : ''}
${p.cover_key ? `<figure class="cover">${img(p.cover_key, p.cover_alt || p.title, { w: p.cover_w, h: p.cover_h, sizes: '(min-width:1100px) 1060px, 100vw', eager: true })}${p.cover_caption || p.cover_credit ? `<figcaption>${esc([p.cover_caption, p.cover_credit && `Foto: ${p.cover_credit}`].filter(Boolean).join(' · '))}</figcaption>` : ''}</figure>` : ''}
<div class="cols"><div class="main">${p.description ? `<div class="prose">${md(p.description)}</div>` : ''}
${hike}
${d.gallery.length ? `<section class="sec"><h2>Galeri</h2><div class="gal">${d.gallery.map(g => `<figure>${img(g.r2_key, g.alt_text || g.caption || `Foto ${p.title}`, { w: g.width, h: g.height, sizes: '(min-width:900px) 25vw, 50vw' })}${g.caption || g.credit ? `<figcaption>${esc([g.caption, g.credit && `Foto: ${g.credit}`].filter(Boolean).join(' · '))}</figcaption>` : ''}</figure>`).join('')}</div></section>` : ''}
<section class="sec" id="riwayat"><div class="sec-h"><h2>Perubahan dari tahun ke tahun</h2>${d.history.length ? `<a href="${url}/riwayat">Lihat seluruh dokumentasi →</a>` : ''}</div>
${d.history.length ? `<ol class="mini">${recent.map(h => `<li><b>${esc(docDateLabel(h.documented_at, h.date_precision, h.year))}</b> <span class="chip">${esc(CHANGE_LABEL[h.change_type] || '')}</span> ${esc(h.title)}</li>`).join('')}</ol>` : empty('Belum ada dokumentasi perubahan untuk tempat ini.')}</section>
${d.sources.length ? `<section class="sec"><h2>Sumber</h2><ul class="src">${d.sources.map(s => srcLine(s)).join('')}</ul></section>` : ''}</div>
<aside class="side"><div class="box"><h2>Informasi</h2><dl>${p.address ? `<dt>Alamat</dt><dd>${esc(p.address)}</dd>` : ''}${d.chain.length ? `<dt>Wilayah</dt><dd>${d.chain.map(r => `<a href="/wilayah/${r.slug}">${esc(r.name)}</a>`).join(' › ')}</dd>` : ''}
${p.latitude != null && p.longitude != null ? `<dt>Koordinat</dt><dd>${p.latitude.toFixed(5)}, ${p.longitude.toFixed(5)}<br><a href="/peta?tempat=${p.slug}">Lihat di peta Jendela Maps</a> · <a href="https://www.openstreetmap.org/?mlat=${p.latitude}&amp;mlon=${p.longitude}#map=15/${p.latitude}/${p.longitude}" rel="noopener" target="_blank">OpenStreetMap</a></dd>` : ''}</dl></div>
${visit.length ? `<div class="box"><h2>Informasi kunjungan</h2><dl>${visit.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl><p class="dim">${p.visit_updated_at ? `Diperbarui ${dateId(p.visit_updated_at)}. ` : ''}Periksa kembali ke pengelola sebelum berkunjung.</p></div>` : ''}</aside></div>
${d.articles.length ? `<section class="sec"><h2>Artikel terkait</h2><div class="grid">${d.articles.map(x => articleCard(x)).join('')}</div></section>` : ''}
${d.related.length ? `<section class="sec"><h2>Tempat terkait</h2><div class="grid">${d.related.map(x => placeCard(x)).join('')}</div></section>` : ''}</article>`;
  const geo = p.latitude != null && p.longitude != null ? { geo: { '@type': 'GeoCoordinates', latitude: p.latitude, longitude: p.longitude, ...(p.hike_elevation ? { elevation: p.hike_elevation } : {}) } } : {};
  const crumbs: Crumb[] = [['Tempat', '/tempat'], ...(d.chain.length ? [[d.chain[0].name, `/wilayah/${d.chain[0].slug}`] as Crumb] : []), [p.title]];
  const autoDesc = `${p.title}${p.region_name ? ` di ${p.region_name}` : ''}: informasi, foto, dan dokumentasi perubahan dari tahun ke tahun.`;
  return { title: p.seo_title || p.title, desc: p.seo_description || p.summary || plain(p.description) || autoDesc, active: 'tempat', body, map: trail.length > 0, crumbs, canonical: url,
    image: p.cover_key ? ogImg(c, p.cover_key, p.cover_alt) : undefined, imageAlt: p.cover_alt || undefined,
    ld: [{ '@context': 'https://schema.org', '@type': tourist ? 'TouristAttraction' : 'Place', name: p.title, url: c.origin + url, description: p.summary || plain(p.description) || autoDesc,
      ...(p.cover_key ? { image: [ogImg(c, p.cover_key, p.cover_alt)] } : {}),
      address: { '@type': 'PostalAddress', ...(p.address ? { streetAddress: p.address } : {}), ...(d.chain.length ? { addressRegion: d.chain[0].name } : {}), addressCountry: 'ID' }, ...geo }] };
}
function srcLine(s: { title: string; publisher?: string | null; url?: string | null; source_type?: string | null; accessed_at?: string | null }): string {
  const t = s.url && /^https?:\/\//.test(s.url) ? `<a href="${esc(s.url)}" rel="noopener nofollow" target="_blank">${esc(s.title)}</a>` : esc(s.title);
  return `<li>${t}${s.publisher ? ` — ${esc(s.publisher)}` : ''}${s.source_type ? ` <small>(${esc(SOURCE_LABEL[s.source_type] || s.source_type)})</small>` : ''}${s.accessed_at ? ` <small>diakses ${dateId(s.accessed_at)}</small>` : ''}</li>`;
}

// ---------- Timeline / riwayat ----------
// Foto before-after hanya bila ada ≥2 foto sekelompok dari catatan berbeda yang waktunya jelas dan bernarasi (alt/keterangan).
function comparisons(h: HistoryEntry[]) {
  const groups = new Map<string, { entry: HistoryEntry; m: HistoryEntry['media'][number] }[]>();
  for (const e of h) for (const m of e.media) if (m.comparison_group && (m.alt_text || m.caption)) (groups.get(m.comparison_group) || groups.set(m.comparison_group, []).get(m.comparison_group)!).push({ entry: e, m });
  const out: { name: string; a: { entry: HistoryEntry; m: any }; b: { entry: HistoryEntry; m: any } }[] = [];
  for (const [name, items] of groups) {
    const key = (x: { entry: HistoryEntry }) => x.entry.documented_at || String(x.entry.year);
    const sorted = [...items].sort((x, y) => key(x).localeCompare(key(y)));
    const a = sorted[0], b = sorted[sorted.length - 1];
    if (a.entry.id !== b.entry.id && key(a) !== key(b)) out.push({ name, a, b });
  }
  return out;
}
export function timeline(c: Ctx, d: { p: PlaceFull; history: HistoryEntry[] }): Page {
  const { p, history: h } = d, url = `/tempat/${p.slug}/riwayat`;
  const years = [...new Set(h.map(e => e.year))];
  const gaps = new Map<number, [number, number]>();
  years.forEach((y, i) => { const nx = years[i + 1]; if (nx && nx - y > 1) gaps.set(y, [y + 1, nx - 1]); });
  const cmp = comparisons(h);
  const fig = (x: { entry: HistoryEntry; m: any }, label: string) => `<figure>${img(x.m.r2_key, x.m.alt_text, { w: x.m.width, h: x.m.height, sizes: '(min-width:900px) 45vw, 100vw' })}<figcaption><b>${label}: ${esc(docDateLabel(x.entry.documented_at, x.entry.date_precision, x.entry.year))}</b>${x.m.caption ? ` — ${esc(x.m.caption)}` : ''}${x.m.credit ? ` <small>Foto: ${esc(x.m.credit)}</small>` : ''}</figcaption></figure>`;
  const entry = (e: HistoryEntry) => `<article class="te" id="c-${e.id.slice(0, 8)}"><header><time>${esc(docDateLabel(e.documented_at, e.date_precision, e.year))}</time><span class="chip">${esc(CHANGE_LABEL[e.change_type] || e.change_type)}</span></header><h3>${esc(e.title)}</h3>
${e.description ? `<div class="prose">${md(e.description)}</div>` : ''}
${e.media.length ? `<div class="gal">${e.media.map(m => `<figure>${img(m.r2_key, m.alt_text || m.caption || `${e.title} (${e.year})`, { w: m.width, h: m.height, sizes: '(min-width:900px) 25vw, 50vw' })}${m.caption || m.credit ? `<figcaption>${esc([m.caption, m.credit && `Foto: ${m.credit}`].filter(Boolean).join(' · '))}</figcaption>` : ''}</figure>`).join('')}</div>` : ''}
${e.source_title ? `<p class="dim">Sumber: ${srcLine({ title: e.source_title, publisher: e.source_publisher, url: e.source_url, source_type: e.source_type }).replace(/^<li>|<\/li>$/g, '')}</p>` : ''}
${e.correction_note ? `<p class="corr"><b>Catatan koreksi:</b> ${esc(e.correction_note)}</p>` : ''}</article>`;
  const body = h.length ? `<div class="wrap"><header class="ph-h"><h1>Riwayat: ${esc(p.title)}</h1><p class="lead2">Catatan perubahan ${esc(p.title)} dari tahun ke tahun. Hanya tahun yang memiliki dokumentasi yang ditampilkan.</p>
<p><a href="/tempat/${p.slug}">← Kembali ke profil tempat</a></p></header>
<nav class="yrs" aria-label="Loncat ke tahun">${years.map(y => `<a href="#y${y}">${y}</a>`).join('')}</nav>
${cmp.length ? `<section class="sec"><h2>Perbandingan foto</h2>${cmp.map(x => `<div class="ba"><h3>${esc(x.name)}</h3><div>${fig(x.a, 'Sebelum')}${fig(x.b, 'Sesudah')}</div></div>`).join('')}</section>` : ''}
<div class="tl">${years.map(y => `<section class="ty" id="y${y}"><h2>${y}</h2>${h.filter(e => e.year === y).map(entry).join('')}${gaps.has(y) ? `<p class="gp">Belum ada dokumentasi: ${gaps.get(y)![0] === gaps.get(y)![1] ? gaps.get(y)![0] : `${gaps.get(y)![0]}–${gaps.get(y)![1]}`}</p>` : ''}</section>`).join('')}</div></div>`
    : `<div class="wrap"><header class="ph-h"><h1>Riwayat: ${esc(p.title)}</h1></header>${empty('Belum ada dokumentasi perubahan untuk tempat ini.')}<p><a href="/tempat/${p.slug}">← Kembali ke profil tempat</a></p></div>`;
  return { title: `Riwayat ${p.title}`, desc: `Dokumentasi perubahan ${p.title} dari tahun ke tahun: catatan, foto, dan sumber.`, active: 'tempat', body, noindex: !h.length, canonical: url,
    crumbs: [['Tempat', '/tempat'], [p.title, `/tempat/${p.slug}`], ['Riwayat']], image: p.cover_key ? ogImg(c, p.cover_key, p.cover_alt) : undefined };
}

// ---------- Artikel ----------
export function articlesIndex(c: Ctx, d: { list: { rows: ArticleCard[]; total: number; page: number; per: number }; type?: string }): Page {
  const tabs = [['', 'Semua'], ...Object.entries(ARTICLE_LABEL)].map(([k, l]) => `<a class="chip${(d.type || '') === k ? ' on' : ''}" href="/artikel${qs({ jenis: k })}">${l}</a>`).join('');
  const body = `<div class="wrap"><header class="ph-h"><h1>Artikel</h1><p class="lead2">Sejarah, cerita lokal, ulasan, panduan, dan tulisan tematik tentang tempat-tempat di Nusantara.</p></header><div class="chips big">${tabs}</div>
${d.list.rows.length ? `<div class="grid">${d.list.rows.map((x, i) => articleCard(x, i < 3)).join('')}</div>` : empty('Belum ada artikel yang diterbitkan.')}${pager('/artikel', { jenis: d.type }, d.list.page, d.list.total, d.list.per)}</div>`;
  return { title: 'Artikel' + (d.list.page > 1 ? ` (halaman ${d.list.page})` : ''), desc: 'Artikel sejarah, cerita lokal, ulasan, dan panduan tentang tempat-tempat di Nusantara.', active: 'artikel', body, crumbs: [['Artikel']], canonical: '/artikel' + qs({ jenis: d.type, page: d.list.page > 1 ? d.list.page : undefined }) };
}
const READ_WPM = 200;
export const readMinutes = (words: number) => Math.max(1, Math.round(words / READ_WPM));
function toc(hs: MdHeading[]): string {
  const items = hs.filter(h => h.level < 4); if (items.length < 3) return '';
  let html = '', open = false, sub = false;
  for (const h of items) {
    const a = `<a href="#${h.id}">${esc(h.text)}</a>`;
    if (h.level === 3 && open) { if (!sub) { html += '<ol>'; sub = true; } html += `<li>${a}</li>`; }
    else { if (sub) { html += '</ol>'; sub = false; } if (open) html += '</li>'; html += `<li>${a}`; open = true; }
  }
  if (sub) html += '</ol>'; if (open) html += '</li>';
  return `<nav class="toc" aria-label="Daftar isi"><details open><summary>Daftar isi</summary><ol>${html}</ol></details></nav>`;
}
const pnLink = (a: ArticleCard | null, dir: 'prev' | 'next') => a
  ? `<a class="${dir === 'prev' ? 'pv' : 'nx'}" rel="${dir}" href="/artikel/${a.slug}"><small>${dir === 'prev' ? '← Artikel sebelumnya' : 'Artikel berikutnya →'}</small><b>${esc(a.title)}</b></a>` : '<span></span>';

export function articleDetail(c: Ctx, d: { a: any; places: PlaceCard[]; related: ArticleCard[]; prev: ArticleCard | null; next: ArticleCard | null; media: Map<string, MediaInfo> }): Page {
  const { a } = d, url = `/artikel/${a.slug}`;
  // Gambar di dalam isi: responsif (srcset), berukuran tetap (tanpa layout shift), dengan alt, keterangan, dan kredit dari menu Media.
  const image = (key: string, alt: string, cap: string) => {
    const m = d.media.get(key), text = [cap || m?.caption, m?.credit && `Foto: ${m.credit}`].filter(Boolean).join(' · ');
    return `<figure class="pf">${img(key, alt || m?.alt_text, { name: alt || m?.alt_text || a.title, w: m?.width, h: m?.height, sizes: '(min-width:900px) 760px, 100vw' })}${text ? `<figcaption>${esc(text)}</figcaption>` : ''}</figure>`;
  };
  const doc = renderMd(a.body, { image }), words = doc.words || wordCount(a.body), mins = readMinutes(words);
  const ads = placeAds(doc.blocks, words, c.ads || null);
  const pub = a.published_at as string | null, upd = a.updated_at as string | null;
  const edited = pub && upd && Date.parse(upd) - Date.parse(pub) > 864e5 ? dateId(upd) : '';
  const meta = [pub ? `<time datetime="${esc(pub)}">${dateId(pub)}</time>` : '', esc(a.author_name || 'Tim Editorial'), `±${mins} menit baca`, edited ? `Diperbarui ${edited}` : ''].filter(Boolean).join(' · ');
  const body = `<article class="wrap art"><header><div class="chips"><span class="chip">${esc(ARTICLE_LABEL[a.article_type] || a.article_type)}</span></div><h1>${esc(a.title)}</h1><p class="dim meta">${meta}</p></header>
${a.excerpt ? `<p class="lead2">${esc(a.excerpt)}</p>` : ''}
${a.cover_key ? `<figure class="cover">${img(a.cover_key, a.cover_alt || a.title, { w: a.cover_w, h: a.cover_h, sizes: '(min-width:1100px) 900px, 100vw', eager: true })}${a.cover_credit ? `<figcaption>Foto: ${esc(a.cover_credit)}</figcaption>` : ''}</figure>` : ''}
${toc(doc.headings)}<div class="prose">${ads.html}</div>
${d.places.length ? `<section class="sec"><h2>Tempat dalam artikel ini</h2><div class="grid">${d.places.map(x => placeCard(x)).join('')}</div></section>` : ''}
${d.prev || d.next ? `<nav class="pn" aria-label="Artikel sebelum dan sesudah">${pnLink(d.prev, 'prev')}${pnLink(d.next, 'next')}</nav>` : ''}
${d.related.length ? `<section class="sec"><h2>Artikel terkait</h2><div class="grid">${d.related.map(x => articleCard(x)).join('')}</div></section>` : ''}</article>`;
  const section = ARTICLE_LABEL[a.article_type] || a.article_type;
  const extraHead = `${pub ? `<meta property="article:published_time" content="${esc(pub)}">` : ''}${upd ? `<meta property="article:modified_time" content="${esc(upd)}">` : ''}<meta property="article:section" content="${esc(section)}">`;
  return { title: a.seo_title || a.title, desc: a.seo_description || a.excerpt || plain(a.body), active: 'artikel', body, type: 'article', canonical: url, crumbs: [['Artikel', '/artikel'], [a.title]], extraHead, adSlots: ads.slots,
    image: a.cover_key ? ogImg(c, a.cover_key, a.cover_alt) : undefined, imageAlt: a.cover_alt || undefined,
    ld: [{ '@context': 'https://schema.org', '@type': 'Article', headline: a.title, description: a.excerpt || plain(a.body, 200) || undefined, datePublished: pub || undefined, dateModified: upd || pub || undefined, inLanguage: 'id',
      articleSection: section, wordCount: words, timeRequired: `PT${mins}M`,
      // Penulis selalu ada: nama penulis bila diisi, jika tidak organisasi penerbit (Google mensyaratkan author untuk rich result Article).
      author: a.author_name ? { '@type': 'Person', name: a.author_name } : { '@type': 'Organization', name: BRAND.name, url: c.origin },
      publisher: { '@type': 'Organization', name: BRAND.name, logo: { '@type': 'ImageObject', url: `${c.origin}/android-chrome-512x512.png` } },
      image: [a.cover_key ? ogImg(c, a.cover_key, a.cover_alt) : ogImg(c)],
      ...(d.places.length ? { mentions: d.places.map(p => ({ '@type': 'Place', name: p.title, url: `${c.origin}/tempat/${p.slug}` })) } : {}),
      mainEntityOfPage: { '@type': 'WebPage', '@id': c.origin + url } }] };
}

// ---------- Kebijakan Privasi ----------
export const PRIVACY_UPDATED = '4 Desember 2026';
export function privacy(c: Ctx): Page {
  const mail = BRAND.email, name = BRAND.name;
  const keep = Math.max(30, Math.min(1500, Number(c.env.ANALYTICS_RETENTION_DAYS) || 400));
  const mapHost = (() => { try { return new URL(c.env.MAP_STYLE_URL || '').hostname.replace(/^tiles\./, ''); } catch { return ''; } })();
  const contact = `<a href="mailto:${mail}">${mail}</a>`;
  const adsSection = c.ads
    ? `<h2 id="iklan">Iklan dan cookie pihak ketiga</h2>
<p>Situs ini menampilkan iklan melalui Google AdSense pada sebagian halaman artikel. Google dan mitra periklanannya dapat memakai cookie atau pengenal perangkat serupa untuk menayangkan, mengukur, dan (bila Anda setuju) mempersonalisasi iklan, termasuk berdasarkan kunjungan Anda ke situs lain. Cara Google memakai data dari situs mitra dijelaskan di <a href="https://policies.google.com/technologies/partner-sites" rel="noopener" target="_blank">policies.google.com/technologies/partner-sites</a>.</p>
<p><b>Persetujuan Anda diminta lebih dulu.</b> Skrip iklan baru dimuat setelah Anda menekan “Setuju”. Bila Anda menekan “Tolak”, atau peramban Anda mengirim sinyal Do Not Track / Global Privacy Control, skrip iklan tidak dimuat dan tidak ada iklan yang tampil. Anda dapat mengubah pilihan kapan saja: <button type="button" class="lk js-consent">Atur persetujuan iklan</button>.</p>
<p>Anda juga dapat mengelola personalisasi iklan di <a href="https://adssettings.google.com" rel="noopener" target="_blank">adssettings.google.com</a> atau <a href="https://www.aboutads.info/choices" rel="noopener" target="_blank">aboutads.info/choices</a>.</p>`
    : `<h2 id="iklan">Iklan</h2><p>Saat ini situs ini tidak menampilkan iklan. Bila kelak iklan dipasang, halaman ini akan diperbarui dan persetujuan Anda diminta lebih dulu sebelum skrip iklan dimuat.</p>`;
  const body = `<div class="wrap"><header class="ph-h"><h1>Kebijakan Privasi</h1><p class="dim">Terakhir diperbarui: ${PRIVACY_UPDATED}</p></header>
<div class="prose pol"><p>Kebijakan ini menjelaskan data apa yang diproses ${esc(name)} saat Anda mengunjungi situs ini, untuk apa, dan pilihan yang Anda miliki. Kami berupaya mengumpulkan data sesedikit mungkin.</p>
<h2 id="data">Data yang kami proses</h2>
<ul><li><b>Statistik kunjungan (milik sendiri).</b> Saat Anda membuka halaman publik, peramban mengirim alamat halaman, sumber rujukan, dan lamanya halaman terlihat. Kami mencatat jenis perangkat (ponsel/tablet/desktop) dan negara (dari Cloudflare). Pengunjung dikenali lewat ID acak di penyimpanan lokal peramban (berlaku 30 hari) dan ID sesi sementara; keduanya bukan cookie, tidak memuat nama atau email, dan tidak dipakai di luar statistik. Alamat IP tidak disimpan di statistik; data disimpan sebagai agregat harian dengan pengenal ter-hash per hari. Sinyal Do Not Track dan Global Privacy Control dihormati: bila aktif, tidak ada data statistik yang dikirim.</li>
${c.env.CF_BEACON_TOKEN ? '<li><b>Cloudflare Web Analytics.</b> Layanan pengukuran lalu lintas tanpa cookie dari Cloudflare, untuk memantau performa dan jumlah kunjungan.</li>' : ''}
<li><b>Log teknis infrastruktur.</b> Cloudflare, penyedia hosting situs ini, memproses alamat IP dan data teknis permintaan untuk mengirim halaman, menjaga keamanan, dan mencegah penyalahgunaan.</li>
<li><b>Font dan peta.</b> Halaman memuat font dari Google Fonts, dan halaman peta memuat tile peta dari penyedia peta pihak ketiga${mapHost ? ` (${esc(mapHost)})` : ''}. Untuk itu peramban Anda menghubungi server mereka sehingga alamat IP Anda terlihat oleh mereka.</li>
<li><b>Email kontak.</b> Bila Anda menulis ke kami, kami memakai email dan isi pesan Anda hanya untuk membalas dan menindaklanjutinya.</li></ul>
<p>Kami tidak meminta akun, tidak menjual data pribadi, dan tidak memakai sidik jari perangkat.</p>
<h2 id="video">Video tersemat (YouTube, TikTok, Instagram)</h2>
<p>Sebagian halaman memuat video dari YouTube, TikTok, atau Instagram. <b>Video tidak dimuat otomatis.</b> Yang tampil lebih dulu hanyalah kartu dari situs ini; tidak ada permintaan ke penyedia video sebelum Anda menekan tombol putar. Setelah ditekan, peramban Anda memuat pemutar dari penyedia tersebut (YouTube lewat domain youtube-nocookie.com), sehingga penyedia dapat menerima alamat IP dan data peramban Anda serta dapat memasang cookie sesuai kebijakan privasinya sendiri. Setiap kartu juga menyediakan tautan untuk membukanya langsung di situs penyedia.</p>
${adsSection}
<h2 id="dasar">Dasar dan tujuan pemrosesan</h2><p>Statistik dan log teknis diproses atas kepentingan sah kami untuk mengoperasikan, mengamankan, dan memperbaiki situs. Cookie dan pengenal untuk iklan hanya dipakai atas persetujuan Anda.</p>
<h2 id="simpan">Lama penyimpanan</h2><p>Statistik agregat disimpan paling lama ${keep} hari. Data pengenal sementara untuk menghitung pengunjung unik dihapus dalam hitungan hari. Pesan email disimpan selama diperlukan untuk menindaklanjuti pesan tersebut.</p>
<h2 id="hak">Hak Anda</h2><p>Sesuai Undang-Undang Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi, Anda berhak meminta akses, perbaikan, atau penghapusan data pribadi Anda, menarik persetujuan, dan mengajukan keberatan atas pemrosesan. Hubungi kami di ${contact}; kami akan menanggapi secepatnya. Untuk menghapus ID statistik di perangkat Anda, kosongkan data situs di pengaturan peramban.</p>
<h2 id="anak">Anak-anak</h2><p>Situs ini ditujukan untuk umum dan tidak secara sengaja mengumpulkan data pribadi anak. Bila Anda orang tua atau wali dan menduga data anak Anda sampai kepada kami, hubungi kami agar dapat dihapus.</p>
<h2 id="tautan">Tautan ke situs lain</h2><p>Artikel dan halaman tempat dapat memuat tautan ke situs lain. Kami tidak mengendalikan kebijakan privasi situs tersebut.</p>
<h2 id="ubah">Perubahan kebijakan</h2><p>Perubahan akan dipublikasikan di halaman ini dengan tanggal pembaruan baru.</p>
<h2 id="kontak">Kontak</h2><p>Pertanyaan tentang kebijakan ini: ${contact}.</p></div></div>`;
  return { title: 'Kebijakan Privasi', desc: `Data yang diproses ${name}, cookie dan iklan, serta hak Anda atas data pribadi.`, body, canonical: '/kebijakan-privasi', crumbs: [['Kebijakan Privasi']] };
}

// ---------- Wilayah ----------
export function regionsIndex(c: Ctx, d: { regions: RegionRow[] }): Page {
  const top = d.regions.filter(r => !r.parent_id), kids = (id: string) => d.regions.filter(r => r.parent_id === id);
  const body = `<div class="wrap"><header class="ph-h"><h1>Wilayah</h1><p class="lead2">Telusuri tempat dan artikel menurut provinsi dan kabupaten/kota.</p></header>
<ul class="rl">${top.map(r => `<li><a href="/wilayah/${r.slug}">${esc(r.name)}</a>${r.n ? ` <small>${r.n} tempat</small>` : ''}${kids(r.id).length ? `<ul>${kids(r.id).map(k => `<li><a href="/wilayah/${k.slug}">${esc(k.name)}</a>${k.n ? ` <small>${k.n}</small>` : ''}</li>`).join('')}</ul>` : ''}</li>`).join('')}</ul></div>`;
  return { title: 'Wilayah', desc: 'Telusuri tempat dan artikel Nusantara menurut provinsi dan kabupaten/kota.', body, crumbs: [['Wilayah']], canonical: '/wilayah' };
}
export function regionPage(c: Ctx, d: { r: { region: RegionRow; chain: RegionRow[]; children: RegionRow[] }; list: { rows: PlaceCard[]; total: number; page: number; per: number }; articles: ArticleCard[] }): Page {
  const { region, chain, children } = d.r, url = `/wilayah/${region.slug}`;
  const body = `<div class="wrap"><header class="ph-h"><p class="dim">${esc(REGION_LABEL[region.type] || region.type)}</p><h1>${esc(region.name)}</h1><p class="lead2">Tempat dan artikel di ${esc(region.name)}.</p>
${children.length ? `<div class="chips big">${children.map(k => `<a class="chip" href="/wilayah/${k.slug}">${esc(k.name)}</a>`).join('')}</div>` : ''}</header>
<h2>Tempat <small class="dim">${d.list.total}</small></h2>${d.list.rows.length ? `<div class="grid">${d.list.rows.map((x, i) => placeCard(x, i < 3)).join('')}</div>` : empty(`Belum ada tempat yang diterbitkan di ${region.name}.`)}${pager(url, {}, d.list.page, d.list.total, d.list.per)}
${d.articles.length ? `<section class="sec"><h2>Artikel terkait</h2><div class="grid">${d.articles.map(x => articleCard(x)).join('')}</div></section>` : ''}
${d.list.total ? `<p><a class="btn alt" href="/peta?wilayah=${region.slug}">Lihat di peta</a></p>` : ''}</div>`;
  const pic = d.list.rows.find(r => r.cover_key); // OG image khas wilayah: sampul tempat pertama (bukan gambar default situs)
  return { title: `${region.name} — tempat dan artikel` + (d.list.page > 1 ? ` (halaman ${d.list.page})` : ''), desc: `Jelajahi tempat, sejarah, dan dokumentasi perubahan di ${region.name}.`, body, canonical: url + qs({ page: d.list.page > 1 ? d.list.page : undefined }),
    image: pic ? ogImg(c, pic.cover_key, pic.cover_alt) : undefined, imageAlt: pic ? (pic.cover_alt || pic.title) : undefined,
    crumbs: [['Wilayah', '/wilayah'], ...chain.map(r => [r.name, `/wilayah/${r.slug}`] as Crumb), [region.name]] };
}

// ---------- Peta ----------
export function mapPage(c: Ctx, d: { cats: CatRow[]; regions: RegionRow[]; f: { kategori?: string; wilayah?: string; tempat?: string }; list: PlaceCard[]; total: number }): Page {
  const o = (v: string, l: string, cur?: string) => `<option value="${esc(v)}"${cur === v ? ' selected' : ''}>${esc(l)}</option>`;
  const body = `<div class="wrap"><header class="ph-h"><h1>Peta Nusantara</h1><p class="lead2">Telusuri tempat di peta. Setiap penanda tertaut ke halaman tempat.</p></header>
<form class="flt" action="/peta" method="get"><label>Kategori<select name="kategori"><option value="">Semua kategori</option>${d.cats.map(x => o(x.slug, x.name, d.f.kategori)).join('')}</select></label>
<label>Wilayah<select name="wilayah"><option value="">Seluruh Nusantara</option>${d.regions.map(x => o(x.slug, x.name, d.f.wilayah)).join('')}</select></label><button>Terapkan</button></form>${mapGuide(true)}</div>
<div class="wrap wide">${mapBox(c, { kategori: d.f.kategori, wilayah: d.f.wilayah, focus: d.f.tempat })}</div>
<div class="wrap"><h2>Daftar tempat <small class="dim">${d.total}</small></h2>${d.list.length ? `<ul class="plist">${d.list.map(x => `<li><a href="/tempat/${x.slug}">${esc(x.title)}</a>${x.region_name ? ` <small>${esc(x.region_name)}</small>` : ''}</li>`).join('')}</ul>${d.total > d.list.length ? `<p><a href="/tempat${qs({ kategori: d.f.kategori, wilayah: d.f.wilayah })}">Lihat seluruh ${d.total} tempat →</a></p>` : ''}` : empty('Belum ada tempat yang cocok.')}</div>`;
  return { title: 'Peta Nusantara', desc: 'Peta interaktif tempat-tempat di Nusantara dengan filter kategori dan wilayah.', active: 'peta', body, map: true, canonical: '/peta' + qs({ kategori: d.f.kategori, wilayah: d.f.wilayah }), noindex: !!d.f.tempat, crumbs: [['Peta']] };
}

export const notFound = (c: Ctx): Page => ({ title: 'Halaman tidak ditemukan', noindex: true, status: 404, body: `<div class="wrap"><header class="ph-h"><h1>Halaman tidak ditemukan</h1><p class="lead2">Alamat yang Anda buka tidak ada atau belum diterbitkan.</p></header><p><a class="btn" href="/tempat">Jelajahi tempat</a></p></div>` });
export { CATEGORY_GROUPS };
