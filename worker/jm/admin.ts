// API CMS internal Jendela Maps (D1 + R2). Dipanggil dari adminHandle() di worker/index.ts SETELAH origin-check, rate limit,
// autentikasi, MFA, dan pemeriksaan hak akses per kelompok (jm / jm_site / jm_stats / jm_audit) — RBAC tetap ditegakkan di server.
// Alur Draft → Review → Published: editor boleh draft/review; hanya admin yang menerbitkan atau mengarsipkan.
import { ADMIN_ONLY_STATUSES, ARTICLE_TYPES, CHANGE_TYPES, DATE_PRECISIONS, REGION_TYPES, SLUG_RE, SOURCE_TYPES, STATUSES, slugify, validDocDate } from '../../shared/jm';
import { HIKE_FIELDS, HIKE_KEYS, parsePoints, parseRoutes } from '../../shared/hiking';
import { clip, imageSize, json, nowIso, uuid, type JmEnv } from './util';
import { stats } from './analytics';
import { ADS_KEYS, CLIENT_RE, SLOT_RE } from './ads';
import { SOCIALS, normSocial } from '../../shared/social';
import { findDup, mediaPage, mediaStats, normalize, optimizeBatch, purgeUnused, r2Put, sha256Hex, useLabel, usageOf } from './mediaTools';

export type JmMe = { id: string; email: string; role: string };
type Kind = 'text' | 'long' | 'num' | 'int' | 'bool' | 'date' | 'datetime' | 'enum' | 'ref' | 'url';
type Col = { n: string; k: Kind; max?: number; lo?: number; hi?: number; req?: boolean; en?: readonly string[] };
type Ent = {
  table: string; cols: Col[]; sel: string; from: string; order: string; where: string; titleCol: string; slugFrom?: string; authored?: boolean; published?: boolean; q: string[];
  rel?: 'places' | 'history' | 'articles';
};
const T = (n: string, max = 200, req = false): Col => ({ n, k: 'text', max, req });
const ST: Col = { n: 'status', k: 'enum', en: STATUSES };
const ENT: Record<string, Ent> = {
  places: { table: 'places', titleCol: 'title', slugFrom: 'title', authored: true, published: true, rel: 'places', q: ['p.title', 'p.slug'],
    sel: 'p.*,m.r2_key AS cover_key,m.alt_text AS cover_alt', from: 'places p LEFT JOIN media m ON m.id=p.cover_media_id', order: 'p.updated_at DESC', where: 'p',
    cols: [T('title', 160, true), T('slug', 80), T('summary', 400), { n: 'description', k: 'long', max: 40000 }, T('address', 300), { n: 'region_id', k: 'ref' },
      { n: 'latitude', k: 'num', lo: -90, hi: 90 }, { n: 'longitude', k: 'num', lo: -180, hi: 180 }, ST, { n: 'featured', k: 'bool' }, T('seo_title', 120), T('seo_description', 300), { n: 'verified_at', k: 'date' },
      T('visit_hours', 300), T('visit_ticket', 300), T('visit_access', 500), T('visit_facilities', 500), T('visit_contact', 300), { n: 'visit_updated_at', k: 'date' },
      { n: 'hike_elevation', k: 'int', lo: 1, hi: 9000 }, ...HIKE_FIELDS.slice(1).map(([n,, max]): Col => ({ n, k: 'long', max })), { n: 'hike_updated_at', k: 'date' }] },
  place_history: { table: 'place_history', titleCol: 'title', authored: true, published: false, rel: 'history', q: ['h.title'],
    sel: 'h.*,p.title AS place_title', from: 'place_history h JOIN places p ON p.id=h.place_id', order: 'h.year DESC,h.created_at DESC', where: 'h',
    cols: [{ n: 'place_id', k: 'ref', req: true }, { n: 'year', k: 'int', lo: 1000, hi: 2200 }, T('documented_at', 10), { n: 'date_precision', k: 'enum', en: DATE_PRECISIONS }, T('title', 200, true), { n: 'description', k: 'long', max: 20000 },
      { n: 'change_type', k: 'enum', en: CHANGE_TYPES }, { n: 'source_id', k: 'ref' }, ST, T('correction_note', 500)] },
  categories: { table: 'categories', titleCol: 'name', slugFrom: 'name', q: ['c.name'], sel: 'c.*', from: 'categories c', order: 'c.name', where: 'c',
    cols: [T('name', 80, true), T('slug', 80), T('description', 300), { n: 'parent_id', k: 'ref' }] },
  regions: { table: 'regions', titleCol: 'name', slugFrom: 'name', q: ['r.name'], sel: 'r.*', from: 'regions r', order: 'r.name', where: 'r',
    cols: [T('name', 100, true), T('slug', 80), { n: 'type', k: 'enum', en: REGION_TYPES, req: true }, { n: 'parent_id', k: 'ref' }] },
  sources: { table: 'sources', titleCol: 'title', q: ['s.title', 's.publisher'], sel: 's.*', from: 'sources s', order: 's.title COLLATE NOCASE', where: 's',
    cols: [T('title', 250, true), T('publisher', 150), { n: 'url', k: 'url', max: 500 }, { n: 'source_type', k: 'enum', en: SOURCE_TYPES }, { n: 'accessed_at', k: 'date' }, { n: 'notes', k: 'long', max: 1000 }] },
  articles: { table: 'articles', titleCol: 'title', slugFrom: 'title', authored: true, published: true, rel: 'articles', q: ['a.title', 'a.slug'],
    sel: 'a.*,m.r2_key AS cover_key,m.alt_text AS cover_alt', from: 'articles a LEFT JOIN media m ON m.id=a.cover_media_id', order: 'a.updated_at DESC', where: 'a',
    cols: [T('title', 200, true), T('slug', 80), T('excerpt', 300), { n: 'body', k: 'long', max: 100000 }, { n: 'article_type', k: 'enum', en: ARTICLE_TYPES }, { n: 'latitude', k: 'num', lo: -90, hi: 90 }, { n: 'longitude', k: 'num', lo: -180, hi: 180 }, ST, T('author_name', 100), { n: 'published_at', k: 'datetime' }, T('seo_title', 120), T('seo_description', 300)] },
};
export const JM_ENTITIES = new Set([...Object.keys(ENT), 'media', 'site', 'analytics', 'audit', 'overview']);

