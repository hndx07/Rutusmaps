// Akses data publik Jendela Maps (D1). Hanya konten berstatus "published" yang pernah keluar dari modul ini.
import { PER_PAGE_PUBLIC } from '../../shared/jm';
import { likeEsc } from './util';

export type PlaceCard = {
  id: string; title: string; slug: string; summary: string | null; latitude: number | null; longitude: number | null;
  region_name: string | null; region_slug: string | null; cover_key: string | null; cover_alt: string | null; cover_w: number | null; cover_h: number | null;
  history_count: number; updated_at: string; cats: { name: string; slug: string }[];
};
export type ListOpts = { q?: string; categories?: string[]; region?: string; sort?: string; page?: number; per?: number; featuredFirst?: boolean };
export type CatRow = { id: string; name: string; slug: string; description: string | null; n: number };
export type RegionRow = { id: string; name: string; slug: string; type: string; parent_id: string | null; n?: number };

const ph = (n: number) => Array(n).fill('?').join(',');
const CARD_COLS = `p.id,p.title,p.slug,p.summary,p.latitude,p.longitude,p.updated_at,r.name AS region_name,r.slug AS region_slug,
  m.r2_key AS cover_key,m.alt_text AS cover_alt,m.width AS cover_w,m.height AS cover_h,
  (SELECT COUNT(*) FROM place_history h WHERE h.place_id=p.id AND h.status='published') AS history_count`;
const CARD_FROM = `FROM places p LEFT JOIN regions r ON r.id=p.region_id LEFT JOIN media m ON m.id=p.cover_media_id`;

async function attachCats(db: D1Database, rows: any[]): Promise<PlaceCard[]> {
  if (!rows.length) return [];
  const ids = rows.map(r => r.id);
  const { results } = await db.prepare(`SELECT pc.place_id,c.name,c.slug FROM place_categories pc JOIN categories c ON c.id=pc.category_id WHERE pc.place_id IN (${ph(ids.length)}) ORDER BY c.name`).bind(...ids).all<any>();
  const by = new Map<string, { name: string; slug: string }[]>();
  for (const r of results) (by.get(r.place_id) || by.set(r.place_id, []).get(r.place_id)!).push({ name: r.name, slug: r.slug });
  return rows.map(r => ({ ...r, cats: by.get(r.id) || [] }));
}

function where(o: ListOpts): { sql: string; args: unknown[]; cte: string; cteArgs: unknown[] } {
  const w = [`p.status='published'`], args: unknown[] = [];
  let cte = '', cteArgs: unknown[] = [];
  if (o.q) { const l = `%${likeEsc(o.q)}%`; w.push(`(p.title LIKE ? ESCAPE '\\' OR p.summary LIKE ? ESCAPE '\\' OR p.address LIKE ? ESCAPE '\\')`); args.push(l, l, l); }
  if (o.categories?.length) { w.push(`EXISTS (SELECT 1 FROM place_categories pc JOIN categories c ON c.id=pc.category_id WHERE pc.place_id=p.id AND c.slug IN (${ph(o.categories.length)}))`); args.push(...o.categories); }
  if (o.region) { // wilayah + seluruh turunannya (provinsi → kabupaten/kota → kecamatan)
    cte = `WITH RECURSIVE sub(id) AS (SELECT id FROM regions WHERE slug=? UNION ALL SELECT r2.id FROM regions r2 JOIN sub ON r2.parent_id=sub.id) `; cteArgs = [o.region];
    w.push(`p.region_id IN (SELECT id FROM sub)`);
  }
  return { sql: w.join(' AND '), args, cte, cteArgs };
}

