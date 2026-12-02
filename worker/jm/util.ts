// Utilitas bersama modul Jendela Maps (Worker). Tidak bergantung pada Supabase.
export interface JmEnv {
  DB: D1Database; MEDIA: R2Bucket;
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

// Markdown dasar yang aman: SEMUA teks di-escape lebih dulu, hanya tautan https/http/relatif yang dijadikan <a>.
export function md(src: string | null | undefined): string {
  if (!src) return '';
  const inline = (t: string) => esc(t)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\(((?:https?:\/\/|\/)[^\s)]+)\)/g, (_m, a, u) => `<a href="${u.replace(/&amp;/g, '&').replace(/"/g, '%22')}" rel="noopener ugc"${/^https?:/.test(u) ? ' target="_blank"' : ''}>${a}</a>`);
  const out: string[] = []; let list: string[] = [], para: string[] = [];
  const flushP = () => { if (para.length) { out.push(`<p>${para.join('<br>')}</p>`); para = []; } };
  const flushL = () => { if (list.length) { out.push(`<ul>${list.map(x => `<li>${x}</li>`).join('')}</ul>`); list = []; } };
  for (const line of src.replace(/\r/g, '').split('\n')) {
    const h = /^(#{1,3})\s+(.+)$/.exec(line), li = /^\s*[-*]\s+(.+)$/.exec(line);
    if (h) { flushP(); flushL(); const n = h[1].length + 1; out.push(`<h${n}>${inline(h[2])}</h${n}>`); }
    else if (li) { flushP(); list.push(inline(li[1])); }
    else if (!line.trim()) { flushP(); flushL(); }
    else { flushL(); para.push(inline(line)); }
  }
  flushP(); flushL();
  return out.join('\n');
}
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