const PER = 20, MAX_UPLOAD = 5_000_000, MAX_UPLOADS_PER_DAY = 300;
const bad = (error: string, detail: string, s = 400) => json({ error, detail }, s);
const today = () => nowIso().slice(0, 10);
const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v + 'T00:00:00Z'));

async function log(db: D1Database, me: JmMe, action: string, entity: string, id?: string | null, meta?: unknown, result = 'success') {
  try { await db.prepare('INSERT INTO activity_logs(actor_id,actor_email,action,entity_type,entity_id,result,metadata) VALUES(?,?,?,?,?,?,?)')
    .bind(me.id, me.email || null, action, entity, id ?? null, result, meta ? JSON.stringify(meta).slice(0, 2000) : null).run(); } catch (e) { console.error('jm audit', e); }
}

// ---------- validasi ----------
function readBody(raw: string): Record<string, unknown> | null { try { const b = JSON.parse(raw); return b && typeof b === 'object' && !Array.isArray(b) ? b : null; } catch { return null; } }
function clean(ent: Ent, b: Record<string, unknown>, partial: boolean): { v: Record<string, unknown>; err?: Response } {
  const v: Record<string, unknown> = {};
  for (const c of ent.cols) {
    if (!(c.n in b)) { if (!partial && c.req) return { v, err: bad('required', `Kolom "${c.n}" wajib diisi.`) }; continue; }
    const raw = b[c.n];
    switch (c.k) {
      case 'text': case 'long': { const s = clip(raw, c.max || 500); if (!s && c.req) return { v, err: bad('required', `Kolom "${c.n}" wajib diisi.`) }; v[c.n] = s || null; break; }
      case 'url': { const s = clip(raw, c.max || 500); if (s && !/^https?:\/\/[^\s]+$/i.test(s)) return { v, err: bad('url_invalid', 'URL harus diawali http:// atau https://.') }; v[c.n] = s || null; break; }
      case 'ref': { const s = clip(raw, 64); if (!s && c.req) return { v, err: bad('required', `Kolom "${c.n}" wajib diisi.`) }; v[c.n] = s || null; break; }
      case 'bool': v[c.n] = raw === true || raw === 1 || raw === '1' ? 1 : 0; break;
      case 'date': { const s = clip(raw, 10); if (s && !isDate(s)) return { v, err: bad('date_invalid', `Tanggal "${c.n}" harus berformat YYYY-MM-DD.`) }; v[c.n] = s || null; break; }
      case 'datetime': { // jadwal terbit: ISO UTC; tanggal saja (YYYY-MM-DD) dianggap 00:00 UTC; waktu mendatang = terjadwal
        const s = clip(raw, 40); if (!s) { v[c.n] = null; break; }
        const t = isDate(s) ? Date.parse(s + 'T00:00:00Z') : Date.parse(s);
        if (Number.isNaN(t) || t < Date.UTC(1990, 0, 1) || t > Date.UTC(2200, 0, 1)) return { v, err: bad('datetime_invalid', `Tanggal & jam \"${c.n}\" tidak valid.`) };
        v[c.n] = new Date(t).toISOString(); break;
      }
      case 'num': case 'int': {
        if (raw === '' || raw === null || raw === undefined) { v[c.n] = null; break; }
        const x = Number(raw); if (!Number.isFinite(x) || (c.k === 'int' && !Number.isInteger(x)) || (c.lo !== undefined && x < c.lo) || (c.hi !== undefined && x > c.hi)) return { v, err: bad('number_invalid', `Nilai "${c.n}" tidak valid.`) };
        v[c.n] = x; break;
      }
      case 'enum': { const s = clip(raw, 40); if (!c.en!.includes(s as never)) return { v, err: bad('enum_invalid', `Nilai "${c.n}" tidak dikenal.`) }; v[c.n] = s; break; }
    }
  }
  if (typeof v.slug === 'string' && v.slug && !SLUG_RE.test(v.slug)) return { v, err: bad('slug_invalid', 'Slug hanya huruf kecil, angka, dan tanda minus.') };
  return { v };
}
async function uniqueSlug(db: D1Database, table: string, base: string, except?: string): Promise<string> {
  const b = slugify(base) || 'tanpa-judul';
  for (let i = 0; i < 50; i++) {
    const s = i ? `${b.slice(0, 70)}-${i + 1}` : b;
    const hit = await db.prepare(`SELECT id FROM ${table} WHERE slug=?${except ? ' AND id<>?' : ''}`).bind(...(except ? [s, except] : [s])).first();
    if (!hit) return s;
  }
  return `${b.slice(0, 60)}-${uuid().slice(0, 6)}`;
}
// Syarat terbit: konten publik harus lengkap & dapat ditelusuri (tidak ada data rekaan).
function publishGap(name: string, m: Record<string, any>): string | null {
  if (name === 'places') { if (!m.title || !m.slug) return 'Judul dan slug wajib.'; if (!m.summary) return 'Isi ringkasan sebelum menerbitkan tempat.'; }
  if (name === 'place_history' && !m.source_id) return 'Catatan dokumentasi harus punya sumber (referensi) sebelum diterbitkan.';
  if (name === 'articles' && !m.body) return 'Isi artikel sebelum menerbitkan.';
  return null;
}