export async function listPlaces(db: D1Database, o: ListOpts): Promise<{ rows: PlaceCard[]; total: number; page: number; per: number }> {
  const per = o.per || PER_PAGE_PUBLIC, page = Math.max(1, Math.min(10000, Math.floor(o.page || 1)));
  const f = where(o);
  const order = o.sort === 'nama' ? 'p.title COLLATE NOCASE ASC' : o.sort === 'diperbarui' ? 'p.updated_at DESC'
    : `${o.featuredFirst ? 'p.featured DESC,' : ''} COALESCE(p.published_at,p.created_at) DESC`;
  const total = (await db.prepare(`${f.cte}SELECT COUNT(*) AS n ${CARD_FROM} WHERE ${f.sql}`).bind(...f.cteArgs, ...f.args).first<{ n: number }>())?.n || 0;
  const { results } = await db.prepare(`${f.cte}SELECT ${CARD_COLS} ${CARD_FROM} WHERE ${f.sql} ORDER BY ${order} LIMIT ? OFFSET ?`)
    .bind(...f.cteArgs, ...f.args, per, (page - 1) * per).all<any>();
  return { rows: await attachCats(db, results), total, page, per };
}

// Tempat paling sering dikunjungi (90 hari terakhir) dari analytics_daily; hanya halaman /tempat/{slug} (bukan /riwayat) dan hanya yang berstatus terbit.
export async function topPlaces(db: D1Database, n = 8): Promise<PlaceCard[]> {
  const { results } = await db.prepare(`SELECT ${CARD_COLS} ${CARD_FROM}
    JOIN (SELECT SUBSTR(page_path,9) AS slug,SUM(page_views) AS views FROM analytics_daily
      WHERE page_path LIKE '/tempat/%' AND page_path NOT LIKE '/tempat/%/%' AND date>=date('now','-90 day') GROUP BY page_path) v ON v.slug=p.slug
    WHERE p.status='published' ORDER BY v.views DESC,p.title LIMIT ?`).bind(n).all<any>();
  return attachCats(db, results);
}

export async function categoriesWithCount(db: D1Database): Promise<CatRow[]> {
  const { results } = await db.prepare(`SELECT c.id,c.name,c.slug,c.description,
    (SELECT COUNT(*) FROM place_categories pc JOIN places p ON p.id=pc.place_id WHERE pc.category_id=c.id AND p.status='published') AS n
    FROM categories c ORDER BY c.name`).all<CatRow>();
  return results;
}
export async function allRegions(db: D1Database, withCount = false): Promise<RegionRow[]> {
  const { results } = await db.prepare(withCount
    ? `SELECT r.id,r.name,r.slug,r.type,r.parent_id,
        (WITH RECURSIVE sub(id) AS (SELECT r.id UNION ALL SELECT r2.id FROM regions r2 JOIN sub ON r2.parent_id=sub.id)
         SELECT COUNT(*) FROM places p WHERE p.status='published' AND p.region_id IN (SELECT id FROM sub)) AS n
       FROM regions r ORDER BY r.name`
    : `SELECT id,name,slug,type,parent_id FROM regions ORDER BY name`).all<RegionRow>();
  return results;
}
export async function getRegion(db: D1Database, slug: string): Promise<{ region: RegionRow; chain: RegionRow[]; children: RegionRow[] } | null> {
  const region = await db.prepare(`SELECT id,name,slug,type,parent_id FROM regions WHERE slug=?`).bind(slug).first<RegionRow>();
  if (!region) return null;
  const chain: RegionRow[] = []; let cur: RegionRow | null = region;
  for (let i = 0; i < 6 && cur?.parent_id; i++) { cur = await db.prepare(`SELECT id,name,slug,type,parent_id FROM regions WHERE id=?`).bind(cur.parent_id).first<RegionRow>(); if (cur) chain.unshift(cur); }
  const { results: children } = await db.prepare(`SELECT id,name,slug,type,parent_id FROM regions WHERE parent_id=? ORDER BY name`).bind(region.id).all<RegionRow>();
  return { region, chain, children };
}
export async function regionChainOfPlace(db: D1Database, regionId: string | null): Promise<RegionRow[]> {
  const chain: RegionRow[] = []; let id = regionId;
  for (let i = 0; i < 6 && id; i++) { const r: RegionRow | null = await db.prepare(`SELECT id,name,slug,type,parent_id FROM regions WHERE id=?`).bind(id).first<RegionRow>(); if (!r) break; chain.unshift(r); id = r.parent_id; }
  return chain;
}

