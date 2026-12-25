// Analytics first-party yang hemat data: agregat harian di D1, tanpa IP mentah/fingerprint.
// Definisi metrik (juga ditampilkan di dasbor admin):
//  • Pengunjung  = ID acak first-party (localStorage, kedaluwarsa 30 hari) yang unik PER HARI; di rentang >1 hari dijumlahkan per hari
//                  (orang yang kembali di hari lain dihitung lagi). Ini estimasi, bukan orang nyata.
//  • Sesi        = rangkaian kunjungan dengan jeda < 30 menit (ID sesi di sessionStorage).
//  • Page view   = satu pemuatan halaman publik.
//  • Bounce      = sesi dengan tepat 1 page view. Keterlibatan = 100% − bounce.
//  • Durasi      = waktu tab terlihat yang dilaporkan browser saat halaman ditinggalkan; bisa kurang dari sebenarnya (tab ditutup paksa, beacon hilang).
// Dihormati: header DNT / Sec-GPC. Bot dan crawler disaring lewat User-Agent.
import { clip, origin, type JmEnv } from './util';

const BOT = /bot|crawl|spider|slurp|bingpreview|facebookexternalhit|embedly|headless|lighthouse|pingdom|uptime|monitor|curl\/|wget|python-requests|httpclient|go-http|java\/|axios|node-fetch|scrapy|preview|phantom|selenium|puppeteer|playwright/i;
const PUBLIC_PATH = /^\/$|^\/(peta|tempat|destinasi|pendakian|sejarah|tempat-unik|artikel|wilayah)(\/[a-z0-9-]{1,80}){0,2}$/;
const SEARCH = /(^|\.)(google|bing|duckduckgo|yahoo|baidu|yandex|ecosia|startpage|brave|qwant)\./i;
const SOCIAL = /(^|\.)(facebook|instagram|t\.co|twitter|x\.com|tiktok|youtube|whatsapp|wa\.me|telegram|t\.me|linkedin|pinterest|reddit|threads)(\.|$)/i;
const wib = (ms = Date.now()) => new Date(ms + 7 * 3600e3).toISOString().slice(0, 10); // hari kalender WIB
const sha = async (s: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].slice(0, 16).map(b => b.toString(16).padStart(2, '0')).join('');

export function deviceOf(ua: string): 'mobile' | 'tablet' | 'desktop' {
  if (/ipad|tablet|(android(?!.*mobile))/i.test(ua)) return 'tablet';
  if (/mobi|iphone|ipod|android.*mobile|windows phone/i.test(ua)) return 'mobile';
  return 'desktop';
}
export function sourceOf(ref: string, host: string): 'direct' | 'search' | 'social' | 'referral' {
  if (!ref) return 'direct';
  let h = ''; try { h = new URL(ref).hostname; } catch { return 'direct'; }
  if (!h || h === host) return 'direct';
  return SEARCH.test(h) ? 'search' : SOCIAL.test(h) ? 'social' : 'referral';
}