// ---------- baca (daftar & satu data) ----------
async function enrich(db: D1Database, name: string, rows: any[]): Promise<any[]> {
  const ent = ENT[name]; if (!rows.length || !ent.rel) return rows;
  const ids = rows.map(r => r.id), q = ids.map(() => '?').join(',');
  const group = async (sql: string) => { const m = new Map<string, any[]>(); for (const r of (await db.prepare(sql).bind(...ids).all<any>()).results) (m.get(r.k) || m.set(r.k, []).get(r.k)!).push(r); return m; };
  if (ent.rel === 'places') {
    const [cats, srcs, gal] = await Promise.all([
      group(`SELECT place_id AS k,category_id AS v FROM place_categories WHERE place_id IN (${q})`), group(`SELECT place_id AS k,source_id AS v FROM place_sources WHERE place_id IN (${q})`),
      group(`SELECT pm.place_id AS k,m.r2_key AS object_key,m.alt_text,m.caption,m.credit,NULL AS comparison_group FROM place_media pm JOIN media m ON m.id=pm.media_id WHERE pm.place_id IN (${q}) ORDER BY pm.sort_order`)]);
    return rows.map(r => ({ ...r, category_ids: (cats.get(r.id) || []).map(x => x.v), source_ids: (srcs.get(r.id) || []).map(x => x.v), gallery: gal.get(r.id) || [] }));
  }
  if (ent.rel === 'history') {
    const gal = await group(`SELECT hm.history_id AS k,m.r2_key AS object_key,m.alt_text,m.caption,m.credit,hm.comparison_group FROM history_media hm JOIN media m ON m.id=hm.media_id WHERE hm.history_id IN (${q}) ORDER BY hm.sort_order`);
    return rows.map(r => ({ ...r, gallery: gal.get(r.id) || [] }));
  }
  const pl = await group(`SELECT article_id AS k,place_id AS v FROM article_places WHERE article_id IN (${q})`);
  return rows.map(r => ({ ...r, place_ids: (pl.get(r.id) || []).map(x => x.v) }));
}
async function readOne(db: D1Database, name: string, id: string): Promise<any | null> {
  const ent = ENT[name], r = await db.prepare(`SELECT ${ent.sel} FROM ${ent.from} WHERE ${ent.where}.id=?`).bind(id).first<any>();
  return r ? (await enrich(db, name, [r]))[0] : null;
}
async function list(db: D1Database, name: string, url: URL): Promise<Response> {
  const ent = ENT[name], w: string[] = [], a: unknown[] = [];
  const q = clip(url.searchParams.get('q'), 60), st = url.searchParams.get('status') || '';
  if (q) { w.push(`(${ent.q.map(c => `${c} LIKE ? ESCAPE '\\'`).join(' OR ')})`); a.push(...ent.q.map(() => `%${q.replace(/[\\%_]/g, m => '\\' + m)}%`)); }
  if (st && (STATUSES as readonly string[]).includes(st) && ent.cols.some(c => c.n === 'status')) { w.push(`${ent.where}.status=?`); a.push(st); }
  const pid = clip(url.searchParams.get('place_id'), 64); if (pid && name === 'place_history') { w.push('h.place_id=?'); a.push(pid); }
  const wh = w.length ? ' WHERE ' + w.join(' AND ') : '';
  const n = Math.floor(Number(url.searchParams.get('page'))), page = n >= 1 ? Math.min(n, 100000) : 0;
  if (!page) { // tanpa ?page: daftar ringkas untuk dropdown relasi
    const { results } = await db.prepare(`SELECT ${ent.sel} FROM ${ent.from}${wh} ORDER BY ${ent.order} LIMIT 500`).bind(...a).all<any>();
    return json(results);
  }
  const total = (await db.prepare(`SELECT COUNT(*) AS n FROM ${ent.from}${wh}`).bind(...a).first<{ n: number }>())?.n || 0;
  const { results } = await db.prepare(`SELECT ${ent.sel} FROM ${ent.from}${wh} ORDER BY ${ent.order} LIMIT ? OFFSET ?`).bind(...a, PER, (page - 1) * PER).all<any>();
  return json({ rows: await enrich(db, name, results), total, page, per: PER });
}

