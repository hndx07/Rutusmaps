// Router publik Jendela Maps: halaman SSR (HTML crawlable), sitemap, robots, dan API peta/pencarian.
import { ARTICLE_TYPES, BRAND, CATEGORY_GROUPS, PER_PAGE_PUBLIC, SLUG_RE } from '../../shared/jm';
import { HIKE_CATEGORY } from '../../shared/hiking';
import { mediaPath } from '../../shared/media';
import { imageKeys, json, origin, type JmEnv } from './util';
import { adConfig, adsTxt, nonce as newNonce } from './ads';
import { atom, rss } from './feed';
import * as S from './store';
import * as V from './views';
import { collect } from './analytics';

const HTML = { 'Content-Type': 'text/html; charset=utf-8' };
const num = (v: string | null) => { const n = Math.floor(Number(v)); return n >= 1 ? Math.min(n, 10000) : 1; };
const slugOf = (v: string | null) => (v && v.length <= 80 && SLUG_RE.test(v) ? v : undefined);
const SORTS = ['terbaru', 'nama', 'diperbarui'];

function render(c: V.Ctx, p: V.Page, req: Request): Response {
  const status = p.status || 200;
  const headers: Record<string, string> = { ...HTML, 'Cache-Control': status === 200 ? 'public, max-age=60' : 'no-store' };
  // Halaman dengan slot iklan: CSP ketat berbasis nonce (syarat AdSense). Nonce harus unik per respons, jadi jangan disimpan cache bersama.
  // Header X-Jm-Nonce dibaca lalu dibuang oleh secure() di worker/security.ts.
  if (p.adSlots && c.ads) { c.nonce = newNonce(); headers['X-Jm-Nonce'] = c.nonce; headers['Cache-Control'] = 'private, max-age=60'; }
  // Halaman tanpa iklan: CSP tanpa style 'unsafe-inline' (lihat worker/security.ts). Header penanda dibuang oleh secure().
  else headers['X-Jm-Csp'] = 'strict';
  return new Response(req.method === 'HEAD' ? null : V.layout(c, p), { status, headers });
}
const xml = (s: string) => s.replace(/[<>&'"]/g, ch => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[ch]!));

async function sitemap(env: JmEnv, o: string): Promise<Response> {
  const d = await S.sitemapData(env.DB), day = (s?: string) => (s ? `<lastmod>${s.slice(0, 10)}</lastmod>` : '');
  const gal = new Map<string, any[]>(); for (const g of d.gallery) { const a = gal.get(g.slug) || []; if (a.length < 20) { a.push(g); gal.set(g.slug, a); } }
  const img = (k?: string, alt?: string) => (k ? `<image:image><image:loc>${xml(/^demo\/[a-z0-9-]+\.webp$/.test(k) ? `${o}/${k}` : `${o}${mediaPath(k, alt)}?w=1280`)}</image:loc>${alt ? `<image:caption>${xml(alt)}</image:caption>` : ''}</image:image>` : '');
  const u = (path: string, extra = '') => `<url><loc>${xml(o + path)}</loc>${extra}</url>`;
  const rows = [...['/', '/peta', '/tempat', '/destinasi', '/pendakian', '/sejarah', '/tempat-unik', '/artikel', '/wilayah', '/kebijakan-privasi'].map(p => u(p)),
    ...d.places.flatMap(p => [u(`/tempat/${p.slug}`, day(p.updated_at) + img(p.r2_key, p.alt_text) + (gal.get(p.slug) || []).filter(g => g.r2_key !== p.r2_key).map(g => img(g.r2_key, g.alt_text)).join('')), ...(p.has_history ? [u(`/tempat/${p.slug}/riwayat`, day(p.updated_at))] : [])]),
    ...d.articles.map(a => u(`/artikel/${a.slug}`, day(a.updated_at) + img(a.r2_key, a.alt_text))),
    ...d.regions.map(r => u(`/wilayah/${r.slug}`, day(r.updated_at)))];
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${rows.join('\n')}\n</urlset>`,
    { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=900' } });
}
// robots.txt bukan kontrol akses (PASIF-04): /admin & /portal tidak lagi disebut. Keduanya tetap terkunci di sisi server
// (Cloudflare Access + verifikasi JWT di worker/access.ts) dan mengirim X-Robots-Tag noindex, jadi tidak perlu diiklankan di sini.
const robots = (o: string) => new Response(`User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${o}/sitemap.xml\n`, { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });

// Mengembalikan null bila path bukan milik Jendela Maps (biarkan penangan lain / aset statis).
export async function jmPublic(req: Request, env: JmEnv, ctx: ExecutionContext): Promise<Response | null> {
  const url = new URL(req.url), path = url.pathname.replace(/(.)\/$/, '$1'), sp = url.searchParams;
  const parts = path.split('/').filter(Boolean), method = req.method;
  const mine = parts.length === 0 || ['peta', 'tempat', 'destinasi', 'pendakian', 'sejarah', 'tempat-unik', 'artikel', 'wilayah', 'kebijakan-privasi', 'sitemap.xml', 'robots.txt', 'feed.xml', 'atom.xml', 'rss.xml', 'ads.txt'].includes(parts[0]) || (parts[0] === 'api' && parts[1] === 'jm');
  if (!mine) return null;
  if (!env.DB) return new Response('Basis data D1 (binding DB) belum terhubung. Lihat docs/JENDELA-MAPS.md.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  const o = origin(env, req);

  if (parts[0] === 'api') {
    if (parts[2] === 'collect') return method === 'POST' ? collect(req, env, ctx) : json({ error: 'method' }, 405);
    if (method !== 'GET') return json({ error: 'method' }, 405);
    if (parts[2] === 'map') {
      const rows = await S.mapPoints(env.DB, { categories: slugOf(sp.get('kategori')) ? [sp.get('kategori')!] : undefined, region: slugOf(sp.get('wilayah')) });
      return json({ type: 'FeatureCollection', features: rows.map(r => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [r.lon, r.lat] }, properties: { slug: r.slug, title: r.title, region: r.region, cat: r.cat, cat_slug: r.cat_slug, kind: r.kind || 'place' } })) }, 200, { 'Cache-Control': 'public, max-age=60' });
    }
    if (parts[2] === 'suggest') {
      const q = (sp.get('q') || '').trim().slice(0, 60);
      return json(q.length >= 2 ? await S.suggest(env.DB, q) : [], 200, { 'Cache-Control': 'public, max-age=30' });
    }
    return json({ error: 'not_found' }, 404);
  }
  if (method !== 'GET' && method !== 'HEAD') return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
  if (path === '/robots.txt') return robots(o);
  // Alamat umpan yang sering ditebak pembaca RSS/pemindai: arahkan permanen ke /feed.xml, bukan 404.
  if (path === '/rss.xml') return new Response(null, { status: 301, headers: { Location: '/feed.xml', 'Cache-Control': 'public, max-age=86400' } });
  if (path === '/sitemap.xml') return sitemap(env, o);

  const settings = await S.siteSettings(env.DB);
  const c: V.Ctx = { env, origin: o, path, settings, ads: adConfig(settings.ads) };
  const db = env.DB;
  const nf = () => render(c, V.notFound(c), req);

  // ads.txt hanya ada bila ID AdSense sudah diisi di Admin → Pengaturan → Iklan.
  if (path === '/ads.txt') return c.ads ? new Response(req.method === 'HEAD' ? null : adsTxt(c.ads), { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } }) : new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  if (path === '/feed.xml' || path === '/atom.xml') {
    const rows = await S.feedArticles(db, 30), desc = (settings.site || {}).description || BRAND.description;
    return (path === '/feed.xml' ? rss : atom)(o, rows, desc);
  }
  if (path === '/kebijakan-privasi') return render(c, V.privacy(c), req);

  if (parts.length === 0) {
    const [featured, articles, history, cats, counts, top] = await Promise.all([
      S.listPlaces(db, { per: 12 }), S.listArticles(db, { limit: 8 }), S.recentHistory(db, 4), S.categoriesWithCount(db), S.siteCounts(db), S.topPlaces(db, 8)]);
    // Spotlight: yang paling sering dikunjungi dulu; bila data kunjungan belum cukup (situs baru), dilengkapi tempat terbaru agar slider tidak kosong.
    const spotlight = top.slice();
    for (const r of featured.rows) { if (spotlight.length >= 8) break; if (!spotlight.some(x => x.id === r.id)) spotlight.push(r); }
    return render(c, V.home(c, { featured: featured.rows, spotlight, articles: articles.rows, history, cats, counts, mappable: counts.places > 0 }), req);
  }

  if (parts[0] === 'peta' && parts.length === 1) {
    const f = { kategori: slugOf(sp.get('kategori')), wilayah: slugOf(sp.get('wilayah')), tempat: slugOf(sp.get('tempat')) };
    const [cats, regions, list] = await Promise.all([S.categoriesWithCount(db), S.allRegions(db), S.listPlaces(db, { per: 60, sort: 'nama', categories: f.kategori ? [f.kategori] : undefined, region: f.wilayah })]);
    return render(c, V.mapPage(c, { cats, regions, f, list: list.rows, total: list.total }), req);
  }

  const dirCfg: Record<string, { title: string; intro: string; active: string; slugs?: string[]; mapCat?: string }> = {
    tempat: { title: 'Tempat', intro: 'Direktori tempat di Nusantara: cari, saring menurut kategori dan wilayah, lalu telusuri ceritanya.', active: 'tempat' },
    destinasi: { ...CATEGORY_GROUPS.destinasi, active: 'destinasi' }, pendakian: { ...CATEGORY_GROUPS.pendakian, active: 'pendakian', mapCat: HIKE_CATEGORY }, sejarah: { ...CATEGORY_GROUPS.sejarah, active: 'sejarah' }, 'tempat-unik': { ...CATEGORY_GROUPS['tempat-unik'], active: 'unik' },
  };
  if (dirCfg[parts[0]] && parts.length === 1) {
    const cfg = dirCfg[parts[0]], q = (sp.get('q') || '').trim().slice(0, 80);
    const f = { q: q || undefined, kategori: slugOf(sp.get('kategori')), wilayah: slugOf(sp.get('wilayah')), sort: SORTS.includes(sp.get('sort') || '') ? sp.get('sort')! : undefined };
    const [cats, regions] = await Promise.all([S.categoriesWithCount(db), S.allRegions(db)]);
    const groupCats = cfg.slugs ? cats.filter(x => cfg.slugs!.includes(x.slug)) : undefined;
    if (cfg.slugs && f.kategori && !cfg.slugs.includes(f.kategori)) f.kategori = undefined;
    const list = await S.listPlaces(db, { q: f.q, categories: f.kategori ? [f.kategori] : cfg.slugs, region: f.wilayah, sort: f.sort, page: num(sp.get('page')) });
    return render(c, V.directory(c, { title: cfg.title, intro: cfg.intro, base: '/' + parts[0], active: cfg.active, list, cats, regions, f, groupCats, mapCat: cfg.mapCat }), req);
  }

  if (parts[0] === 'tempat' && parts.length >= 2 && parts.length <= 3) {
    const slug = slugOf(parts[1]); if (!slug || (parts[2] && parts[2] !== 'riwayat')) return nf();
    const p = await S.getPlace(db, slug); if (!p) return nf();
    if (parts[2] === 'riwayat') return render(c, V.timeline(c, { p, history: await S.placeHistory(db, p.id) }), req);
    const [chain, gallery, sources, history, related, arts] = await Promise.all([S.regionChainOfPlace(db, p.region_id), S.placeGallery(db, p.id), S.placeSources(db, p.id), S.placeHistory(db, p.id), S.relatedPlaces(db, p as any), S.listArticles(db, { placeId: p.id, limit: 3 })]);
    return render(c, V.placeDetail(c, { p, chain, gallery, sources, history, related, articles: arts.rows }), req);
  }

  if (parts[0] === 'artikel') {
    if (parts.length === 1) {
      const t = sp.get('jenis') || ''; const type = (ARTICLE_TYPES as readonly string[]).includes(t) ? t : undefined;
      return render(c, V.articlesIndex(c, { list: await S.listArticles(db, { type, page: num(sp.get('page')) }), type }), req);
    }
    const slug = parts.length === 2 ? slugOf(parts[1]) : undefined; if (!slug) return nf();
    const a = await S.getArticle(db, slug); if (!a) return nf();
    const [places, related, nav, media] = await Promise.all([S.articlePlaces(db, a.id), S.relatedArticles(db, a), S.adjacentArticles(db, a), S.mediaInfo(db, imageKeys(a.body))]);
    return render(c, V.articleDetail(c, { a, places, related, prev: nav.prev, next: nav.next, media }), req);
  }

  if (parts[0] === 'wilayah') {
    if (parts.length === 1) return render(c, V.regionsIndex(c, { regions: await S.allRegions(db, true) }), req);
    const slug = parts.length === 2 ? slugOf(parts[1]) : undefined; if (!slug) return nf();
    const r = await S.getRegion(db, slug); if (!r) return nf();
    const [list, arts] = await Promise.all([S.listPlaces(db, { region: slug, page: num(sp.get('page')), per: PER_PAGE_PUBLIC }), S.listArticles(db, { regionSlug: slug, limit: 3 })]);
    return render(c, V.regionPage(c, { r, list, articles: arts.rows }), req);
  }
  return nf();
}

// Halaman 404 seragam untuk alamat yang tidak cocok dengan aset statis mana pun (dipanggil worker/index.ts).
// Dirender lewat Worker sehingga respons 404 mendapat header keamanan yang sama persis dengan halaman normal (PASIF-02).
export async function jmNotFound(req: Request, env: JmEnv): Promise<Response> {
  if (!env.DB) return new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
  const url = new URL(req.url), settings = await S.siteSettings(env.DB).catch(() => ({} as Record<string, Record<string, string>>));
  const c: V.Ctx = { env, origin: origin(env, req), path: url.pathname, settings, ads: null };
  return render(c, V.notFound(c), req);
}
