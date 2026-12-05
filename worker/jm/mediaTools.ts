// Perkakas media Jendela Maps: normalisasi unggahan (WebP, sisi terpanjang ≤ 1.920 px), deteksi duplikat (SHA-256),
// pelacakan pemakaian gambar (sampul, galeri, isi artikel), statistik penyimpanan, pembersihan massal, dan optimasi berkas lama.
// Semua perhitungan "terpakai / tidak terpakai" bersumber dari satu fungsi (usageIndex) agar daftar, hapus satu, dan hapus massal selalu sepakat.
import { imageSize, type JmEnv } from './util';

export const MAX_SIDE = 1920;
export const GRACE_MS = 24 * 3600 * 1000;        // gambar yang baru diunggah < 24 jam tidak ikut dibersihkan (mungkin sedang dipakai di draf yang belum disimpan)
export const R2_FREE_BYTES = 10_000_000_000;      // kuota gratis penyimpanan R2: 10 GB
const QUALITY = 82;
const CACHE = 'public, max-age=31536000, immutable';
const KEY_RE = /uploads\/([0-9a-f-]{36})(?:\/[a-z0-9][a-z0-9-]{0,79})?\.(?:png|jpg|webp|gif)/g;

export async function sha256Hex(buf: ArrayBuffer): Promise<string> {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', buf)), x => x.toString(16).padStart(2, '0')).join('');
}

async function reencode(env: JmEnv, buf: ArrayBuffer, format: string): Promise<ArrayBuffer> {
  const out = (await env.IMAGES!.input(new Response(buf).body!).transform({ width: MAX_SIDE, height: MAX_SIDE, fit: 'scale-down' }).output({ format, quality: QUALITY })).response();
  return out.arrayBuffer();
}

export type Img = { buf: ArrayBuffer; mime: string; ext: string; width: number | null; height: number | null; processed: boolean };
// Unggahan baru → WebP dan dikecilkan. GIF dibiarkan (bisa beranimasi). WebP yang sudah ≤ 1.920 px dibiarkan (tidak dikompres dua kali).
// Hasil dipakai hanya bila lebih kecil, atau bila ukuran pikselnya memang diturunkan. Tanpa binding IMAGES → berkas apa adanya.
export async function normalize(env: JmEnv, buf: ArrayBuffer, mime: string, ext: string): Promise<Img> {
  const dim = imageSize(new Uint8Array(buf));
  const same: Img = { buf, mime, ext, width: dim?.width ?? null, height: dim?.height ?? null, processed: false };
  if (!env.IMAGES || mime === 'image/gif') return same;
  const big = !!dim && Math.max(dim.width, dim.height) > MAX_SIDE;
  if (mime === 'image/webp' && !big) return same;
  try {
    const out = await reencode(env, buf, 'image/webp');
    if (!out.byteLength || (out.byteLength >= buf.byteLength && !big)) return same;
    const od = imageSize(new Uint8Array(out));
    return { buf: out, mime: 'image/webp', ext: 'webp', width: od?.width ?? null, height: od?.height ?? null, processed: true };
  } catch (e) { console.error('media normalize', e); return same; }
}

// Simpan ke R2 dengan lebar asli di metadata (dipakai media() di worker/index.ts untuk melewati transformasi yang tidak perlu).
export const r2Put = (env: JmEnv, key: string, buf: ArrayBuffer, mime: string, w: number | null, h: number | null) =>
  env.MEDIA.put(key, buf, { httpMetadata: { contentType: mime, cacheControl: CACHE }, customMetadata: w && h ? { w: String(w), h: String(h) } : {} });

export const findDup = (db: D1Database, hash: string) =>
  db.prepare('SELECT id,r2_key,mime_type,width,height,size,alt_text FROM media WHERE sha256=?1 OR src_sha256=?1 LIMIT 1').bind(hash).first<any>();

// ---------- pemakaian ----------
export type Use = { kind: 'places' | 'articles' | 'place_history' | 'site'; id: string; title: string; as: 'sampul' | 'galeri' | 'isi' };
export type MRow = { id: string; r2_key: string; mime_type: string; width: number | null; height: number | null; size: number | null; sha256: string | null; optimized: number; alt_text: string | null; created_at: string };
const KIND_LABEL: Record<string, string> = { places: 'Tempat', articles: 'Artikel', place_history: 'Dokumentasi', site: 'Pengaturan' };
export const useLabel = (u: Use) => `${KIND_LABEL[u.kind]} “${u.title}” (${u.as})`;