// ---------- media ----------
async function mediaByKey(db: D1Database, key: string): Promise<string | null> {
  if (!/^uploads\/[0-9a-f-]{36}\.(png|jpg|webp|gif)$/.test(key)) return null;
  return (await db.prepare('SELECT id FROM media WHERE r2_key=?').bind(key).first<{ id: string }>())?.id ?? null;
}
type GalleryItem = { object_key: string; alt_text?: string; caption?: string; credit?: string; comparison_group?: string };
function readGallery(v: unknown): GalleryItem[] | null {
  if (v === undefined) return null;
  if (!Array.isArray(v)) return [];
  return v.slice(0, 40).map((x: any) => ({ object_key: clip(x?.object_key, 80), alt_text: clip(x?.alt_text, 300), caption: clip(x?.caption, 300), credit: clip(x?.credit, 150), comparison_group: clip(x?.comparison_group, 60) })).filter(x => x.object_key);
}
// Menyusun pernyataan batch untuk metadata media (alt/keterangan/kredit) + relasi galeri.
async function galleryStmts(db: D1Database, items: GalleryItem[], link: (mediaId: string, i: number, it: GalleryItem) => D1PreparedStatement): Promise<{ stmts: D1PreparedStatement[]; err?: Response }> {
  const stmts: D1PreparedStatement[] = [], seen = new Set<string>();
  for (const [i, it] of items.entries()) {
    const id = await mediaByKey(db, it.object_key);
    if (!id) return { stmts, err: bad('media_unknown', `Gambar "${it.object_key}" belum diunggah lewat menu Media.`) };
    if (seen.has(id)) continue; seen.add(id);
    stmts.push(db.prepare('UPDATE media SET alt_text=COALESCE(NULLIF(?,\'\'),alt_text),caption=COALESCE(NULLIF(?,\'\'),caption),credit=COALESCE(NULLIF(?,\'\'),credit) WHERE id=?').bind(it.alt_text || '', it.caption || '', it.credit || '', id));
    stmts.push(link(id, i, it));
  }
  return { stmts };
}
async function mediaApi(req: Request, env: JmEnv, me: JmMe, id: string | undefined, url: URL): Promise<Response> {
  const db = env.DB, admin = me.role === 'admin';
  if (req.method === 'GET') {
    if (id === 'stats') return json(await mediaStats(env));
    const n = Math.floor(Number(url.searchParams.get('page'))), page = n >= 1 ? Math.min(n, 100000) : 1;
    return json(await mediaPage(db, url.searchParams.get('filter') || 'all', page, PER));
  }
  // Pemeliharaan massal: hanya admin. Server menghitung sendiri pemakaian gambar; daftar dari klien tidak dipercaya.
  if (req.method === 'POST' && (id === 'purge' || id === 'optimize')) {
    if (!admin) return bad('forbidden', 'Hanya admin yang dapat menjalankan pemeliharaan media.', 403);
    if (id === 'optimize') { const r = await optimizeBatch(env); if (r.processed || r.failed) await log(db, me, 'optimize', 'media', null, r); return json(r); }
    const raw = readBody(await req.text())?.ids, ids = Array.isArray(raw) ? raw.map((x: unknown) => clip(x, 64)).filter(Boolean).slice(0, 200) : undefined;
    const r = await purgeUnused(env, ids); if (r.deleted) await log(db, me, 'purge', 'media', null, { deleted: r.deleted, freed: r.freed });
    return json(r);
  }
  if (req.method === 'POST') {
    const dayCount = (await db.prepare('SELECT COUNT(*) AS n FROM media WHERE created_at >= ?').bind(today()).first<{ n: number }>())?.n || 0;
    if (dayCount >= MAX_UPLOADS_PER_DAY) return bad('quota', 'Batas unggahan harian tercapai.', 429);
    const buf = await req.arrayBuffer();
    if (!buf.byteLength || buf.byteLength > MAX_UPLOAD) return json({ error: 'size' }, 413);
    const b = new Uint8Array(buf), is = (...x: number[]) => x.every((v, i) => b[i] === v);
    let ext = '', mime = '';
    if (is(0x89, 0x50, 0x4e, 0x47)) [ext, mime] = ['png', 'image/png']; else if (is(0xff, 0xd8, 0xff)) [ext, mime] = ['jpg', 'image/jpeg']; else if (is(0x47, 0x49, 0x46, 0x38)) [ext, mime] = ['gif', 'image/gif'];
    else if (is(0x52, 0x49, 0x46, 0x46) && b[8] === 0x57 && b[9] === 0x45) [ext, mime] = ['webp', 'image/webp']; else return json({ error: 'type' }, 415);
    const alt = clip(url.searchParams.get('alt'), 300);
    // Duplikat: berkas yang sama persis (sebelum atau sesudah dikecilkan) tidak disimpan dua kali; kunci yang sudah ada dikembalikan.
    const reuse = async (d: any) => {
      if (alt && !d.alt_text) await db.prepare('UPDATE media SET alt_text=? WHERE id=?').bind(alt, d.id).run();
      return json({ id: d.id, object_key: d.r2_key, mime_type: d.mime_type, width: d.width, height: d.height, size: d.size, alt_text: d.alt_text || alt || null, duplicate: true });
    };
    const h1 = await sha256Hex(buf), d1 = await findDup(db, h1); if (d1) return reuse(d1);
    const img = await normalize(env, buf, mime, ext);   // → WebP, sisi terpanjang ≤ 1.920 px (bila binding IMAGES aktif)
    const h2 = img.processed ? await sha256Hex(img.buf) : h1;
    if (img.processed) { const d2 = await findDup(db, h2); if (d2) return reuse(d2); }
    const key = `uploads/${uuid()}.${img.ext}`, mid = uuid(), size = img.buf.byteLength;
    await r2Put(env, key, img.buf, img.mime, img.width, img.height);
    try { await db.prepare('INSERT INTO media(id,r2_key,mime_type,width,height,size,alt_text,sha256,src_sha256,optimized) VALUES(?,?,?,?,?,?,?,?,?,?)').bind(mid, key, img.mime, img.width, img.height, size, alt || null, h2, h1, img.mime === 'image/gif' || img.processed || img.ext === 'webp' ? 1 : 0).run(); }
    catch (e) { await env.MEDIA.delete(key); console.error('media insert', e); return json({ error: 'db' }, 500); }
    await log(db, me, 'upload', 'media', mid, { key, size, from: buf.byteLength });
    return json({ id: mid, object_key: key, mime_type: img.mime, width: img.width, height: img.height, size, original_size: buf.byteLength, alt_text: alt || null }, 201);
  }
  if (!id) return json({ error: 'method' }, 405);
  if (req.method === 'PATCH') {
    const body = readBody(await req.text()); if (!body) return json({ error: 'bad_json' }, 400);
    await db.prepare('UPDATE media SET alt_text=?,caption=?,credit=? WHERE id=?').bind(clip(body.alt_text, 300) || null, clip(body.caption, 300) || null, clip(body.credit, 150) || null, id).run();
    await log(db, me, 'update', 'media', id); return json({ ok: true });
  }
  if (req.method === 'DELETE') {
    const row = await db.prepare('SELECT r2_key FROM media WHERE id=?').bind(id).first<{ r2_key: string }>();
    if (!row) return json({ error: 'not_found' }, 404);
    // Peringatan sebelum menghapus gambar yang masih dipakai (isi artikel tidak dijaga basis data, jadi gambarnya bisa rusak diam-diam).
    const uses = row.r2_key.startsWith('uploads/') ? await usageOf(db, id) : [];
    if (uses.length) {
      const list = uses.slice(0, 5).map(useLabel).join('; ') + (uses.length > 5 ? `; +${uses.length - 5} lainnya` : '');
      if (uses.some(u => u.as === 'galeri')) return bad('in_use', `Tidak bisa dihapus: gambar ada di galeri ${list}. Lepaskan dulu dari galerinya.`, 409);
      if (url.searchParams.get('force') !== '1') return bad('in_use', `Masih dipakai di ${list}.`, 409);
    }
    try { await db.prepare('DELETE FROM media WHERE id=?').bind(id).run(); } catch { return bad('in_use', 'Tidak bisa dihapus: gambar masih dipakai tempat/dokumentasi. Lepaskan dulu dari galerinya.', 409); }
    try { await env.MEDIA.delete(row.r2_key); } catch (e) { console.error('media r2 delete', row.r2_key, e); }
    await log(db, me, 'delete', 'media', id, { key: row.r2_key, uses: uses.length });
    return json({ ok: true });
  }
  return json({ error: 'method' }, 405);
}

