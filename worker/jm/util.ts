// Utilitas bersama modul Jendela Maps (Worker). Tidak bergantung pada Supabase.
import { slugify } from '../../shared/jm';
import { parseEmbed, type Embed } from '../../shared/embed';
import { mediaPath } from '../../shared/media';
// Binding Cloudflare Images (wrangler.jsonc → "images"). Dipakai untuk mengecilkan gambar saat disajikan dan saat diunggah.
export type ImagesBinding = { input(s: ReadableStream): { transform(o: { width?: number; height?: number; fit?: string }): { output(o: { format: string; quality?: number }): Promise<{ response(): Response }> } } };
export interface JmEnv {
  DB: D1Database; MEDIA: R2Bucket; IMAGES?: ImagesBinding;
  ALLOWED_ORIGIN?: string; CF_BEACON_TOKEN?: string;
  MAP_STYLE_URL?: string;           // URL style MapLibre (penyedia tile pilihan; cek lisensi, kuota, atribusi). Kosong = peta tanpa tile.
  RATE_LIMITER_COLLECT?: { limit(o: { key: string }): Promise<{ success: boolean }> };
  ANALYTICS_RETENTION_DAYS?: string;
}
export const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
export const json = (d: unknown, s = 200, h: Record<string, string> = {}) =>
  new Response(JSON.stringify(d), { status: s, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...h } });
export const nowIso = () => new Date().toISOString();
export const uuid = () => crypto.randomUUID();
export const origin = (env: JmEnv, req: Request) => (env.ALLOWED_ORIGIN || new URL(req.url).origin).replace(/\/$/, '');
export const clip = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');
export const clipOrNull = (v: unknown, max: number): string | null => clip(v, max) || null;
export const likeEsc = (s: string) => s.replace(/[\\%_]/g, m => '\\' + m);

// Markdown yang aman: SEMUA teks di-escape lebih dulu, hanya tautan https/http/relatif dan gambar milik situs yang dijadikan tag.
// Didukung: # ## ### (jadi h2–h4, dengan id untuk daftar isi), paragraf, **tebal**, *miring*, `kode`, tautan, daftar poin,
// daftar bernomor, > kutipan, tabel | a | b |, ``` blok kode, --- garis pemisah, gambar ![alt](uploads/… "keterangan"),
// dan video @[video](https://… "keterangan") atau tautan YouTube/TikTok/Instagram sendirian di satu baris (lihat shared/embed.ts).
// Video dirender sebagai kartu "klik untuk memuat": tidak ada permintaan ke pihak ketiga sebelum pengunjung menekan tombol putar (public/jm-embed.js).
export type MdKind = 'p' | 'h' | 'list' | 'quote' | 'fig' | 'video' | 'table' | 'code' | 'hr';
export type MdBlock = { html: string; kind: MdKind; words: number };
export type MdHeading = { level: 2 | 3 | 4; text: string; id: string };
export type MdOpts = { image?: (key: string, alt: string, caption: string) => string; video?: (e: Embed, caption: string) => string };
export type MdResult = { html: string; blocks: MdBlock[]; headings: MdHeading[]; words: number };

// Gambar yang boleh dipakai di isi: hanya berkas unggahan sendiri (CSP memblokir gambar dari situs lain).
const IMG_LINE = /^!\[([^\]]*)\]\(\s*(\S+?)(?:\s+"([^"]*)")?\s*\)\s*$/;
const IMG_KEY = /^(?:\/media\/)?(uploads\/[0-9a-f-]{36}\.(?:png|jpg|webp|gif)|demo\/[a-z0-9-]+\.webp)$/;
export const imageKeys = (src: string | null | undefined): string[] => {
  const out = new Set<string>();
  for (const line of String(src ?? '').replace(/\r/g, '').split('\n')) {
    const m = IMG_LINE.exec(line.trim()); const k = m && IMG_KEY.exec(m[2]);
    if (k) out.add(k[1]);
  }
  return [...out];
};
// Video: @[video](URL "keterangan") atau tautan penyedia yang diizinkan sendirian di satu baris. Maksimal 10 per dokumen; selebihnya jadi tautan biasa.
const VID_LINE = /^@\[video\]\(\s*(\S+?)(?:\s+"([^"]*)")?\s*\)$/i, VID_BARE = /^<?(https:\/\/\S+?)>?$/, MAX_VIDEOS = 10;
export const videoCard = (e: Embed, cap: string): string =>
  `<figure class="pf vid vid-${e.kind}" data-vid="${e.provider}" data-ref="${esc(e.ref)}"><div class="vbox"><button type="button" class="vbtn" aria-label="Muat dan putar video ${e.label}"><span class="vplay" aria-hidden="true"></span><span class="vt"><b>Putar video ${e.label}</b><small>Memuat video akan menghubungi ${e.label} dan dapat memasang cookie.</small></span></button></div><figcaption>${cap ? esc(cap) + ' · ' : ''}<a href="${esc(e.watch)}" rel="noopener noreferrer" target="_blank">Buka di ${e.label}</a></figcaption></figure>`;