export async function collect(req: Request, env: JmEnv, ctx: ExecutionContext): Promise<Response> {
  const none = () => new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  const ua = req.headers.get('User-Agent') || '';
  if (!ua || BOT.test(ua) || req.headers.get('DNT') === '1' || req.headers.get('Sec-GPC') === '1') return none();
  const org = req.headers.get('Origin'); if (org && org !== origin(env, req)) return none();
  if (env.RATE_LIMITER_COLLECT) { try { if (!(await env.RATE_LIMITER_COLLECT.limit({ key: req.headers.get('CF-Connecting-IP') || 'x' })).success) return none(); } catch { /* lanjut */ } }
  let b: any; try { const t = await req.text(); if (t.length > 1024) return none(); b = JSON.parse(t); } catch { return none(); }
  const id = /^[a-z0-9]{16,40}$/, v = String(b.v || ''), s = String(b.s || '');
  if (!id.test(v) || !id.test(s)) return none();
  const day = wib(), host = new URL(req.url).hostname;
  if (b.t === 'leave') {
    const ms = Math.max(0, Math.min(1_800_000, Math.floor(Number(b.ms) || 0)));
    if (ms > 0) ctx.waitUntil((async () => {
      const sh = await sha(`${day}|${s}`);
      const has = await env.DB.prepare('SELECT 1 AS x FROM analytics_sessions WHERE date=? AND sid_hash=?').bind(day, sh).first();
      if (has) await env.DB.prepare('UPDATE analytics_totals SET duration_ms=duration_ms+? WHERE date=?').bind(ms, day).run();
    })().catch(e => console.error('analytics leave', e)));
    return none();
  }
  let path = clip(b.p, 200).split(/[?#]/)[0].replace(/(.)\/$/, '$1');
  if (!PUBLIC_PATH.test(path)) return none();
  const country = /^[A-Z]{2}$/.test(String((req as any).cf?.country || '')) ? String((req as any).cf.country) : 'ZZ';
  const device = deviceOf(ua), src = sourceOf(clip(b.r, 300), host), now = Date.now();
  ctx.waitUntil((async () => {
    const db = env.DB, vh = await sha(`${day}|${v}`), sh = await sha(`${day}|${s}`);
    const newV = (await db.prepare('INSERT OR IGNORE INTO analytics_visitors(date,vid_hash) VALUES(?,?)').bind(day, vh).run()).meta.changes > 0;
    const cur = await db.prepare('SELECT pv FROM analytics_sessions WHERE date=? AND sid_hash=?').bind(day, sh).first<{ pv: number }>();
    const newS = !cur;
    const newP = (await db.prepare('INSERT OR IGNORE INTO analytics_page_seen(date,page_path,vid_hash) VALUES(?,?,?)').bind(day, path, vh).run()).meta.changes > 0;
    const bounceDelta = newS ? 1 : cur!.pv === 1 ? -1 : 0; // sesi 1 halaman = bounce; jadi 2 halaman → bukan bounce lagi
    await db.batch([
      newS ? db.prepare('INSERT INTO analytics_sessions(date,sid_hash,pv,last_ts) VALUES(?,?,1,?)').bind(day, sh, now)
           : db.prepare('UPDATE analytics_sessions SET pv=pv+1,last_ts=? WHERE date=? AND sid_hash=?').bind(now, day, sh),
      db.prepare(`INSERT INTO analytics_daily(date,page_path,source_category,device_category,country_code,page_views,visitors_estimate,sessions) VALUES(?,?,?,?,?,1,?,?)
        ON CONFLICT(date,page_path,source_category,device_category,country_code) DO UPDATE SET page_views=page_views+1,visitors_estimate=visitors_estimate+excluded.visitors_estimate,sessions=sessions+excluded.sessions`)
        .bind(day, path, newS ? src : 'direct', device, country, newP ? 1 : 0, newS ? 1 : 0),
      db.prepare(`INSERT INTO analytics_totals(date,visitors,sessions,page_views,bounces,duration_ms) VALUES(?,?,?,1,?,0)
        ON CONFLICT(date) DO UPDATE SET visitors=visitors+excluded.visitors,sessions=sessions+excluded.sessions,page_views=page_views+1,bounces=MAX(0,bounces+?)`)
        .bind(day, newV ? 1 : 0, newS ? 1 : 0, Math.max(0, bounceDelta), bounceDelta),
    ]);
  })().catch(e => console.error('analytics collect', e)));
  return none();
}

// ---------- Statistik untuk panel admin ----------
type Tot = { visitors: number; sessions: number; page_views: number; bounces: number; duration_ms: number };
const sumTotals = async (db: D1Database, a: string, b: string): Promise<Tot> => (await db.prepare(
  `SELECT COALESCE(SUM(visitors),0) AS visitors,COALESCE(SUM(sessions),0) AS sessions,COALESCE(SUM(page_views),0) AS page_views,COALESCE(SUM(bounces),0) AS bounces,COALESCE(SUM(duration_ms),0) AS duration_ms FROM analytics_totals WHERE date BETWEEN ? AND ?`)
  .bind(a, b).first<Tot>()) || { visitors: 0, sessions: 0, page_views: 0, bounces: 0, duration_ms: 0 };
const shape = (t: Tot) => ({ visitors: t.visitors, sessions: t.sessions, page_views: t.page_views,
  avg_duration_s: t.sessions ? Math.round(t.duration_ms / t.sessions / 1000) : 0, bounce_rate: t.sessions ? Math.round((1000 * t.bounces) / t.sessions) / 10 : 0 });

export async function stats(db: D1Database, days: number) {
  const n = [7, 30, 90].includes(days) ? days : 30, today = wib(), from = wib(Date.now() - (n - 1) * 864e5), pTo = wib(Date.now() - n * 864e5), pFrom = wib(Date.now() - (2 * n - 1) * 864e5);
  const [cur, prev, ser, dev, src, cty, top] = await Promise.all([
    sumTotals(db, from, today), sumTotals(db, pFrom, pTo),
    db.prepare('SELECT date,visitors,sessions,page_views FROM analytics_totals WHERE date BETWEEN ? AND ? ORDER BY date').bind(from, today).all<any>(),
    db.prepare('SELECT device_category AS k,SUM(page_views) AS n FROM analytics_daily WHERE date BETWEEN ? AND ? GROUP BY device_category ORDER BY n DESC').bind(from, today).all<any>(),
    db.prepare('SELECT source_category AS k,SUM(sessions) AS n FROM analytics_daily WHERE date BETWEEN ? AND ? GROUP BY source_category HAVING n>0 ORDER BY n DESC').bind(from, today).all<any>(),
    db.prepare("SELECT country_code AS k,SUM(sessions) AS n FROM analytics_daily WHERE date BETWEEN ? AND ? AND country_code<>'ZZ' GROUP BY country_code HAVING n>0 ORDER BY n DESC LIMIT 8").bind(from, today).all<any>(),
    db.prepare('SELECT page_path AS path,SUM(page_views) AS views,SUM(visitors_estimate) AS visitors FROM analytics_daily WHERE date BETWEEN ? AND ? GROUP BY page_path ORDER BY views DESC LIMIT 10').bind(from, today).all<any>(),
  ]);
  const have = new Map(ser.results.map((r: any) => [r.date, r]));
  const series = Array.from({ length: n }, (_, i) => { const d = wib(Date.now() - (n - 1 - i) * 864e5); const r: any = have.get(d); return { date: d, visitors: r?.visitors || 0, sessions: r?.sessions || 0, page_views: r?.page_views || 0 }; });
  let prevViews = new Map<string, number>();
  if (top.results.length) {
    const qs = top.results.map(() => '?').join(',');
    const pv = await db.prepare(`SELECT page_path,SUM(page_views) AS views FROM analytics_daily WHERE date BETWEEN ? AND ? AND page_path IN (${qs}) GROUP BY page_path`).bind(pFrom, pTo, ...top.results.map((r: any) => r.path)).all<any>();
    prevViews = new Map(pv.results.map((r: any) => [r.page_path, r.views]));
  }
  const content = async (prefix: string, table: 'places' | 'articles') => {
    const { results } = await db.prepare(`SELECT page_path AS path,SUM(page_views) AS views FROM analytics_daily WHERE date BETWEEN ? AND ? AND page_path LIKE ? AND page_path NOT LIKE ? GROUP BY page_path ORDER BY views DESC LIMIT 5`)
      .bind(from, today, `${prefix}/%`, `${prefix}/%/%`).all<any>();
    if (!results.length) return [];
    const slugs = results.map((r: any) => String(r.path).slice(prefix.length + 1));
    const t = await db.prepare(`SELECT slug,title FROM ${table} WHERE slug IN (${slugs.map(() => '?').join(',')})`).bind(...slugs).all<any>();
    const m = new Map(t.results.map((r: any) => [r.slug, r.title]));
    return results.map((r: any, i: number) => ({ path: r.path, title: m.get(slugs[i]) || r.path, views: r.views }));
  };
  const [places, articles] = await Promise.all([content('/tempat', 'places'), content('/artikel', 'articles')]);
  return { range: n, from, to: today, current: shape(cur), previous: shape(prev), series, devices: dev.results, sources: src.results, countries: cty.results,
    top_pages: top.results.map((r: any) => ({ ...r, prev_views: prevViews.get(r.path) ?? 0 })), top_places: places, top_articles: articles };
}

// Dipanggil cron harian: buang tabel dedup lama dan agregat melewati retensi.
export async function maintenance(env: JmEnv): Promise<{ pruned: boolean }> {
  const keep = Math.max(30, Math.min(1500, Number(env.ANALYTICS_RETENTION_DAYS) || 400));
  const dedupCut = wib(Date.now() - 2 * 864e5), cut = wib(Date.now() - keep * 864e5);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM analytics_visitors WHERE date < ?').bind(dedupCut), env.DB.prepare('DELETE FROM analytics_sessions WHERE date < ?').bind(dedupCut),
    env.DB.prepare('DELETE FROM analytics_page_seen WHERE date < ?').bind(dedupCut),
    env.DB.prepare('DELETE FROM analytics_daily WHERE date < ?').bind(cut), env.DB.prepare('DELETE FROM analytics_totals WHERE date < ?').bind(cut),
  ]);
  return { pruned: true };
}