export async function usageIndex(db: D1Database): Promise<{ rows: MRow[]; byId: Map<string, Use[]> }> {
  const p = (sql: string) => db.prepare(sql);
  const [m, ac, pc, pm, hm, ab, pd, hd, ss] = await db.batch<any>([
    p("SELECT id,r2_key,mime_type,width,height,size,sha256,optimized,alt_text,created_at FROM media WHERE r2_key LIKE 'uploads/%' ORDER BY created_at DESC"),
    p('SELECT cover_media_id AS mid,id,title FROM articles WHERE cover_media_id IS NOT NULL'),
    p('SELECT cover_media_id AS mid,id,title FROM places WHERE cover_media_id IS NOT NULL'),
    p('SELECT pm.media_id AS mid,p.id,p.title FROM place_media pm JOIN places p ON p.id=pm.place_id'),
    p('SELECT hm.media_id AS mid,h.id,h.title FROM history_media hm JOIN place_history h ON h.id=hm.history_id'),
    p("SELECT id,title,body AS t FROM articles WHERE body LIKE '%uploads/%'"),
    p("SELECT id,title,description AS t FROM places WHERE description LIKE '%uploads/%'"),
    p("SELECT id,title,description AS t FROM place_history WHERE description LIKE '%uploads/%'"),
    p("SELECT key AS id,key AS title,value AS t FROM site_settings WHERE value LIKE '%uploads/%'")]);
  const rows = m.results as MRow[], byId = new Map<string, Use[]>(), byUuid = new Map<string, string>();
  for (const r of rows) { const u = /^uploads\/([0-9a-f-]{36})\./.exec(r.r2_key); if (u) byUuid.set(u[1], r.id); }
  const add = (mid: string | undefined, u: Use) => {
    if (!mid) return; const a = byId.get(mid) || byId.set(mid, []).get(mid)!;
    if (!a.some(x => x.kind === u.kind && x.id === u.id && x.as === u.as)) a.push(u);
  };
  for (const r of ac.results as any[]) add(r.mid, { kind: 'articles', id: r.id, title: r.title, as: 'sampul' });
  for (const r of pc.results as any[]) add(r.mid, { kind: 'places', id: r.id, title: r.title, as: 'sampul' });
  for (const r of pm.results as any[]) add(r.mid, { kind: 'places', id: r.id, title: r.title, as: 'galeri' });
  for (const r of hm.results as any[]) add(r.mid, { kind: 'place_history', id: r.id, title: r.title, as: 'galeri' });
  const scan = (kind: Use['kind'], list: any[]) => { for (const r of list) for (const x of String(r.t ?? '').matchAll(KEY_RE)) add(byUuid.get(x[1]), { kind, id: r.id, title: r.title, as: 'isi' }); };
  scan('articles', ab.results); scan('places', pd.results); scan('place_history', hd.results); scan('site', ss.results);
  return { rows, byId };
}

const isOld = (r: MRow, now: number) => now - Date.parse(r.created_at) > GRACE_MS;

// Daftar halaman media (admin): ?filter=all|unused|dup. Tiap baris diberi jumlah & contoh pemakaian.
export async function mediaPage(db: D1Database, filter: string, page: number, per: number) {
  const { rows, byId } = await usageIndex(db), now = Date.now();
  const cnt = new Map<string, number>(); for (const r of rows) if (r.sha256) cnt.set(r.sha256, (cnt.get(r.sha256) || 0) + 1);
  const dup = (r: MRow) => !!r.sha256 && (cnt.get(r.sha256) || 0) > 1;
  const list = rows.filter(r => (filter === 'unused' ? !byId.has(r.id) : filter === 'dup' ? dup(r) : true));
  const view = list.slice((page - 1) * per, page * per).map(r => {
    const u = byId.get(r.id) || [];
    return { id: r.id, object_key: r.r2_key, mime_type: r.mime_type, width: r.width, height: r.height, size: r.size, alt_text: r.alt_text, created_at: r.created_at,
      used: u.length, uses: u.slice(0, 3).map(useLabel), dup: dup(r), fresh: !isOld(r, now), optimized: !!r.optimized };
  });
  return { rows: view, total: list.length, page, per };
}

export async function mediaStats(env: JmEnv) {
  const { rows, byId } = await usageIndex(env.DB), now = Date.now(), sum = (a: MRow[]) => a.reduce((n, r) => n + (r.size || 0), 0);
  const unused = rows.filter(r => !byId.has(r.id)), eligible = unused.filter(r => isOld(r, now));
  const heavy = env.IMAGES ? rows.filter(r => !r.optimized && r.mime_type !== 'image/gif') : [];
  const groups = new Map<string, MRow[]>(); for (const r of rows) if (r.sha256) (groups.get(r.sha256) || groups.set(r.sha256, []).get(r.sha256)!).push(r);
  const extra = [...groups.values()].filter(g => g.length > 1).flatMap(g => g.slice(1));
  return { count: rows.length, bytes: sum(rows), quota: R2_FREE_BYTES,
    unused: { count: unused.length, bytes: sum(unused), eligible: eligible.length, eligible_bytes: sum(eligible) },
    heavy: { count: heavy.length, bytes: sum(heavy) }, dup: { files: extra.length, bytes: sum(extra) },
    pending: rows.filter(r => !r.sha256 || (env.IMAGES && !r.optimized && r.mime_type !== 'image/gif')).length, can_optimize: !!env.IMAGES };
}