export const videoLink = (e: Embed, cap: string): string => `<p><a href="${esc(e.watch)}" rel="noopener noreferrer" target="_blank">${esc(cap || 'Tonton video di ' + e.label)}</a></p>`;
const stripInline = (t: string) => t.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*`]/g, '').trim();
export const wordCount = (src: string | null | undefined): number =>
  (String(src ?? '').replace(/```[\s\S]*?```/g, ' ').replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/@\[video\]\([^)]*\)/gi, ' ').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[#>*`|_-]+/g, ' ').match(/[\p{L}\p{N}]+/gu) || []).length;
const SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
const cells = (row: string) => row.trim().replace(/^\|/, '').replace(/\|$/, '').replace(/\\\|/g, '\u0001').split('|').map(c => c.replace(/\u0001/g, '|').trim());

export function renderMd(src: string | null | undefined, opts: MdOpts = {}): MdResult {
  const blocks: MdBlock[] = [], headings: MdHeading[] = [], used = new Set<string>();
  if (!src) return { html: '', blocks, headings, words: 0 };
  const inline = (t: string) => esc(t)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\(((?:https?:\/\/|\/)[^\s)]+)\)/g, (_m, a, u) => `<a href="${u.replace(/"/g, '%22')}"${/^(?:https?:)?\/\//.test(u) ? ' rel="noopener" target="_blank"' : ''}>${a}</a>`);
  const push = (kind: MdKind, html: string, raw: string) => blocks.push({ html, kind, words: wordCount(raw) });
  let videos = 0, para: string[] = [], list: string[] = [], listType: 'ul' | 'ol' | '' = '', listStart = 1, quote: string[] = [], code: string[] | null = null;
  const flushP = () => { if (para.length) { push('p', `<p>${para.map(inline).join('<br>')}</p>`, para.join(' ')); para = []; } };
  const flushL = () => { if (list.length) { push('list', `<${listType}${listType === 'ol' && listStart !== 1 ? ` start="${listStart}"` : ''}>${list.map(x => `<li>${inline(x)}</li>`).join('')}</${listType}>`, list.join(' ')); list = []; listType = ''; } };
  const flushQ = () => {
    if (!quote.length) return;
    const paras: string[][] = [[]]; for (const l of quote) { if (!l.trim()) paras.push([]); else paras[paras.length - 1].push(l); }
    const ps = paras.filter(x => x.length).map(x => x.join(' '));
    const cite = ps.length > 1 && /^(—|--)\s+\S/.test(ps[ps.length - 1]) ? ps.pop()!.replace(/^(—|--)\s+/, '') : '';
    push('quote', `<blockquote>${ps.map(x => `<p>${inline(x)}</p>`).join('')}${cite ? `<footer>${inline(cite)}</footer>` : ''}</blockquote>`, ps.join(' '));
    quote = [];
  };
  const flushAll = () => { flushP(); flushL(); flushQ(); };
  const lines = src.replace(/\r/g, '').split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (code) { if (/^\s*```/.test(line)) { push('code', `<pre><code>${esc(code.join('\n'))}</code></pre>`, ''); code = null; } else code.push(line); continue; }
    if (/^\s*```/.test(line)) { flushAll(); code = []; continue; }
    const q = /^\s*>\s?(.*)$/.exec(line);
    if (q) { flushP(); flushL(); quote.push(q[1]); continue; }
    if (quote.length) flushQ();
    const h = /^(#{1,3})\s+(.+)$/.exec(line), ul = /^\s*[-*]\s+(.+)$/.exec(line), ol = /^\s*(\d{1,3})[.)]\s+(.+)$/.exec(line);
    const img = IMG_LINE.exec(line.trim()), imgKey = img && IMG_KEY.exec(img[2]);
    const vm = VID_LINE.exec(line.trim()), bare = !vm && VID_BARE.exec(line.trim()), vid = videos < MAX_VIDEOS ? parseEmbed(vm ? vm[1] : bare ? bare[1] : '') : null;
    if (h) {
      flushAll(); const level = (h[1].length + 1) as 2 | 3 | 4, text = stripInline(h[2]);
      let id = slugify(text) || `bagian-${headings.length + 1}`; for (let n = 2; used.has(id); n++) id = `${slugify(text) || 'bagian'}-${n}`; used.add(id);
      headings.push({ level, text, id });
      push('h', `<h${level} id="${id}">${inline(h[2])}</h${level}>`, text);
    } else if (/^\s*([-*_])\1{2,}\s*$/.test(line)) { flushAll(); push('hr', '<hr>', ''); }
    else if (vid) { flushAll(); videos++; const cap = vm?.[2] || ''; push('video', (opts.video || videoCard)(vid, cap), cap); }
    else if (vm) { // sintaks video tak valid (host/ID tidak dikenal) atau melewati batas: jangan jadi tautan; tampilkan apa adanya agar editor sadar
      flushAll(); const over = parseEmbed(vm[1]);
      push('p', over ? videoLink(over, vm[2] || '') : `<p>${esc(line.trim())}</p>`, '');
    }
    else if (imgKey) {
      flushAll();
      const key = imgKey[1], alt = img![1], cap = img![3] || '';
      push('fig', opts.image ? opts.image(key, alt, cap) : `<figure><img src="${mediaPath(key, alt)}?w=960" alt="${esc(alt)}" loading="lazy" decoding="async">${cap ? `<figcaption>${esc(cap)}</figcaption>` : ''}</figure>`, cap);
    }
    else if (line.trim().startsWith('|') && i + 1 < lines.length && SEP.test(lines[i + 1]) && lines[i + 1].includes('-')) {
      flushAll();
      const head = cells(line), align = cells(lines[i + 1]).map(c => (/^:-+:$/.test(c) ? 'c' : /-:$/.test(c) ? 'r' : ''));
      const rows: string[][] = []; let j = i + 2;
      while (j < lines.length && lines[j].trim().startsWith('|')) { rows.push(cells(lines[j])); j++; }
      const cls = (k: number) => (align[k] ? ` class="al-${align[k]}"` : '');
      push('table', `<div class="tbl" role="region" aria-label="Tabel" tabindex="0"><table><thead><tr>${head.map((c, k) => `<th scope="col"${cls(k)}>${inline(c)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${head.map((_, k) => `<td${cls(k)}>${inline(r[k] ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`, [...head, ...rows.flat()].join(' '));
      i = j - 1;
    }
    else if (ul || ol) {
      flushP(); const t = ul ? 'ul' : 'ol'; if (listType && listType !== t) flushL();
      if (!list.length) { listType = t; listStart = ol ? Number(ol[1]) : 1; }
      list.push((ul || ol)![ul ? 1 : 2]);
    }
    else if (!line.trim()) flushAll();
    else { flushL(); para.push(line); }
  }
  if (code) push('code', `<pre><code>${esc(code.join('\n'))}</code></pre>`, '');
  flushAll();
  return { html: blocks.map(b => b.html).join('\n'), blocks, headings, words: wordCount(src) };
}
export const md = (src: string | null | undefined): string => renderMd(src).html;
export const plain = (s: string | null | undefined, n = 160): string => {
  const t = String(s ?? '').replace(/[#*`>\[\]()_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return t.length > n ? t.slice(0, n - 1).replace(/\s\S*$/, '') + '…' : t;
};

// Ukuran gambar dari header berkas (PNG/GIF/WebP/JPEG) agar <img> punya width/height (mencegah layout shift).
export function imageSize(b: Uint8Array): { width: number; height: number } | null {
  const u16 = (i: number) => (b[i] << 8) | b[i + 1], le16 = (i: number) => b[i] | (b[i + 1] << 8), u32 = (i: number) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
  if (b[0] === 0x89 && b[1] === 0x50 && b.length > 24) return { width: u32(16), height: u32(20) };
  if (b[0] === 0x47 && b[1] === 0x49 && b.length > 10) return { width: le16(6), height: le16(8) };
  if (b[0] === 0x52 && b[8] === 0x57 && b.length > 30) {
    const t = String.fromCharCode(b[12], b[13], b[14], b[15]);
    if (t === 'VP8X') return { width: 1 + (b[24] | (b[25] << 8) | (b[26] << 16)), height: 1 + (b[27] | (b[28] << 8) | (b[29] << 16)) };
    if (t === 'VP8L') { const v = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24); return { width: 1 + (v & 0x3fff), height: 1 + ((v >> 14) & 0x3fff) }; }
    if (t === 'VP8 ') return { width: le16(26) & 0x3fff, height: le16(28) & 0x3fff };
    return null;
  }
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { height: u16(i + 5), width: u16(i + 7) };
      i += 2 + u16(i + 2);
    }
  }
  return null;
}