// ---------- tulis ----------
const diff = (before: any, after: Record<string, unknown>) => {
  const d: Record<string, [unknown, unknown]> = {};
  for (const [k, v] of Object.entries(after)) { const o = before?.[k] ?? null; if (String(o ?? '') !== String(v ?? '')) d[k] = [typeof o === 'string' ? o.slice(0, 80) : o, typeof v === 'string' ? v.slice(0, 80) : v]; }
  return d;
};
const fkMessage = (e: unknown) => (/UNIQUE/i.test(String(e)) ? bad('slug_taken', 'Slug sudah dipakai.', 409) : /FOREIGN KEY|constraint/i.test(String(e)) ? bad('ref', 'Relasi (wilayah/kategori/sumber/tempat) tidak valid atau masih dipakai.', 409) : null);

async function write(req: Request, env: JmEnv, me: JmMe, name: string, id: string | undefined): Promise<Response> {
  const ent = ENT[name], db = env.DB, creating = req.method === 'POST';
  const raw = await req.text(); if (raw.length > 300_000) return json({ error: 'size' }, 413);
  const body = readBody(raw); if (!body) return json({ error: 'bad_json' }, 400);
  const before = creating ? null : await db.prepare(`SELECT * FROM ${ent.table} WHERE id=?`).bind(id).first<any>();
  if (!creating && !before) return json({ error: 'not_found' }, 404);
  const c = clean(ent, body, !creating); if (c.err) return c.err;
  const v = c.v;

  // Alur editorial: perubahan KE published/archived hanya oleh admin (mempertahankan status yang sama diizinkan).
  if (typeof v.status === 'string' && ADMIN_ONLY_STATUSES.includes(v.status) && v.status !== before?.status && me.role !== 'admin') {
    await log(db, me, 'status_denied', name, id, { to: v.status }, 'denied');
    return bad('forbidden', 'Hanya admin yang dapat menerbitkan atau mengarsipkan konten. Simpan sebagai Review untuk diperiksa admin.', 403);
  }
  const merged = { ...(before || {}), ...v };
  if (ent.slugFrom) { // slug: otomatis & unik bila kosong
    if (!merged.slug) v.slug = await uniqueSlug(db, ent.table, String(merged[ent.slugFrom] || ''), id);
    else if ('slug' in v) { const dup = await db.prepare(`SELECT id FROM ${ent.table} WHERE slug=?${id ? ' AND id<>?' : ''}`).bind(...(id ? [v.slug, id] : [v.slug])).first(); if (dup) return bad('slug_taken', 'Slug sudah dipakai.', 409); }
  }
  if (name === 'place_history') { // tanggal & ketepatan: tidak boleh tampak lebih presisi daripada sumbernya
    const m = { ...merged, ...v } as Record<string, any>;
    if (m.documented_at) {
      if (!validDocDate(String(m.documented_at), String(m.date_precision))) return bad('date_precision', 'Format tanggal harus sesuai ketepatan: year=YYYY, month=YYYY-MM, day=YYYY-MM-DD.');
      v.year = Number(String(m.documented_at).slice(0, 4));
    } else { if (!Number.isInteger(m.year)) return bad('required', 'Isi tahun atau tanggal dokumentasi.'); v.documented_at = String(m.year); v.date_precision = 'year'; }
    if (typeof v.year === 'number' && (v.year < 1000 || v.year > 2200)) return bad('number_invalid', 'Tahun tidak valid.');
  }
  if (name === 'places' || name === 'articles') {
    const m = { ...merged, ...v } as Record<string, any>;
    if ((m.latitude == null) !== (m.longitude == null)) return bad('coords', 'Isi lintang dan bujur bersamaan, atau kosongkan keduanya.');
    const visit = ['visit_hours', 'visit_ticket', 'visit_access', 'visit_facilities', 'visit_contact'];
    if (visit.some(k => k in v && v[k] !== (before?.[k] ?? null)) || (creating && visit.some(k => m[k]))) { if (!('visit_updated_at' in v) || !v.visit_updated_at) v.visit_updated_at = today(); }
    if (HIKE_KEYS.some(k => k in v && v[k] !== (before?.[k] ?? null)) && !v.hike_updated_at) v.hike_updated_at = today();
    const lines = [...parseRoutes(v.hike_routes).errors, ...parsePoints(v.hike_points).errors]; if (lines.length) return bad('hike_format', lines.slice(0, 3).join(' '));
  }
  const finalStatus = (v.status ?? before?.status) as string | undefined;
  if (finalStatus === 'published') {
    const gap = publishGap(name, { ...merged, ...v }); if (gap) return bad('publish_requirements', gap, 422);
    if (ent.published) {
      const mp = 'published_at' in v ? v.published_at : before?.published_at;
      if (!mp) v.published_at = nowIso(); else if (typeof v.published_at === 'string' && v.published_at.length === 10) v.published_at += 'T00:00:00.000Z';
    }
  }
  // cover
  let coverId: string | null | undefined;
  if (ent.rel === 'places' || ent.rel === 'articles') {
    if ('cover_key' in body) { const k = clip(body.cover_key, 80); coverId = k ? await mediaByKey(db, k) : null; if (k && !coverId) return bad('media_unknown', 'Gambar sampul belum diunggah lewat menu Media.'); }
    if (coverId !== undefined) v.cover_media_id = coverId;
  }
  const gallery = ent.rel === 'places' || ent.rel === 'history' ? readGallery(body.gallery) : null;
  const pid = id || uuid();
  const stmts: D1PreparedStatement[] = [];
  const effCover = coverId !== undefined ? coverId : before?.cover_media_id;
  if ('cover_alt' in body && effCover) stmts.push(db.prepare('UPDATE media SET alt_text=? WHERE id=?').bind(clip(body.cover_alt, 300) || null, effCover));
  const keys = Object.keys(v);
  if (creating) {
    const cols = [...keys, 'id', ...(ent.authored ? [name === 'articles' ? 'author_id' : 'created_by'] : [])], vals = [...keys.map(k => v[k]), pid, ...(ent.authored ? [me.id] : [])];
    stmts.push(db.prepare(`INSERT INTO ${ent.table}(${cols.join(',')}) VALUES(${cols.map(() => '?').join(',')})`).bind(...vals));
  } else {
    const set = [...keys.map(k => `${k}=?`), ...(ent.table === 'categories' || ent.table === 'regions' || ent.table === 'sources' ? [] : ['updated_at=?'])];
    if (ent.table === 'sources') set.push('updated_at=?');
    if (set.length) stmts.push(db.prepare(`UPDATE ${ent.table} SET ${set.join(',')} WHERE id=?`).bind(...keys.map(k => v[k]), ...(set.length > keys.length ? [nowIso()] : []), pid));
  }
  // relasi
  const ids = (x: unknown, max = 100) => (Array.isArray(x) ? [...new Set(x.map(y => clip(y, 64)).filter(Boolean))].slice(0, max) : null);
  if (ent.rel === 'places') {
    const cats = ids(body.category_ids), srcs = ids(body.source_ids);
    if (cats) { stmts.push(db.prepare('DELETE FROM place_categories WHERE place_id=?').bind(pid)); cats.forEach(cid => stmts.push(db.prepare('INSERT INTO place_categories(place_id,category_id) VALUES(?,?)').bind(pid, cid))); }
    if (srcs) { stmts.push(db.prepare('DELETE FROM place_sources WHERE place_id=?').bind(pid)); srcs.forEach(sid => stmts.push(db.prepare('INSERT INTO place_sources(place_id,source_id) VALUES(?,?)').bind(pid, sid))); }
  }
  if (ent.rel === 'articles') {
    const pls = ids(body.place_ids, 200);
    if (pls) { stmts.push(db.prepare('DELETE FROM article_places WHERE article_id=?').bind(pid)); pls.forEach(p => stmts.push(db.prepare('INSERT INTO article_places(article_id,place_id) VALUES(?,?)').bind(pid, p))); }
  }
  if (gallery) {
    const isPlace = ent.rel === 'places', tbl = isPlace ? 'place_media' : 'history_media', col = isPlace ? 'place_id' : 'history_id';
    const g = await galleryStmts(db, gallery, (mid, i, it) => isPlace
      ? db.prepare('INSERT INTO place_media(place_id,media_id,sort_order) VALUES(?,?,?)').bind(pid, mid, i)
      : db.prepare('INSERT INTO history_media(history_id,media_id,sort_order,comparison_group) VALUES(?,?,?,?)').bind(pid, mid, i, it.comparison_group || null));
    if (g.err) return g.err;
    stmts.push(db.prepare(`DELETE FROM ${tbl} WHERE ${col}=?`).bind(pid)); // hapus lama SETELAH galeri baru tervalidasi
    // urutan: metadata media dulu, lalu hapus relasi lama, lalu sisipkan baru
    const metaOnly = g.stmts.filter((_, i) => i % 2 === 0), links = g.stmts.filter((_, i) => i % 2 === 1);
    stmts.splice(stmts.length - 1, 0, ...metaOnly); stmts.push(...links);
  }
  try { await db.batch(stmts); } catch (e) { console.error('jm write', name, e); return fkMessage(e) || json({ error: 'db' }, 500); }
  if (before && before.status !== finalStatus && finalStatus) await log(db, me, 'status', name, pid, { from: before.status, to: finalStatus });
  await log(db, me, creating ? 'create' : 'update', name, pid, creating ? { title: v[ent.titleCol] } : diff(before, v));
  return json(await readOne(db, name, pid), creating ? 201 : 200);
}