export type PlaceFull = Record<string, any> & { id: string; title: string; slug: string; cats: { name: string; slug: string }[] };
export async function getPlace(db: D1Database, slug: string): Promise<PlaceFull | null> {
  const p = await db.prepare(`SELECT p.*,r.name AS region_name,r.slug AS region_slug,m.r2_key AS cover_key,m.alt_text AS cover_alt,m.width AS cover_w,m.height AS cover_h,m.credit AS cover_credit,m.caption AS cover_caption
    FROM places p LEFT JOIN regions r ON r.id=p.region_id LEFT JOIN media m ON m.id=p.cover_media_id WHERE p.slug=? AND p.status='published'`).bind(slug).first<any>();
  if (!p) return null;
  return (await attachCats(db, [p]))[0] as PlaceFull;
}
export const placeGallery = async (db: D1Database, id: string) => (await db.prepare(
  `SELECT m.r2_key,m.alt_text,m.caption,m.credit,m.width,m.height FROM place_media pm JOIN media m ON m.id=pm.media_id WHERE pm.place_id=? ORDER BY pm.sort_order,m.created_at`).bind(id).all<any>()).results;
export const placeSources = async (db: D1Database, id: string) => (await db.prepare(
  `SELECT s.title,s.publisher,s.url,s.source_type,s.accessed_at FROM place_sources ps JOIN sources s ON s.id=ps.source_id WHERE ps.place_id=? ORDER BY s.title`).bind(id).all<any>()).results;

export type HistoryEntry = {
  id: string; year: number; documented_at: string | null; date_precision: string; title: string; description: string | null; change_type: string; correction_note: string | null;
  source_title: string | null; source_publisher: string | null; source_url: string | null; source_type: string | null;
  media: { r2_key: string; alt_text: string | null; caption: string | null; credit: string | null; width: number | null; height: number | null; comparison_group: string | null }[];
};
export async function placeHistory(db: D1Database, placeId: string, limit = 500): Promise<HistoryEntry[]> {
  const { results } = await db.prepare(`SELECT h.id,h.year,h.documented_at,h.date_precision,h.title,h.description,h.change_type,h.correction_note,
      s.title AS source_title,s.publisher AS source_publisher,s.url AS source_url,s.source_type
    FROM place_history h LEFT JOIN sources s ON s.id=h.source_id WHERE h.place_id=? AND h.status='published'
    ORDER BY h.year ASC, COALESCE(h.documented_at,'') ASC, h.created_at ASC LIMIT ?`).bind(placeId, limit).all<any>();
  if (!results.length) return [];
  const ids = results.map(r => r.id);
  const { results: ms } = await db.prepare(`SELECT hm.history_id,hm.comparison_group,m.r2_key,m.alt_text,m.caption,m.credit,m.width,m.height
    FROM history_media hm JOIN media m ON m.id=hm.media_id WHERE hm.history_id IN (${ph(ids.length)}) ORDER BY hm.sort_order,m.created_at`).bind(...ids).all<any>();
  const by = new Map<string, any[]>();
  for (const m of ms) (by.get(m.history_id) || by.set(m.history_id, []).get(m.history_id)!).push(m);
  return results.map(r => ({ ...r, media: by.get(r.id) || [] }));
}
export const recentHistory = async (db: D1Database, n = 4) => (await db.prepare(
  `SELECT h.id,h.year,h.title,h.change_type,h.date_precision,h.documented_at,p.title AS place_title,p.slug AS place_slug,
     (SELECT m.r2_key FROM history_media hm JOIN media m ON m.id=hm.media_id WHERE hm.history_id=h.id ORDER BY hm.sort_order LIMIT 1) AS photo,
     (SELECT m.alt_text FROM history_media hm JOIN media m ON m.id=hm.media_id WHERE hm.history_id=h.id ORDER BY hm.sort_order LIMIT 1) AS photo_alt
   FROM place_history h JOIN places p ON p.id=h.place_id WHERE h.status='published' AND p.status='published' ORDER BY h.updated_at DESC LIMIT ?`).bind(n).all<any>()).results;