// Rincian pemakaian satu gambar (untuk peringatan sebelum hapus).
export async function usageOf(db: D1Database, id: string): Promise<Use[]> { return (await usageIndex(db)).byId.get(id) || []; }

// Hapus massal gambar yang tidak dipakai di mana pun. Server menghitung ulang sendiri (tidak percaya daftar dari klien) dan melewati gambar < 24 jam.
export async function purgeUnused(env: JmEnv, ids?: string[]) {
  const { rows, byId } = await usageIndex(env.DB), now = Date.now(), want = ids ? new Set(ids) : null;
  const unused = rows.filter(r => !byId.has(r.id)), eligible = unused.filter(r => isOld(r, now) && (!want || want.has(r.id)));
  const batch = eligible.slice(0, 200), keys: string[] = []; let deleted = 0, freed = 0;
  for (const r of batch) {
    try { await env.DB.prepare('DELETE FROM media WHERE id=?').bind(r.id).run(); keys.push(r.r2_key); deleted++; freed += r.size || 0; } catch { /* baru saja dipasang di galeri: lewati */ }
  }
  if (keys.length) { try { await env.MEDIA.delete(keys); } catch (e) { console.error('media purge r2', keys.length, e); } }
  return { deleted, freed, remaining: eligible.length - deleted, recent: unused.length - unused.filter(r => isOld(r, now)).length };
}

// Optimasi berkas lama secara bertahap: kecilkan di tempat (format & kunci R2 tetap, jadi tautan di artikel tidak putus) dan isi hash.
// Dipanggil berulang oleh panel admin sampai `remaining` = 0. Hanya admin.
export async function optimizeBatch(env: JmEnv, limit = 4) {
  const can = !!env.IMAGES, where = can ? "(optimized=0 AND mime_type<>'image/gif') OR sha256 IS NULL" : 'sha256 IS NULL';
  const { results } = await env.DB.prepare(`SELECT id,r2_key,mime_type,width,height,size,sha256,optimized FROM media WHERE r2_key LIKE 'uploads/%' AND (${where}) ORDER BY size DESC LIMIT ?`).bind(limit).all<MRow>();
  let processed = 0, failed = 0, saved = 0;
  // Berkas hilang/rusak: tandai selesai (hash '' bukan NULL) supaya tidak diulang terus-menerus.
  const skip = (id: string) => env.DB.prepare("UPDATE media SET optimized=1,sha256=COALESCE(sha256,'') WHERE id=?").bind(id).run();
  for (const r of results) {
    try {
      const obj = await env.MEDIA.get(r.r2_key);
      if (!obj) { await skip(r.id); failed++; continue; }
      const orig = await obj.arrayBuffer(); let buf = orig, w = r.width, h = r.height, opt = r.optimized;
      if (can && !opt && r.mime_type !== 'image/gif') {
        opt = 1;
        const dim = imageSize(new Uint8Array(buf)); if (dim) { w = dim.width; h = dim.height; }
        if (r.mime_type !== 'image/webp' || !dim || Math.max(dim.width, dim.height) > MAX_SIDE) {
          try {
            const out = await reencode(env, buf, r.mime_type);
            if (out.byteLength && out.byteLength < buf.byteLength) {
              const od = imageSize(new Uint8Array(out)); saved += buf.byteLength - out.byteLength; buf = out; if (od) { w = od.width; h = od.height; }
            }
          } catch (e) { console.error('media optimize', r.r2_key, e); failed++; }
        }
      }
      if (buf !== orig || (!obj.customMetadata?.w && w && h)) await r2Put(env, r.r2_key, buf, r.mime_type, w, h);
      await env.DB.prepare('UPDATE media SET size=?,width=?,height=?,sha256=?,optimized=? WHERE id=?').bind(buf.byteLength, w, h, await sha256Hex(buf), opt, r.id).run();
      processed++;
    } catch (e) { console.error('media maintenance', r.r2_key, e); failed++; await skip(r.id).catch(() => {}); }
  }
  const remaining = (await env.DB.prepare(`SELECT COUNT(*) AS n FROM media WHERE r2_key LIKE 'uploads/%' AND (${where})`).first<{ n: number }>())?.n || 0;
  return { processed, failed, saved, remaining };
}