async function remove(env: JmEnv, me: JmMe, name: string, id: string): Promise<Response> {
  const ent = ENT[name], row = await env.DB.prepare(`SELECT * FROM ${ent.table} WHERE id=?`).bind(id).first<any>();
  if (!row) return json({ error: 'not_found' }, 404);
  const use: Record<string, string> = { regions: 'SELECT COUNT(*) AS n FROM places WHERE region_id=?', categories: 'SELECT COUNT(*) AS n FROM place_categories WHERE category_id=?', sources: 'SELECT (SELECT COUNT(*) FROM place_history WHERE source_id=?1)+(SELECT COUNT(*) FROM place_sources WHERE source_id=?1) AS n' };
  if (use[name] && ((await env.DB.prepare(use[name]).bind(id).first<{ n: number }>())?.n || 0) > 0)
    return json({ error: 'in_use', detail: 'Masih dipakai tempat/dokumentasi. Pindahkan atau lepaskan dulu sebelum menghapus.' }, 409);
  try { await env.DB.prepare(`DELETE FROM ${ent.table} WHERE id=?`).bind(id).run(); } catch (e) { return fkMessage(e) || json({ error: 'db' }, 500); }
  await log(env.DB, me, 'delete', name, id, { title: row[ent.titleCol] });
  return json({ ok: true });
}