export async function relatedPlaces(db: D1Database, p: { id: string; region_id: string | null }, n = 6): Promise<PlaceCard[]> {
  const { results } = await db.prepare(`SELECT ${CARD_COLS} ${CARD_FROM} WHERE p.status='published' AND p.id<>?1 AND (
      (?2 IS NOT NULL AND p.region_id=?2) OR EXISTS (SELECT 1 FROM place_categories a JOIN place_categories b ON b.category_id=a.category_id WHERE a.place_id=?1 AND b.place_id=p.id))
    ORDER BY (p.region_id=?2) DESC, p.updated_at DESC LIMIT ?3`).bind(p.id, p.region_id, n).all<any>();
  return attachCats(db, results);
}

export type ArticleCard = { id: string; title: string; slug: string; excerpt: string | null; article_type: string; published_at: string | null; author_name: string | null; cover_key: string | null; cover_alt: string | null; cover_w: number | null; cover_h: number | null };
// Artikel tayang = status terbit DAN waktu terbitnya sudah tiba (published_at di masa depan = terjadwal, belum tampil di mana pun).
const ART_LIVE = "a.status='published' AND (a.published_at IS NULL OR a.published_at<=strftime('%Y-%m-%dT%H:%M:%fZ','now'))";
const ART_COLS = `a.id,a.title,a.slug,a.excerpt,a.article_type,a.published_at,a.author_name,m.r2_key AS cover_key,m.alt_text AS cover_alt,m.width AS cover_w,m.height AS cover_h`;
const ART_FROM = `FROM articles a LEFT JOIN media m ON m.id=a.cover_media_id`;
export async function listArticles(db: D1Database, o: { type?: string; page?: number; per?: number; placeId?: string; regionSlug?: string; limit?: number }) {
  const per = o.per || PER_PAGE_PUBLIC, page = Math.max(1, Math.min(10000, Math.floor(o.page || 1)));
  const w = [`${ART_LIVE}`], args: unknown[] = [];
  let cte = '', cteArgs: unknown[] = [];
  if (o.type) { w.push('a.article_type=?'); args.push(o.type); }
  if (o.placeId) { w.push('EXISTS (SELECT 1 FROM article_places ap WHERE ap.article_id=a.id AND ap.place_id=?)'); args.push(o.placeId); }
  if (o.regionSlug) {
    cte = `WITH RECURSIVE sub(id) AS (SELECT id FROM regions WHERE slug=? UNION ALL SELECT r2.id FROM regions r2 JOIN sub ON r2.parent_id=sub.id) `; cteArgs = [o.regionSlug];
    w.push(`EXISTS (SELECT 1 FROM article_places ap JOIN places p ON p.id=ap.place_id WHERE ap.article_id=a.id AND p.status='published' AND p.region_id IN (SELECT id FROM sub))`);
  }
  const total = (await db.prepare(`${cte}SELECT COUNT(*) AS n FROM articles a WHERE ${w.join(' AND ')}`).bind(...cteArgs, ...args).first<{ n: number }>())?.n || 0;
  const { results } = await db.prepare(`${cte}SELECT ${ART_COLS} ${ART_FROM} WHERE ${w.join(' AND ')} ORDER BY a.published_at DESC, a.created_at DESC LIMIT ? OFFSET ?`)
    .bind(...cteArgs, ...args, o.limit || per, o.limit ? 0 : (page - 1) * per).all<ArticleCard>();
  return { rows: results, total, page, per };
}
export const getArticle = (db: D1Database, slug: string) => db.prepare(`SELECT ${ART_COLS},a.body,a.seo_title,a.seo_description,a.updated_at,m.credit AS cover_credit ${ART_FROM} WHERE a.slug=? AND ${ART_LIVE}`).bind(slug).first<any>();
export const articlePlaces = async (db: D1Database, articleId: string): Promise<PlaceCard[]> => attachCats(db, (await db.prepare(
  `SELECT ${CARD_COLS} ${CARD_FROM} JOIN article_places ap ON ap.place_id=p.id WHERE ap.article_id=? AND p.status='published' ORDER BY p.title`).bind(articleId).all<any>()).results);

// Artikel terkait: tempat yang sama (bobot 3) + jenis yang sama (bobot 1), lalu yang terbaru. Selalu diisi agar ada tautan internal.
export async function relatedArticles(db: D1Database, a: { id: string; article_type: string }, n = 3): Promise<ArticleCard[]> {
  const { results } = await db.prepare(`SELECT ${ART_COLS},
      ((SELECT COUNT(*) FROM article_places x JOIN article_places y ON y.place_id=x.place_id WHERE x.article_id=?1 AND y.article_id=a.id)*3 + (a.article_type=?2)) AS score
    ${ART_FROM} WHERE ${ART_LIVE} AND a.id<>?1 ORDER BY score DESC, a.published_at DESC LIMIT ?3`).bind(a.id, a.article_type, n).all<ArticleCard>();
  return results;
}
// Artikel sebelum (lebih lama) dan sesudah (lebih baru) menurut urutan terbit.
export async function adjacentArticles(db: D1Database, a: { id: string; published_at: string | null }): Promise<{ prev: ArticleCard | null; next: ArticleCard | null }> {
  if (!a.published_at) return { prev: null, next: null };
  const q = (cmp: '<' | '>', dir: 'DESC' | 'ASC') => db.prepare(`SELECT ${ART_COLS} ${ART_FROM} WHERE ${ART_LIVE} AND (a.published_at ${cmp} ?1 OR (a.published_at=?1 AND a.id ${cmp} ?2)) ORDER BY a.published_at ${dir}, a.id ${dir} LIMIT 1`).bind(a.published_at, a.id).first<ArticleCard>();
  const [prev, next] = await Promise.all([q('<', 'DESC'), q('>', 'ASC')]);
  return { prev: prev || null, next: next || null };
}
// Ukuran, teks alternatif, keterangan, dan kredit gambar yang disisipkan di isi artikel (kunci uploads/… atau demo/…).
export type MediaInfo = { width: number | null; height: number | null; alt_text: string | null; caption: string | null; credit: string | null };
export async function mediaInfo(db: D1Database, keys: string[]): Promise<Map<string, MediaInfo>> {
  const out = new Map<string, MediaInfo>(); const ks = keys.slice(0, 60);
  if (!ks.length) return out;
  const { results } = await db.prepare(`SELECT r2_key,width,height,alt_text,caption,credit FROM media WHERE r2_key IN (${ph(ks.length)})`).bind(...ks).all<any>();
  for (const r of results) out.set(r.r2_key, r);
  return out;
}
// Umpan RSS/Atom: artikel terbit terbaru lengkap dengan isi.
export const feedArticles = async (db: D1Database, n = 30) => (await db.prepare(
  `SELECT ${ART_COLS},a.body,a.updated_at ${ART_FROM} WHERE ${ART_LIVE} ORDER BY a.published_at DESC, a.created_at DESC LIMIT ?`).bind(n).all<any>()).results;

export async function siteCounts(db: D1Database): Promise<{ places: number; history: number; regions: number }> {
  const r = await db.prepare(`SELECT
    (SELECT COUNT(*) FROM places WHERE status='published') AS places,
    (SELECT COUNT(*) FROM place_history h JOIN places p ON p.id=h.place_id WHERE h.status='published' AND p.status='published') AS history,
    (SELECT COUNT(DISTINCT region_id) FROM places WHERE status='published' AND region_id IS NOT NULL) AS regions`).first<any>();
  return { places: r?.places || 0, history: r?.history || 0, regions: r?.regions || 0 };
}