// ---------- pengaturan situs ----------
export const SITE_KEYS: Record<string, string[]> = { site: ['seo_title', 'tagline', 'description', 'hero_title', 'hero_subtitle', 'hero_intro', 'tile_1_title', 'tile_1_desc', 'tile_2_title', 'tile_2_desc', 'tile_3_title', 'tile_3_desc', 'tile_4_title', 'tile_4_desc', 'categories_title', 'map_title', 'featured_title', 'history_title', 'articles_title', 'contact_email', 'footer_note'], social: SOCIALS.map(x => x.key), ads: ADS_KEYS };
async function siteApi(req: Request, env: JmEnv, me: JmMe, key?: string): Promise<Response> {
  if (req.method === 'GET') { const { results } = await env.DB.prepare('SELECT key,value FROM site_settings').all<any>(); return json(results.map(r => { try { return { key: r.key, value: JSON.parse(r.value) }; } catch { return { key: r.key, value: {} }; } })); }
  const keys = SITE_KEYS[key || '']; if (req.method !== 'PUT' || !keys) return json({ error: 'method' }, 405);
  const b = readBody(await req.text()); if (!b) return json({ error: 'bad_json' }, 400);
  const v: Record<string, string> = {}; for (const k of keys) v[k] = clip(b[k], k === 'description' || k === 'hero_subtitle' || key === 'social' ? 300 : 160);
  if (v.contact_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.contact_email)) return bad('email_invalid', 'Email tidak valid.');
  if (key === 'social') for (const k of keys) { // hanya https ke domain resmi platform; @nama otomatis jadi URL
    const n = normSocial(k, v[k]);
    if (n === null) return bad(k, `Tautan ${SOCIALS.find(x => x.key === k)?.label} tidak valid. Isi URL https resmi atau cukup @nama.`);
    v[k] = n;
  }
  if (key === 'ads') { // ID AdSense: format ketat agar tidak bisa dipakai menyisipkan apa pun ke halaman
    if (v.adsense_client && !CLIENT_RE.test(v.adsense_client)) return bad('adsense_client', 'ID penayang harus berformat ca-pub-1234567890123456.');
    for (const k of ['adsense_slot_tengah', 'adsense_slot_akhir']) if (v[k] && !SLOT_RE.test(v[k])) return bad(k, 'ID slot iklan hanya angka (6–20 digit).');
  }
  await env.DB.prepare('INSERT INTO site_settings(key,value,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at').bind(key, JSON.stringify(v), nowIso()).run();
  await log(env.DB, me, 'update', 'site', key); return json({ ok: true });
}

async function overview(db: D1Database) {
  const by = async (t: string) => Object.fromEntries((await db.prepare(`SELECT status,COUNT(*) AS n FROM ${t} GROUP BY status`).all<any>()).results.map(r => [r.status, r.n]));
  const [places, history, articles, media, pending] = await Promise.all([by('places'), by('place_history'), by('articles'),
    db.prepare('SELECT COUNT(*) AS n FROM media').first<{ n: number }>(),
    db.prepare(`SELECT * FROM (SELECT 'places' AS kind,id,title,updated_at FROM places WHERE status='review' UNION ALL SELECT 'place_history',id,title,updated_at FROM place_history WHERE status='review' UNION ALL SELECT 'articles',id,title,updated_at FROM articles WHERE status='review') ORDER BY updated_at DESC LIMIT 10`).all<any>()]);
  const sch = await db.prepare(`SELECT COUNT(*) AS n FROM articles WHERE status='published' AND published_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')`).first<{ n: number }>();
  return { places, history, articles, scheduled: sch?.n || 0, media: media?.n || 0, pending: pending.results };
}

// Titik masuk. parts = segmen setelah /api/admin/ ; parts[0] = entitas.
export async function jmAdmin(req: Request, env: JmEnv, me: JmMe, parts: string[]): Promise<Response> {
  if (!env.DB) return bad('d1_missing', 'Binding D1 "DB" belum terpasang. Lihat docs/JENDELA-MAPS.md.', 503);
  const [name, id] = parts, url = new URL(req.url);
  if (name === 'analytics') return req.method === 'GET' ? json(await stats(env.DB, Number(url.searchParams.get('range')) || 30)) : json({ error: 'method' }, 405);
  if (name === 'overview') return req.method === 'GET' ? json(await overview(env.DB)) : json({ error: 'method' }, 405);
  if (name === 'site') return siteApi(req, env, me, id);
  if (name === 'media') return mediaApi(req, env, me, id, url);
  if (name === 'audit') {
    if (req.method !== 'GET') return json({ error: 'method' }, 405);
    const n = Math.floor(Number(url.searchParams.get('page'))), page = n >= 1 ? Math.min(n, 100000) : 1;
    const total = (await env.DB.prepare('SELECT COUNT(*) AS n FROM activity_logs').first<{ n: number }>())?.n || 0;
    const { results } = await env.DB.prepare('SELECT id,actor_email,action,entity_type,entity_id,result,metadata,created_at FROM activity_logs ORDER BY id DESC LIMIT ? OFFSET ?').bind(PER, (page - 1) * PER).all<any>();
    return json({ rows: results.map(r => ({ ...r, summary: `${r.actor_email || 'sistem'} · ${r.action} ${r.entity_type}${r.result !== 'success' ? ` (${r.result})` : ''}` })), total, page, per: PER });
  }
  if (!ENT[name]) return json({ error: 'not_found' }, 404);
  if (id && !/^[A-Za-z0-9_-]{1,64}$/.test(id)) return json({ error: 'bad_id' }, 400);
  if (req.method === 'GET') {
    if (id) { const r = await readOne(env.DB, name, id); return r ? json(r) : json({ error: 'not_found' }, 404); }
    return list(env.DB, name, url);
  }
  if (req.method === 'POST' && !id) return write(req, env, me, name, undefined);
  if ((req.method === 'PATCH' || req.method === 'PUT') && id) return write(req, env, me, name, id);
  if (req.method === 'DELETE' && id) return remove(env, me, name, id);
  return json({ error: 'method' }, 405);
}