export async function mapPoints(db: D1Database, o: { categories?: string[]; region?: string }) {
  const f = where({ categories: o.categories, region: o.region });
  const { results } = await db.prepare(`${f.cte}SELECT p.slug,p.title,p.latitude AS lat,p.longitude AS lon,r.name AS region,
      (SELECT c.name FROM place_categories pc JOIN categories c ON c.id=pc.category_id WHERE pc.place_id=p.id ORDER BY c.name LIMIT 1) AS cat,
      (SELECT c.slug FROM place_categories pc JOIN categories c ON c.id=pc.category_id WHERE pc.place_id=p.id ORDER BY c.name LIMIT 1) AS cat_slug
    ${CARD_FROM} WHERE ${f.sql} AND p.latitude IS NOT NULL AND p.longitude IS NOT NULL LIMIT 5000`).bind(...f.cteArgs, ...f.args).all<any>();
  const articleRows = (o.categories?.length || o.region) ? [] : (await db.prepare(`SELECT a.slug,a.title,a.latitude AS lat,a.longitude AS lon,
      'Artikel' AS region, 'Artikel' AS cat, 'artikel' AS cat_slug, 'article' AS kind
    FROM articles a WHERE a.status='published' AND a.latitude IS NOT NULL AND a.longitude IS NOT NULL LIMIT 2000`).all<any>()).results;
  return [...results.map((r: any) => ({ ...r, kind: 'place' })), ...articleRows];
}
export const suggest = async (db: D1Database, q: string) => (await db.prepare(
  `SELECT title,slug FROM places WHERE status='published' AND title LIKE ? ESCAPE '\\' ORDER BY title COLLATE NOCASE LIMIT 8`).bind(`%${likeEsc(q)}%`).all<{ title: string; slug: string }>()).results;

// Teks pengaturan yang masih berlabel demo/dummy/simulasi tidak pernah ditampilkan ke publik (kembali ke teks bawaan situs).
const DEMO_TEXT = /\b(demo|dummy|simulasi|pratinjau)\b|\bcontoh\b|data uji/i;
const stripDemo = (o: unknown): Record<string, string> => {
  const out: Record<string, string> = {};
  if (o && typeof o === 'object') for (const [k, v] of Object.entries(o as Record<string, unknown>)) if (typeof v === 'string' && v && !DEMO_TEXT.test(v)) out[k] = v;
  return out;
};
export async function siteSettings(db: D1Database): Promise<Record<string, Record<string, string>>> {
  try {
    const { results } = await db.prepare(`SELECT key,value FROM site_settings`).all<{ key: string; value: string }>();
    return Object.fromEntries(results.map(r => { try { return [r.key, stripDemo(JSON.parse(r.value))]; } catch { return [r.key, {}]; } }));
  } catch { return {}; }
}

// Data untuk sitemap: hanya URL publik yang valid.
export async function sitemapData(db: D1Database) {
  const [places, articles, regions, gallery] = await Promise.all([
    db.prepare(`SELECT p.slug,p.updated_at,m.r2_key,m.alt_text,
        EXISTS (SELECT 1 FROM place_history h WHERE h.place_id=p.id AND h.status='published') AS has_history
      FROM places p LEFT JOIN media m ON m.id=p.cover_media_id WHERE p.status='published' ORDER BY p.updated_at DESC LIMIT 45000`).all<any>(),
    db.prepare(`SELECT a.slug,a.updated_at,m.r2_key,m.alt_text FROM articles a LEFT JOIN media m ON m.id=a.cover_media_id WHERE ${ART_LIVE} ORDER BY a.updated_at DESC LIMIT 5000`).all<any>(),
    db.prepare(`SELECT r.slug,
        (WITH RECURSIVE sub(id) AS (SELECT r.id UNION ALL SELECT r2.id FROM regions r2 JOIN sub ON r2.parent_id=sub.id)
         SELECT MAX(p.updated_at) FROM places p WHERE p.status='published' AND p.region_id IN (SELECT id FROM sub)) AS updated_at
      FROM regions r`).all<any>(),
    db.prepare(`SELECT p.slug,m.r2_key,m.alt_text FROM place_media pm JOIN media m ON m.id=pm.media_id JOIN places p ON p.id=pm.place_id WHERE p.status='published' ORDER BY p.slug,pm.sort_order LIMIT 20000`).all<any>(),
  ]);
  return { places: places.results, articles: articles.results, regions: regions.results.filter(r => r.updated_at), gallery: gallery.results };
}
